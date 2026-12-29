#!/usr/bin/env python3
"""Report rows of a species index whose facts look wrong. Reads only the database.

Failures are contradictions no correct catalogue contains, and make the exit code 1.
Notices are counts worth watching, such as how many values are unknown.

Usage:
  python scripts/check_species_index.py [--database src-tauri/biblos.sqlite3] [--samples 5]
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import sqlite3
import sys
from typing import Callable, Iterable

import places
from species_facts import FACT_COLUMNS, GENERATED_SUMMARY, HABITAT_TERMS, IUCN_LABELS, RANKS, location_clauses


REPO_ROOT = Path(__file__).resolve().parent.parent
PERIOD_FOSSILS = REPO_ROOT / "src-tauri" / "data" / "period_fossils.json"
HABITATS = {label for label, _ in HABITAT_TERMS}
ACTIVITIES = {"Diurnal", "Nocturnal", "Crepuscular", "Cathemeral"}
MARINE_ONLY_CLASSES = {"Cephalopoda", "Anthozoa", "Scyphozoa", "Asteroidea", "Echinoidea", "Holothuroidea", "Ophiuroidea"}
LAND_HABITATS = {"Forest", "Tropical Rainforest", "Savannah", "Grassland", "Desert", "Mountains"}
INVENTED_KEY_OFFSET = 9_000_000

# Species whose facts were wrong in the index of 2026-12-28. Unknown is acceptable, wrong is not.
KNOWN_SPECIES = {
    "Cyanocitta cristata": {"continents": {"North America"}, "not_habitat": {"Tropical Rainforest", "Rainforest"}},
    "Melospiza melodia": {"continents": {"North America"}, "not_habitat": {"Tropical Rainforest", "Rainforest"}},
    "Agelaius phoeniceus": {"continents": {"North America"}, "not_habitat": {"Tropical Rainforest", "Rainforest"}},
    "Helix pomatia": {"continents": {"Europe"}, "not_habitat": {"Coral Reef", "Ocean"}},
    "Portulaca oleracea": {"not_habitat": {"Coral Reef", "Ocean"}, "not_continents": {"Oceans"}},
    "Procyon lotor": {"continents": {"North America"}, "not_habitat": {"Desert"}},
    "Homo sapiens": {"not_habitat": {"Desert"}},
    "Hirundo rustica": {"continents": {"Europe", "Asia", "North America"}, "not_habitat": {"Arctic & Tundra"}, "not_continents": {"Antarctica"}},
    "Corvus brachyrhynchos": {"continents": {"North America"}, "not_habitat": {"Arctic & Tundra"}, "not_continents": {"Australia"}},
    "Corvus corax": {"continents": {"Europe", "Asia", "North America"}, "not_continents": {"Australia"}},
    "Egretta thula": {"continents": {"North America", "South America"}, "not_continents": {"Australia"}},
    "Turdus migratorius": {"continents": {"North America"}, "not_continents": {"Europe"}},
    "Odocoileus virginianus": {"continents": {"North America", "South America"}, "not_activity": {"Nocturnal"}},
    "Trifolium repens": {"ranks": ("Tracheophyta", "Magnoliopsida", "Fabales", "Fabaceae"), "not_activity": ACTIVITIES},
    "Trifolium pratense": {"ranks": ("Tracheophyta", "Magnoliopsida", "Fabales", "Fabaceae"), "not_activity": ACTIVITIES},
    "Diceros bicornis": {"ranks": ("Chordata", "Mammalia", "Perissodactyla", "Rhinocerotidae"), "continents": {"Africa"}},
    "Architeuthis dux": {"ranks": ("Mollusca", "Cephalopoda", "Oegopsida|Teuthida|Oegopsina", "Architeuthidae")},
}


def listed(value: str | None) -> set[str]:
    return {part.strip() for part in (value or "").split(",") if part.strip()}


def misfiled_ranks(rows: list[dict], ladder: tuple[str, ...]) -> Iterable[tuple[dict, str]]:
    """A name filed under a parent that almost no other row with that name has."""
    for parent, child in zip(ladder, ladder[1:]):
        parents: dict[str, Counter] = defaultdict(Counter)
        for row in rows:
            if row[child] and row[parent]:
                parents[row[child]][row[parent]] += 1
        for row in rows:
            seen = parents.get(row[child] or "")
            # Birds sit inside Saurischia, so a fossil bird may carry class Aves and that order.
            if not seen or not row[parent] or (row["is_extinct"] and row[child] == "Saurischia"):
                continue
            usual, count = seen.most_common(1)[0]
            if row[parent] != usual and seen[row[parent]] * 20 < count:
                yield row, f"{row[child]} under {row[parent]}, usually {usual}"


def wrong_known_species(rows: list[dict]) -> Iterable[tuple[dict, str]]:
    for row in rows:
        expected = KNOWN_SPECIES.get(row["canonical_name"])
        if not expected:
            continue
        continents = listed(row["continents"])
        missing = expected.get("continents", set()) - continents
        if continents and missing:
            yield row, f"continents {row['continents']} without {', '.join(sorted(missing))}"
        for column, key in (("continents", "not_continents"), ("habitat", "not_habitat"), ("activity_pattern", "not_activity")):
            wrong = listed(row[column]) & expected.get(key, set())
            if wrong:
                yield row, f"{column} {', '.join(sorted(wrong))}"
        for column, names in zip(("phylum", "class_name", "order_name", "family"), expected.get("ranks", ())):
            if row[column] not in names.split("|"):
                yield row, f"{column} {row[column]}, expected {names}"


def unsourced(rows: list[dict], sources: dict[int, dict] | None) -> Iterable[tuple[dict, str]]:
    # The app adds these hand-picked fossils on start, without a source record of their own.
    hand_picked = set()
    if PERIOD_FOSSILS.exists():
        hand_picked = {fossil["canonical_name"] for fossil in json.loads(PERIOD_FOSSILS.read_text(encoding="utf-8"))}
    for row in rows:
        if row["canonical_name"] in hand_picked:
            continue
        stated = (sources or {}).get(row["gbif_taxon_key"], {})
        missing = [column for column in FACT_COLUMNS if row[column] and column not in stated]
        if missing:
            yield row, ", ".join(missing)


def summary_contradictions(rows: list[dict]) -> Iterable[tuple[dict, str]]:
    for row in rows:
        known = listed(row["continents"])
        if not known or row["is_extinct"]:
            continue
        named: set[str] = set()
        for clause in location_clauses(row["summary"] or ""):
            if re.match(r"(?:native|endemic|indigenous)", clause):
                named |= places.regions_named_in(clause)
        if named and not named & known:
            yield row, f"continents {row['continents']}, but the summary says {', '.join(sorted(named))}"


def where(rows: list[dict], test: Callable[[dict], object]) -> list[tuple[dict, str]]:
    return [(row, str(reason)) for row in rows if (reason := test(row))]


def failures(rows: list[dict], sources: dict[int, dict] | None) -> dict[str, list[tuple[dict, str]]]:
    return {
        "known species with a wrong fact": list(wrong_known_species(rows)),
        "GBIF key invented from the iNaturalist id": where(
            rows, lambda row: row["inat_taxon_id"] and row["gbif_taxon_key"] == INVENTED_KEY_OFFSET + row["inat_taxon_id"] and row["gbif_taxon_key"]
        ),
        "rank filed under the wrong parent": list(misfiled_ranks(rows, ("kingdom", "phylum", "class_name", "order_name"))),
        "ecological value with no recorded source": list(unsourced(rows, sources)),
        "habitat outside the catalogue's list": where(rows, lambda row: ", ".join(sorted(listed(row["habitat"]) - HABITATS))),
        "region outside the catalogue's list": where(rows, lambda row: ", ".join(sorted(listed(row["continents"]) - set(places.REGION_ORDER)))),
        "status outside the IUCN categories": where(
            rows, lambda row: row["conservation_status"] and row["conservation_status"] not in IUCN_LABELS.values() and row["conservation_status"]
        ),
        "activity pattern on something other than an animal": where(rows, lambda row: row["kingdom"] != "Animalia" and row["activity_pattern"]),
        "marine animal class in a land habitat": where(
            rows, lambda row: row["class_name"] in MARINE_ONLY_CLASSES and ", ".join(sorted(listed(row["habitat"]) & LAND_HABITATS))
        ),
        "land plant or fungus in the open ocean": where(
            rows,
            lambda row: (row["kingdom"] == "Fungi" or row["phylum"] in ("Tracheophyta", "Bryophyta"))
            and listed(row["habitat"]) & {"Coral Reef"}
            and row["habitat"],
        ),
        "unsourced continents contradict the summary": [] if sources else list(summary_contradictions(rows)),
        "summary with an empty bracket": where(rows, lambda row: re.search(r"\(\s*[);,]", row["summary"] or "") and row["summary"][:90]),
        "generated summary that repeats guesses": where(rows, lambda row: GENERATED_SUMMARY.search(row["summary"] or "") and row["summary"][:110]),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Report suspicious rows in a species index.")
    parser.add_argument("--database", type=Path, default=REPO_ROOT / "src-tauri" / "biblos.sqlite3")
    parser.add_argument("--samples", type=int, default=5, help="Rows to print per problem.")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    connection = sqlite3.connect(f"{args.database.resolve().as_uri()}?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    rows = [dict(row) for row in connection.execute("SELECT * FROM species_index ORDER BY popularity_score DESC")]
    has_sources = connection.execute("SELECT 1 FROM sqlite_master WHERE name = 'species_fact_sources'").fetchone()
    sources = None
    if has_sources:
        sources = {key: json.loads(text) for key, text in connection.execute("SELECT gbif_taxon_key, sources FROM species_fact_sources")}
    connection.close()

    failed = 0
    print(f"{args.database}: {len(rows):,} rows\n")
    for title, found in failures(rows, sources).items():
        affected = len({row["id"] for row, _ in found})
        failed += affected
        print(f"{'FAIL' if affected else 'ok  '} {affected:>6,}  {title}")
        for row, reason in found[: args.samples]:
            print(f"               {row['common_name'] or row['canonical_name']} ({row['canonical_name']}): {reason}")

    print("\nUnknown values:")
    for column in (*RANKS, *FACT_COLUMNS):
        count = sum(not row[column] for row in rows)
        print(f"  {count:>6,}  {column}")
    disputed = sum(1 for _ in misfiled_ranks(rows, ("order_name", "family")))
    print(f"\nNotices:\n  {disputed:>6,}  family under an unusual order (taxonomies disagree)")
    if sources:
        disagreeing = list(summary_contradictions(rows))
        print(f"  {len(disagreeing):>6,}  range source and Wikipedia summary disagree")
        for row, reason in disagreeing[: args.samples]:
            print(f"               {row['canonical_name']}: {reason}")
    unmatched = sum(row["gbif_taxon_key"] < 0 for row in rows)
    print(f"  {unmatched:>6,}  species GBIF does not know (negative key)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
