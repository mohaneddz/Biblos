"""
Polite 50-title batch Wikipedia Wikitext measurement harvester.
Uses `action=query&prop=revisions&rvprop=content&rvslots=main` (50 articles per HTTP request,
respectful sequential rate limiting so zero 429s) to extract authentic measurements from BOTH
`{{convert|...}}` templates and Description/Morphology prose across Animals, Plants, and Fungi,
and updates BOTH bundled & AppData `biblos.sqlite3`.
"""

from __future__ import annotations

import json
import re
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from repair_catalog_ecology_and_measurements import (
    APPDATA_DB,
    BUNDLED_DB,
    CACHE_DIR,
    USER_AGENT,
    extract_measurements_from_text,
)

WIKI_MEASURES_CACHE = CACHE_DIR / "wiki_wikitext_measurements_v2.json"
MAX_TARGETS = 2500

CONVERT_RE = re.compile(r"\{\{\s*convert\s*\|([^}]+)\}\}", re.I)


def expand_convert_templates(wikitext: str) -> str:
    """Convert Wikipedia `{{convert|12|to|18|cm|in}}` templates into readable `12 to 18 cm` text."""
    def repl(m: re.Match) -> str:
        parts = [p.strip() for p in m.group(1).split("|") if "=" not in p]
        if len(parts) >= 4 and parts[1].lower() in ("to", "-", "–", "and", "or"):
            return f"{parts[0]} to {parts[2]} {parts[3]}"
        if len(parts) >= 2:
            return f"{parts[0]} {parts[1]}"
        return m.group(0)

    text = CONVERT_RE.sub(repl, wikitext)
    # Strip basic wikilinks [[Target|Label]] -> Label and refs
    text = re.sub(r"<ref[^>]*>.*?</ref>", " ", text, flags=re.S | re.I)
    text = re.sub(r"<ref[^/]*/>", " ", text, flags=re.I)
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"''+", "", text)
    return text


def title_from_wiki_url(url: str | None) -> str | None:
    if not url or "/wiki/" not in url:
        return None
    raw = url.split("/wiki/", 1)[1].split("#", 1)[0].split("?", 1)[0]
    if not raw:
        return None
    return urllib.parse.unquote(raw).replace("_", " ").strip()


def fetch_wikitext_batch(titles: list[str]) -> dict[str, str]:
    params = urllib.parse.urlencode({
        "action": "query",
        "prop": "revisions",
        "rvprop": "content",
        "rvslots": "main",
        "redirects": "1",
        "titles": "|".join(titles),
        "format": "json",
        "formatversion": "2",
    })
    url = f"https://en.wikipedia.org/w/api.php?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    data = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as e:
            if e.code in (429, 502, 503, 504) and attempt < 3:
                wait = 4.0 * (attempt + 1)
                print(f"    [rate-limit] HTTP {e.code}, backing off {wait}s...")
                time.sleep(wait)
                continue
            return {}
        except Exception:
            if attempt < 3:
                time.sleep(2.0 * (attempt + 1))
                continue
            return {}

    if not isinstance(data, dict):
        return {}

    query = data.get("query") or {}
    norm_map = {n["from"]: n["to"] for n in (query.get("normalized") or [])}
    redir_map = {r["from"]: r["to"] for r in (query.get("redirects") or [])}

    by_title: dict[str, str] = {}
    for page in query.get("pages") or []:
        t = page.get("title")
        revs = page.get("revisions") or []
        if not t or not revs:
            continue
        content = ((revs[0].get("slots") or {}).get("main") or {}).get("content") or ""
        if content:
            # Keep first 10,000 chars (lead + Description/Morphology/Biology)
            by_title[t] = content[:10000]

    out: dict[str, str] = {}
    for orig in titles:
        cur = norm_map.get(orig, orig)
        cur = redir_map.get(cur, cur)
        if cur in by_title:
            out[orig] = by_title[cur]
    return out


def main() -> None:
    cache: dict[str, dict[str, float]] = {}
    if WIKI_MEASURES_CACHE.exists():
        try:
            cache = json.loads(WIKI_MEASURES_CACHE.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    src_db = APPDATA_DB if APPDATA_DB.exists() else BUNDLED_DB
    conn = sqlite3.connect(str(src_db))
    conn.row_factory = sqlite3.Row
    rows = conn.execute(
        """
        SELECT id, canonical_name, kingdom, class_name, wikipedia_url, length_cm, weight_kg
        FROM species_index
        WHERE wikipedia_url IS NOT NULL
          AND (length_cm IS NULL OR (kingdom = 'Animalia' AND weight_kg IS NULL))
        ORDER BY popularity_score DESC
        LIMIT ?
        """,
        (MAX_TARGETS,),
    ).fetchall()
    conn.close()

    to_fetch: list[tuple[str, str, str | None, str | None]] = []
    seen_titles: set[str] = set()
    for r in rows:
        title = title_from_wiki_url(r["wikipedia_url"])
        can_key = (r["canonical_name"] or "").lower().strip()
        if not title or not can_key or can_key in cache or title in seen_titles:
            continue
        seen_titles.add(title)
        to_fetch.append((title, can_key, r["kingdom"], r["class_name"]))

    print(f"[Wiki-Wikitext] Harvesting measurements for {len(to_fetch)} top species (50/batch, polite rate)...")
    if to_fetch:
        batches = [to_fetch[i : i + 50] for i in range(0, len(to_fetch), 50)]
        found = 0
        for idx, batch in enumerate(batches, 1):
            titles = [b[0] for b in batch]
            pages = fetch_wikitext_batch(titles)
            for title, can_key, kingdom, cls in batch:
                raw = pages.get(title)
                if not raw:
                    cache[can_key] = {}
                    continue
                plain = expand_convert_templates(raw)
                measures = extract_measurements_from_text(plain, kingdom, cls)
                cache[can_key] = measures
                if measures:
                    found += 1
            if idx % 10 == 0 or idx == len(batches):
                print(f"  [Wiki-Wikitext] {idx}/{len(batches)} batches complete (+{found} species measured)")
                CACHE_DIR.mkdir(parents=True, exist_ok=True)
                WIKI_MEASURES_CACHE.write_text(json.dumps(cache), encoding="utf-8")
            time.sleep(0.45)

    for db in (BUNDLED_DB, APPDATA_DB):
        if not db.exists():
            continue
        c = sqlite3.connect(str(db))
        c.row_factory = sqlite3.Row
        cur = c.cursor()
        all_rows = cur.execute(
            "SELECT id, canonical_name, weight_kg, length_cm, wingspan_cm, lifespan_years, top_speed_kmh FROM species_index"
        ).fetchall()
        updates = []
        for r in all_rows:
            k = (r["canonical_name"] or "").lower().strip()
            m = cache.get(k)
            if not m:
                continue
            w = r["weight_kg"] or m.get("weight_kg")
            l = r["length_cm"] or m.get("length_cm")
            ws = r["wingspan_cm"] or m.get("wingspan_cm")
            lf = r["lifespan_years"] or m.get("lifespan_years")
            sp = r["top_speed_kmh"] or m.get("top_speed_kmh")
            if (w, l, ws, lf, sp) != (r["weight_kg"], r["length_cm"], r["wingspan_cm"], r["lifespan_years"], r["top_speed_kmh"]):
                updates.append((w, l, ws, lf, sp, r["id"]))
        cur.executemany(
            "UPDATE species_index SET weight_kg=?, length_cm=?, wingspan_cm=?, lifespan_years=?, top_speed_kmh=? WHERE id=?",
            updates,
        )
        c.commit()
        totals = cur.execute(
            """
            SELECT
              SUM(CASE WHEN weight_kg IS NOT NULL OR length_cm IS NOT NULL OR wingspan_cm IS NOT NULL OR lifespan_years IS NOT NULL OR top_speed_kmh IS NOT NULL THEN 1 ELSE 0 END),
              SUM(CASE WHEN length_cm IS NOT NULL THEN 1 ELSE 0 END),
              SUM(CASE WHEN weight_kg IS NOT NULL THEN 1 ELSE 0 END),
              SUM(CASE WHEN wingspan_cm IS NOT NULL THEN 1 ELSE 0 END),
              SUM(CASE WHEN lifespan_years IS NOT NULL THEN 1 ELSE 0 END),
              SUM(CASE WHEN top_speed_kmh IS NOT NULL THEN 1 ELSE 0 END)
            FROM species_index
            """
        ).fetchone()
        print(f"Updated {db} (+{len(updates)} rows): any_measure={totals[0]} | length={totals[1]} | weight={totals[2]} | wingspan={totals[3]} | lifespan={totals[4]} | speed={totals[5]}")
        c.close()


if __name__ == "__main__":
    main()
