"""Gather the source data for the Tree of Life. Responses are cached so a rebuild is offline.

Sources: Open Tree of Life (topology and taxonomy, CC0) and the Paleobiology
Database (extinct lineages and fossil ranges, CC BY 4.0).
Divergence ages come from scripts/cache/phylogeny/node_ages.json, taken from
github.com/jdduke24/dated-complete-tree (date_cache/node_ages.json).
"""
import json
import re
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / "cache" / "phylogeny"
DATABASE = ROOT / "src-tauri" / "biblos.sqlite3"
OPENTREE = "https://api.opentreeoflife.org/v3/"
PBDB = "https://paleobiodb.org/data1.2/"
AGENT = "biblos-phylogeny-build"


def request(url, body=None, attempts=4):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", "User-Agent": AGENT})
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(req, timeout=300) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            detail = error.read().decode(errors="replace")
            if error.code == 400:
                return {"error": detail}
            if attempt == attempts - 1:
                raise RuntimeError(f"{url}: {error.code} {detail[:400]}") from error
        except OSError:
            if attempt == attempts - 1:
                raise
        time.sleep(4 * (attempt + 1))


def cached(name, produce):
    path = CACHE / f"{name}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    value = produce()
    path.write_text(json.dumps(value), encoding="utf-8")
    return value


def batches(items, size):
    for start in range(0, len(items), size):
        yield items[start : start + size]


def catalogue():
    connection = sqlite3.connect(f"file:{DATABASE.as_posix()}?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    rows = connection.execute(
        "select id, canonical_name, common_name, kingdom, phylum, class_name, order_name, family, genus,"
        " is_extinct, geological_era, popularity_score, image_url from species_index order by popularity_score desc, id"
    ).fetchall()
    return [dict(row) for row in rows]


def match_names(species):
    """Open Tree taxon for each catalogue species, matched exactly and within its own kingdom."""
    found = {}
    names = [row["canonical_name"] for row in species]
    for index, batch in enumerate(batches(names, 1000)):
        response = request(OPENTREE + "tnrs/match_names", {"names": batch, "do_approximate_matching": False})
        for result in response["results"]:
            found[result["name"]] = [
                {"taxon": m["taxon"], "synonym": m["is_synonym"]} for m in result["matches"]
            ]
        print(f"matched batch {index + 1}", flush=True)
    return found


def induced(ott_ids):
    """The synthetic tree restricted to these taxa. Ids it cannot place are dropped and retried."""
    remaining = list(ott_ids)
    unknown = []
    while True:
        response = request(OPENTREE + "tree_of_life/induced_subtree", {"ott_ids": remaining, "label_format": "id"})
        if "error" not in response:
            return {**response, "unknown": unknown}
        bad = {int(value) for value in re.findall(r"ott(\d+)", response["error"])}
        if not bad:
            raise RuntimeError(response["error"][:600])
        unknown.extend(sorted(bad))
        remaining = [value for value in remaining if value not in bad]
        print(f"dropped {len(bad)} ids not in the synthetic tree", flush=True)


def node_info(node_ids):
    records = {}
    for index, batch in enumerate(batches(node_ids, 500)):
        for record in request(OPENTREE + "tree_of_life/node_info", {"node_ids": batch}):
            if "node_id" not in record:
                continue
            taxon = record.get("taxon") or {}
            records[record["node_id"]] = {"name": taxon.get("name"), "rank": taxon.get("rank")}
        print(f"ranked batch {index + 1}", flush=True)
    return records


def pbdb_lineages(names):
    """Every PBDB record for these names plus all of their ancestors, keyed by PBDB id."""
    records = {}
    seeds = {}
    for index, batch in enumerate(batches(names, 80)):
        query = urllib.parse.urlencode({"name": ",".join(batch), "show": "app,parent"})
        response = request(f"{PBDB}taxa/list.json?{query}")
        hits = response.get("records", [])
        for hit in hits:
            seeds[hit["nam"]] = hit["oid"]
        if hits:
            ids = ",".join(hit["oid"] for hit in hits)
            query = urllib.parse.urlencode({"id": ids, "rel": "all_parents", "show": "app,parent"})
            for record in request(f"{PBDB}taxa/list.json?{query}").get("records", []):
                records[record["oid"]] = record
        print(f"fossil batch {index + 1}", flush=True)
    return {"records": records, "seeds": seeds}


def newick_labels(newick):
    return re.findall(r"[^(),;]+", newick)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    species = catalogue()
    matches = cached("matches", lambda: match_names(species))

    ott_ids = set()
    for row in species:
        best = pick_match(row, matches.get(row["canonical_name"], []))
        if best and not best["is_suppressed_from_synth"]:
            ott_ids.add(best["ott_id"])
    print(f"{len(ott_ids)} species to place")
    tree = cached("induced", lambda: induced(sorted(ott_ids)))

    node_ids = newick_labels(tree["newick"])
    named = [node_id for node_id in node_ids if not node_id.startswith("mrcaott")]
    print(f"{len(node_ids)} nodes, {len(named)} named")
    cached("node_info", lambda: node_info(named))

    extinct = [row["canonical_name"] for row in species if row["is_extinct"]]
    groups = sorted({row[key] for row in species for key in ("phylum", "class_name", "order_name") if row[key]})
    cached("pbdb", lambda: pbdb_lineages(extinct + groups))


KINGDOM_CODES = {"Animalia": "ICZN", "Plantae": "ICN", "Fungi": "ICN", "Bacteria": "ICNP", "Archaea": "ICNP"}


def pick_match(row, candidates):
    """Prefer an accepted name under the right nomenclatural code, so homonyms do not cross kingdoms."""
    wanted = KINGDOM_CODES.get(row["kingdom"])

    def score(candidate):
        taxon = candidate["taxon"]
        code_ok = not wanted or nomenclature(taxon) in (None, wanted)
        return (code_ok, not candidate["synonym"], not taxon["is_suppressed_from_synth"])

    best = max(candidates, key=score, default=None)
    if not best or not score(best)[0]:
        return None
    return best["taxon"]


def nomenclature(taxon):
    return taxon.get("code")


if __name__ == "__main__":
    main()
