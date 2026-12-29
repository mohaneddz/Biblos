#!/usr/bin/env python3
"""Fetch and cache what public sources state about each indexed species.

Every response is stored unmodified in `scripts/cache/species_sources.sqlite3`, so
`species_facts.py` can be changed and re-run without touching the network.

Sources:
  - GBIF: name match, distributions, species profiles, IUCN category, record counts by continent
  - Wikidata: diel cycle, habitat, taxon range, endemism
  - Wikipedia: the full lead section
  - Paleobiology Database: fossil occurrences of extinct species
  - iNaturalist: ancestry, for ranks the GBIF Backbone leaves empty

Usage:
  python scripts/species_sources.py --database path/to/copy.sqlite3
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import http.client
import json
from pathlib import Path
import sqlite3
import sys
import threading
import time
from typing import Callable, Iterable
import urllib.parse


REPO_ROOT = Path(__file__).resolve().parent.parent
SOURCE_CACHE_PATH = REPO_ROOT / "scripts" / "cache" / "species_sources.sqlite3"
USER_AGENT = "species-index-sources/1.0 (Python urllib)"

GBIF_API = "https://api.gbif.org/v1/species"
GBIF_OCCURRENCES = "https://api.gbif.org/v1/occurrence/search"
WIKIDATA_ENDPOINT = "https://query.wikidata.org/sparql"
WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php"
PBDB_OCCURRENCES = "https://paleobiodb.org/data1.2/occs/list.json"
INAT_TAXA = "https://api.inaturalist.org/v1/taxa"

# A source that asks for a longer pause than this is left alone until the next run.
LONGEST_WAIT_SECONDS = 120.0

WIKIDATA_PROPERTIES = {
    "P9566": "diel_cycle",
    "P2974": "habitat",
    "P9714": "taxon_range",
    "P183": "endemic_to",
}


class SourceUnavailable(Exception):
    """The source did not answer. Nothing is cached, so the next run asks again."""


class SourceBusy(SourceUnavailable):
    """The source asked for a long pause, so nothing more is sent to it in this run."""


open_connections = threading.local()


def send_get(url: str, timeout: int) -> tuple[int, str, bytes]:
    """GET over a connection kept open per thread and host. Returns status, Retry-After and body."""
    parts = urllib.parse.urlsplit(url)
    pool = open_connections.__dict__
    connection = pool.get(parts.netloc)
    if connection is None:
        connection = pool[parts.netloc] = http.client.HTTPSConnection(parts.netloc, timeout=timeout)
    try:
        path = f"{parts.path}?{parts.query}" if parts.query else parts.path
        connection.request("GET", path, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        response = connection.getresponse()
        return response.status, response.getheader("Retry-After") or "", response.read()
    except (http.client.HTTPException, OSError):
        connection.close()
        pool.pop(parts.netloc, None)
        raise


def get_json(url: str, timeout: int = 40, attempts: int = 5) -> dict | list | None:
    """Return parsed JSON, or None when the source says it has no such record."""
    for attempt in range(attempts):
        wait = 2.0 * (attempt + 1)
        try:
            status, retry_after, body = send_get(url, timeout)
            if status in (204, 404):
                return None
            if status == 200:
                return json.loads(body.decode("utf-8")) if body.strip() else None
            if retry_after.isdigit():
                wait = float(retry_after)
        except (http.client.HTTPException, OSError, json.JSONDecodeError):
            pass
        if wait > LONGEST_WAIT_SECONDS:
            raise SourceBusy(f"asked to wait {wait:.0f}s: {url[:80]}")
        time.sleep(wait)
    raise SourceUnavailable(url[:200])


class SourceCache:
    """Raw responses keyed by (kind, key). A stored null means the source had nothing."""

    def __init__(self, path: Path = SOURCE_CACHE_PATH) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self.connection = sqlite3.connect(str(path), timeout=60)
        self.connection.execute(
            "CREATE TABLE IF NOT EXISTS responses ("
            "kind TEXT NOT NULL, key TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (kind, key))"
        )

    def known_keys(self, kind: str) -> set[str]:
        return {key for (key,) in self.connection.execute("SELECT key FROM responses WHERE kind = ?", (kind,))}

    def load(self, kind: str) -> dict[str, object]:
        rows = self.connection.execute("SELECT key, body FROM responses WHERE kind = ?", (kind,))
        return {key: json.loads(body) for key, body in rows}

    def store(self, kind: str, entries: dict[str, object]) -> None:
        self.connection.executemany(
            "INSERT OR REPLACE INTO responses (kind, key, body) VALUES (?, ?, ?)",
            [(kind, key, json.dumps(body, ensure_ascii=False)) for key, body in entries.items()],
        )
        self.connection.commit()


def harvest(
    cache: SourceCache,
    kind: str,
    keys: Iterable[str],
    fetch: Callable[[list[str]], dict[str, object]],
    batch_size: int = 1,
    workers: int = 8,
) -> None:
    known = cache.known_keys(kind)
    missing = [key for key in dict.fromkeys(keys) if key not in known]
    batches = [missing[start : start + batch_size] for start in range(0, len(missing), batch_size)]
    if not batches:
        print(f"[{kind}] cached", flush=True)
        return
    print(f"[{kind}] fetching {len(missing)} in {len(batches)} requests", flush=True)
    started = time.time()
    failed = 0
    pending: dict[str, object] = {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(fetch, batch): batch for batch in batches}
        for done, future in enumerate(as_completed(futures), start=1):
            try:
                pending.update(future.result())
            except SourceBusy as busy:
                print(f"[{kind}] stopping: {busy}", flush=True)
                pool.shutdown(wait=True, cancel_futures=True)
                break
            except SourceUnavailable:
                failed += len(futures[future])
            if len(pending) >= 200:
                cache.store(kind, pending)
                pending = {}
            if done % max(1, len(batches) // 20) == 0:
                print(f"  [{kind}] {done}/{len(batches)} ({time.time() - started:.0f}s, {failed} failed)", flush=True)
    cache.store(kind, pending)
    if failed:
        print(f"[{kind}] {failed} keys got no answer; run again to retry them", flush=True)


def fetch_gbif_match(batch: list[str]) -> dict[str, object]:
    """Keys are `Canonical name|Kingdom`."""
    out: dict[str, object] = {}
    for key in batch:
        name, kingdom = key.split("|")
        query = {"name": name, "strict": "true"}
        if kingdom:
            query["kingdom"] = kingdom
        out[key] = get_json(f"{GBIF_API}/match?{urllib.parse.urlencode(query)}")
    return out


def fetch_gbif_pages(suffix: str) -> Callable[[list[str]], dict[str, object]]:
    def fetch(batch: list[str]) -> dict[str, object]:
        out: dict[str, object] = {}
        for key in batch:
            results: list[dict] = []
            while True:
                page = get_json(f"{GBIF_API}/{key}/{suffix}?limit=500&offset={len(results)}")
                if not isinstance(page, dict):
                    break
                results.extend(page.get("results") or [])
                if page.get("endOfRecords", True) or not page.get("results"):
                    break
            out[key] = results
        return out

    return fetch


def fetch_gbif_iucn(batch: list[str]) -> dict[str, object]:
    return {key: get_json(f"{GBIF_API}/{key}/iucnRedListCategory") for key in batch}


def fetch_gbif_occurrences(batch: list[str]) -> dict[str, object]:
    """Number of present, georeferenced records per continent and country."""
    out: dict[str, object] = {}
    for key in batch:
        query = [("taxonKey", key), ("occurrenceStatus", "PRESENT"), ("hasGeospatialIssue", "false"), ("limit", 0)]
        query += [("facet", "continent"), ("facet", "country"), ("facetLimit", 300)]
        payload = get_json(f"{GBIF_OCCURRENCES}?{urllib.parse.urlencode(query)}")
        counts = {facet["field"].lower(): facet["counts"] for facet in payload.get("facets") or []}
        out[key] = {field: {entry["name"]: entry["count"] for entry in entries} for field, entries in counts.items()}
        out[key]["total"] = payload.get("count")
    return out


def query_wikidata(sparql: str) -> list[dict]:
    time.sleep(1.0)
    payload = get_json(f"{WIKIDATA_ENDPOINT}?{urllib.parse.urlencode({'format': 'json', 'query': sparql})}", timeout=60)
    if not isinstance(payload, dict):
        raise SourceUnavailable("wikidata")
    return payload["results"]["bindings"]


def fetch_wikidata(batch: list[str]) -> dict[str, object]:
    """Statement values for each Q-id, as `{property: [Q-id]}`."""
    out: dict[str, object] = {item: {} for item in batch}
    items = " ".join(f"wd:{item}" for item in batch)
    for prop, name in WIKIDATA_PROPERTIES.items():
        for row in query_wikidata(f"SELECT ?item ?value WHERE {{ VALUES ?item {{ {items} }} ?item wdt:{prop} ?value }}"):
            item, value = (row[field]["value"].rsplit("/", 1)[-1] for field in ("item", "value"))
            if value.startswith("Q"):
                out[item].setdefault(name, []).append(value)
    return out


def fetch_wikidata_values(batch: list[str]) -> dict[str, object]:
    """English label and, for countries, the ISO code of each statement value."""
    out: dict[str, object] = {item: {"label": None, "country": None} for item in batch}
    items = " ".join(f"wd:{item}" for item in batch)
    for field, pattern in (
        ("label", "?item rdfs:label ?value . FILTER(LANG(?value) = 'en')"),
        ("country", "?item wdt:P297 ?value ."),
    ):
        for row in query_wikidata(f"SELECT ?item ?value WHERE {{ VALUES ?item {{ {items} }} {pattern} }}"):
            out[row["item"]["value"].rsplit("/", 1)[-1]][field] = row["value"]["value"]
    return out


def fetch_wikipedia_leads(batch: list[str]) -> dict[str, object]:
    time.sleep(2.0)
    query = {
        "action": "query",
        "prop": "extracts|info|pageprops",
        "ppprop": "disambiguation|wikibase_item",
        "exintro": 1,
        "explaintext": 1,
        "exlimit": 20,
        "inprop": "url",
        "redirects": 1,
        "format": "json",
        "titles": "|".join(batch),
    }
    payload = get_json(f"{WIKIPEDIA_API}?{urllib.parse.urlencode(query)}")
    if not isinstance(payload, dict) or "query" not in payload:
        raise SourceUnavailable("wikipedia")
    body = payload["query"]
    renamed = {step["from"]: step["to"] for step in body.get("normalized") or []}
    redirected = {step["from"]: step["to"] for step in body.get("redirects") or []}
    pages = {page.get("title"): page for page in (body.get("pages") or {}).values()}
    out: dict[str, object] = {}
    for name in batch:
        title = renamed.get(name, name)
        title = redirected.get(title, title)
        page = pages.get(title)
        if not page or "missing" in page:
            out[name] = None
            continue
        properties = page.get("pageprops") or {}
        out[name] = {
            "title": title,
            "url": page.get("fullurl"),
            "lead": page.get("extract") or "",
            "disambiguation": "disambiguation" in properties,
            "wikidata_id": properties.get("wikibase_item"),
        }
    return out


def fetch_pbdb_occurrences(batch: list[str]) -> dict[str, object]:
    """ISO codes of the countries where fossils identified as each species were collected."""
    query = {"taxon_name": ",".join(batch), "show": "loc", "limit": "all"}
    payload = get_json(f"{PBDB_OCCURRENCES}?{urllib.parse.urlencode(query)}", timeout=90)
    out: dict[str, object] = {name: [] for name in batch}
    for record in payload.get("records") or [] if isinstance(payload, dict) else []:
        name = record.get("tna")
        country = record.get("cc2")
        if name in out and country and country not in out[name]:
            out[name].append(country)
    return out


def fetch_inat_ancestry(batch: list[str]) -> dict[str, object]:
    time.sleep(1.0)
    payload = get_json(f"{INAT_TAXA}/{','.join(batch)}")
    out: dict[str, object] = {key: None for key in batch}
    for taxon in payload.get("results") or [] if isinstance(payload, dict) else []:
        out[str(taxon["id"])] = {
            "name": taxon.get("name"),
            "ancestors": {step["rank"]: step["name"] for step in taxon.get("ancestors") or []},
        }
    return out


def match_key(name: str, kingdom: str | None) -> str:
    return f"{name}|{kingdom or ''}"


def accepted_key(match: dict | None) -> int | None:
    if not isinstance(match, dict) or match.get("matchType") in (None, "NONE", "HIGHERRANK"):
        return None
    return match.get("acceptedUsageKey") or match.get("usageKey")


def harvest_sources(rows: list[dict], cache: SourceCache, only: set[str] | None = None) -> None:
    """Fetch everything `species_facts.py` reads for these rows."""

    def wanted(kind: str) -> bool:
        return not only or kind in only

    match_keys = [match_key(row["canonical_name"], row["kingdom"]) for row in rows]
    if wanted("gbif_match"):
        harvest(cache, "gbif_match", match_keys, fetch_gbif_match, workers=8)
    matches = cache.load("gbif_match")
    taxon_keys = [str(key) for key in (accepted_key(matches.get(item)) for item in match_keys) if key]

    if wanted("wikipedia_lead"):
        names = [row["canonical_name"] for row in rows]
        harvest(cache, "wikipedia_lead", names, fetch_wikipedia_leads, batch_size=20, workers=1)
    if wanted("pbdb"):
        extinct = [row["canonical_name"] for row in rows if row["is_extinct"]]
        harvest(cache, "pbdb", extinct, fetch_pbdb_occurrences, batch_size=40, workers=2)
    if wanted("inat_ancestry"):
        incomplete = [
            str(row["inat_taxon_id"])
            for row, key in zip(rows, match_keys)
            if row["inat_taxon_id"]
            and not all((matches.get(key) or {}).get(rank) for rank in ("phylum", "class", "order", "family"))
        ]
        harvest(cache, "inat_ancestry", incomplete, fetch_inat_ancestry, batch_size=30, workers=1)
    for kind, fetch in (
        ("gbif_iucn", fetch_gbif_iucn),
        ("gbif_distributions", fetch_gbif_pages("distributions")),
        ("gbif_profiles", fetch_gbif_pages("speciesProfiles")),
    ):
        if wanted(kind):
            harvest(cache, kind, taxon_keys, fetch, workers=8)
    if wanted("gbif_occurrences"):
        from species_facts import Evidence, needs_record_counts

        evidence = Evidence(cache)
        unsettled = []
        for row, key in zip(rows, match_keys):
            taxon = str(accepted_key(matches.get(key)) or "")
            is_plant = "Plantae" in (row["kingdom"], (matches.get(key) or {}).get("kingdom"))
            if taxon and not row["is_extinct"] and needs_record_counts(taxon, is_plant, evidence):
                unsettled.append(taxon)
        harvest(cache, "gbif_occurrences", unsettled, fetch_gbif_occurrences, workers=3)
    if wanted("wikidata"):
        items = [row["wikidata_id"] for row in rows if row["wikidata_id"]]
        harvest(cache, "wikidata", items, fetch_wikidata, batch_size=250, workers=1)
        values = {
            value for facts in cache.load("wikidata").values() for listed in facts.values() for value in listed
        }
        harvest(cache, "wikidata_value", sorted(values), fetch_wikidata_values, batch_size=250, workers=1)


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch and cache source records for a species index.")
    parser.add_argument("--database", type=Path, required=True, help="Species index to read names from. Never written.")
    parser.add_argument("--only", help="Comma-separated cache kinds to fetch, such as gbif_match,wikidata.")
    args = parser.parse_args()
    connection = sqlite3.connect(f"{args.database.resolve().as_uri()}?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    rows = [
        dict(row)
        for row in connection.execute(
            "SELECT canonical_name, kingdom, wikidata_id, inat_taxon_id, is_extinct FROM species_index"
        )
    ]
    harvest_sources(rows, SourceCache(), set(args.only.split(",")) if args.only else None)
    return 0


if __name__ == "__main__":
    sys.exit(main())
