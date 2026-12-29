#!/usr/bin/env python3
"""Replace guessed facts in a copy of the species index with sourced ones.

The input database is copied first and never written. Run `species_sources.py` on it
beforehand so the cache holds the source records.

Usage:
  python scripts/repair_species_index.py --database src-tauri/biblos.sqlite3 \\
      --output repaired.sqlite3 --report reportFolder
"""

from __future__ import annotations

import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import sqlite3
import sys

from curated_facts import load_curated
from species_facts import (
    FACT_COLUMNS,
    RANKS,
    Evidence,
    Facts,
    clean_summary,
    generated_summary,
    is_generated,
    resolve,
    summary_from_lead,
    tally_sources,
)
from species_sources import SourceCache


REPO_ROOT = Path(__file__).resolve().parent.parent
WIKIDATA_TRAITS = REPO_ROOT / "scripts" / "cache" / "wikidata_traits_cache.json"
LEGACY_INAT_KEY_OFFSET = 9_000_000
IDENTITY_COLUMNS = ("id", "gbif_taxon_key", "scientific_name")
REPORTED_COLUMNS = (*IDENTITY_COLUMNS[1:], *RANKS, *FACT_COLUMNS, "summary")


def has_invented_key(row: dict) -> bool:
    return bool(row["inat_taxon_id"]) and row["gbif_taxon_key"] == LEGACY_INAT_KEY_OFFSET + row["inat_taxon_id"]


def resolve_identity(row: dict, match: dict | None, taken: set[int]) -> dict:
    """The species' own GBIF key. One GBIF does not know, or
    files under a name the catalogue already holds, gets its negated iNaturalist id,
    which cannot be mistaken for another taxon's key."""
    identity = {column: row[column] for column in IDENTITY_COLUMNS}
    key = match["usageKey"] if match else None
    if key and key != row["gbif_taxon_key"] and key not in taken:
        identity.update(gbif_taxon_key=key, scientific_name=match["scientificName"])
    elif has_invented_key(row):
        identity["gbif_taxon_key"] = -row["inat_taxon_id"]
    identity["id"] = f"gbif-{identity['gbif_taxon_key']}"
    return identity


def repaired_summary(row: dict, facts: Facts, lead: str) -> str | None:
    if row["summary"] and not is_generated(row["summary"]):
        return clean_summary(row["summary"])
    return summary_from_lead(lead) or generated_summary(row, facts)


def repair(rows: list[dict], evidence: Evidence) -> tuple[list[dict], list[Facts]]:
    curated = load_curated()
    traits = json.loads(WIKIDATA_TRAITS.read_text(encoding="utf-8")) if WIKIDATA_TRAITS.exists() else {}
    taken = {row["gbif_taxon_key"] for row in rows}
    repaired: list[dict] = []
    all_facts: list[Facts] = []
    for row in rows:
        name = row["canonical_name"]
        match = evidence.match(name, row["kingdom"])
        identity = resolve_identity(row, match, taken)
        taken.add(identity["gbif_taxon_key"])
        wikidata_status = (traits.get(name.lower()) or {}).get("iucn_status")
        facts = resolve(row, evidence, curated.get(name.lower()), wikidata_status)
        summary = repaired_summary(row, facts, evidence.lead(name))
        repaired.append({**identity, **facts.values, "summary": summary})
        all_facts.append(facts)
    return repaired, all_facts


def write_changes(path: Path, rows: list[dict], repaired: list[dict], all_facts: list[Facts]) -> None:
    now = datetime.now(timezone.utc).isoformat()
    columns = list(repaired[0])
    assignments = ", ".join(f"{column} = ?" for column in columns)
    connection = sqlite3.connect(str(path))
    with connection:
        # Two rows can swap keys, so every changed key first moves out of the way.
        connection.executemany(
            "UPDATE species_index SET id = 'moving-' || id, gbif_taxon_key = -1000000000000 - gbif_taxon_key WHERE id = ?",
            [(row["id"],) for row, new in zip(rows, repaired) if row["id"] != new["id"]],
        )
        connection.executemany(
            f"UPDATE species_index SET {assignments}, updated_at = ? WHERE canonical_name = ?",
            [
                (*(new[column] for column in columns), now, row["canonical_name"])
                for row, new in zip(rows, repaired)
                if any(row[column] != new[column] for column in columns)
            ],
        )
        connection.execute("DROP TABLE IF EXISTS species_fact_sources")
        connection.execute(
            "CREATE TABLE species_fact_sources (gbif_taxon_key INTEGER PRIMARY KEY, sources TEXT NOT NULL)"
        )
        connection.executemany(
            "INSERT INTO species_fact_sources VALUES (?, ?)",
            [
                (new["gbif_taxon_key"], json.dumps(facts.sources, separators=(",", ":")))
                for new, facts in zip(repaired, all_facts)
            ],
        )
    connection.execute("INSERT INTO species_index_fts(species_index_fts) VALUES ('optimize')")
    connection.commit()
    connection.execute("VACUUM")
    connection.close()


def write_report(folder: Path, rows: list[dict], repaired: list[dict], all_facts: list[Facts]) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    lines = ["| Column | Rows changed | Filled | Corrected | Cleared to unknown | Known before | Known after |", "|---|--:|--:|--:|--:|--:|--:|"]
    for column in REPORTED_COLUMNS:
        kinds: Counter = Counter()
        for row, new in zip(rows, repaired):
            before, after = row[column], new[column]
            kinds["before"] += bool(before)
            kinds["after"] += bool(after)
            if before != after:
                kinds["filled" if not before else "cleared" if not after else "corrected"] += 1
        changed = kinds["filled"] + kinds["corrected"] + kinds["cleared"]
        figures = (changed, kinds["filled"], kinds["corrected"], kinds["cleared"], kinds["before"], kinds["after"])
        lines.append(f"| `{column}` | " + " | ".join(f"{figure:,}" for figure in figures) + " |")
    lines += ["", "| Column | Where the value comes from |", "|---|---|"]
    for column, tally in tally_sources(all_facts).items():
        lines.append(f"| `{column}` | " + ", ".join(f"{source} {count:,}" for source, count in tally.most_common()) + " |")
    text = "\n".join(lines) + "\n"
    (folder / "counts.md").write_text(text, encoding="utf-8")
    print(text)

    with (folder / "changes.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["canonical_name", "common_name", "column", "before", "after", "source"])
        for row, new, facts in zip(rows, repaired, all_facts):
            for column in REPORTED_COLUMNS:
                if row[column] != new[column]:
                    writer.writerow(
                        [row["canonical_name"], row["common_name"], column, row[column], new[column], facts.sources.get(column, "")]
                    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Write a repaired copy of a species index.")
    parser.add_argument("--database", type=Path, required=True, help="Species index to read. Never written.")
    parser.add_argument("--output", type=Path, required=True, help="New database to create.")
    parser.add_argument("--report", type=Path, required=True, help="Folder for counts.md and changes.csv.")
    args = parser.parse_args()
    if args.output.exists():
        parser.error(f"{args.output} already exists")

    source = sqlite3.connect(f"{args.database.resolve().as_uri()}?mode=ro", uri=True)
    source.row_factory = sqlite3.Row
    rows = [dict(row) for row in source.execute("SELECT * FROM species_index ORDER BY popularity_score DESC, canonical_name")]
    source.close()

    repaired, all_facts = repair(rows, Evidence(SourceCache()))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(args.database, args.output)
    write_changes(args.output, rows, repaired, all_facts)
    write_report(args.report, rows, repaired, all_facts)
    return 0


if __name__ == "__main__":
    sys.exit(main())
