#!/usr/bin/env python3
"""Export the cleaned Biblos Animalia SQLite database for Hugging Face / Kaggle.

Exports photo LINKS only (never image binaries), with explicit per-row
license and attribution metadata, plus a ready-to-review Dataset Card README.md.

Usage:
  python scripts/export_dataset.py
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
import sqlite3
import sys


REPO_ROOT = Path(__file__).resolve().parent.parent
SEED_DB_PATH = REPO_ROOT / "src-tauri" / "biblos.sqlite3"
EXPORT_DIR = REPO_ROOT / "dataset_export"

EXPORT_COLUMNS = [
    "id",
    "gbif_taxon_key",
    "scientific_name",
    "canonical_name",
    "common_name",
    "aliases",
    "inat_taxon_id",
    "observations_count",
    "popularity_score",
    "rank",
    "realm",
    "kingdom",
    "phylum",
    "class_name",
    "order_name",
    "family",
    "genus",
    "habitat",
    "diet",
    "activity_pattern",
    "conservation_status",
    "continents",
    "is_extinct",
    "depth_zone",
    "geological_era",
    "wikidata_id",
    "weight_kg",
    "length_cm",
    "wingspan_cm",
    "lifespan_years",
    "top_speed_kmh",
    "summary",
    "wikipedia_url",
    "image_url",
    "image_license",
    "image_credit",
    "image_source",
    "image_commercial_ok",
    "source",
]


def export_dataset() -> None:
    if not SEED_DB_PATH.exists():
        raise FileNotFoundError(f"Database not found: {SEED_DB_PATH}. Run scripts/rebuild_catalog.py first.")

    EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(SEED_DB_PATH))
    con.row_factory = sqlite3.Row
    cur = con.cursor()

    cols_sql = ", ".join(EXPORT_COLUMNS)
    rows = cur.execute(
        f"SELECT {cols_sql} FROM species_index ORDER BY popularity_score DESC, canonical_name ASC"
    ).fetchall()

    total = len(rows)
    with_img = sum(1 for r in rows if r["image_url"])
    comm_img = sum(1 for r in rows if r["image_commercial_ok"])
    with_wiki = sum(1 for r in rows if r["wikipedia_url"])
    with_wd = sum(1 for r in rows if r["wikidata_id"])
    with_traits = sum(
        1
        for r in rows
        if r["weight_kg"] or r["length_cm"] or r["wingspan_cm"] or r["lifespan_years"] or r["top_speed_kmh"]
    )
    extinct = sum(1 for r in rows if r["is_extinct"])
    extinct_img = sum(1 for r in rows if r["is_extinct"] and r["image_url"])
    extinct_era = sum(1 for r in rows if r["is_extinct"] and r["geological_era"])

    license_counts: dict[str, int] = {}
    class_counts: dict[str, int] = {}
    realm_counts: dict[str, int] = {}
    deep_sea = sum(1 for r in rows if r["depth_zone"])
    for r in rows:
        lic = r["image_license"] or "(no image)"
        license_counts[lic] = license_counts.get(lic, 0) + 1
        cls = r["class_name"] or "Unknown"
        class_counts[cls] = class_counts.get(cls, 0) + 1
        rlm = r["realm"] or "Animals"
        realm_counts[rlm] = realm_counts.get(rlm, 0) + 1

    # 1. Write CSV
    csv_path = EXPORT_DIR / "biblos_animals.csv"
    with csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=EXPORT_COLUMNS)
        writer.writeheader()
        for r in rows:
            d = dict(r)
            if d["aliases"]:
                d["aliases"] = " | ".join(d["aliases"].split("\t"))
            d["is_extinct"] = bool(d["is_extinct"])
            d["image_commercial_ok"] = bool(d["image_commercial_ok"])
            writer.writerow(d)

    # 2. Write JSONL
    jsonl_path = EXPORT_DIR / "biblos_animals.jsonl"
    with jsonl_path.open("w", encoding="utf-8") as f:
        for r in rows:
            d = dict(r)
            d["aliases"] = d["aliases"].split("\t") if d["aliases"] else []
            d["is_extinct"] = bool(d["is_extinct"])
            d["image_commercial_ok"] = bool(d["image_commercial_ok"])
            f.write(json.dumps(d, ensure_ascii=False) + "\n")

    # 3. Write Dataset Card README.md
    realms_md = "\n".join(
        f"| {rlm} | {cnt:,} |"
        for rlm, cnt in sorted(realm_counts.items(), key=lambda x: -x[1])
    )
    top_classes_md = "\n".join(
        f"| {cls} | {cnt:,} |"
        for cls, cnt in sorted(class_counts.items(), key=lambda x: -x[1])[:15]
    )
    licenses_md = "\n".join(
        f"| {lic} | {cnt:,} |"
        for lic, cnt in sorted(license_counts.items(), key=lambda x: -x[1])
    )

    readme_md = f"""---
license: cc-by-4.0
task_categories:
  - tabular-classification
  - text-retrieval
tags:
  - biology
  - biodiversity
  - animals
  - taxonomy
  - gbif
  - inaturalist
  - pbdb
  - paleontology
pretty_name: Biblos Book of Life Catalog
size_categories:
  - 10K<n<100K
---

# Biblos Book of Life Catalog

A clean, deduplicated, multi-kingdom species dataset spanning **Animals**, **Plants**, **Fungi**, **Deep Sea**, **Prehistoric/Extinct**, and **Microcosmos** built for the [Biblos](https://github.com/mohaneddz/Biblos) biodiversity explorer.

- **Total unique species:** {total:,} (strictly one row per canonical Latin binomial)
- **Deep Sea tagged species:** {deep_sea:,} (with ocean depth zones)
- **Extinct / prehistoric species:** {extinct:,} ({extinct_img:,} with checked life reconstructions, {extinct_era:,} with geological era)

## Realm Breakdown

| Realm | Species |
| --- | ---: |
{realms_md}
- **Rows with Wikipedia articles & summaries:** {with_wiki:,} ({100.0 * with_wiki / max(1, total):.1f}%)
- **Rows linked to Wikidata (`Q`-ID):** {with_wd:,} ({100.0 * with_wd / max(1, total):.1f}%) — **{with_traits:,}** with quantitative physical traits (weight, length, wingspan, lifespan, or top speed)
- **Rows with checked medium-size photo links:** {with_img:,} ({100.0 * with_img / max(1, total):.1f}%) — **{comm_img:,}** commercial-safe (`image_commercial_ok = true`)
- **Photo policy:** Links only (no image binaries redistributed). Every linked photo has an explicit open license (`CC0`, `CC BY`, `CC BY-SA`, `CC BY-NC`, or `Public Domain`), attribution credit, and is filtered to exclude skeletons, museum specimen scans, diagrams, range maps, and text documents.

## Sources & Licensing

| Component | Source | License / Terms |
| --- | --- | --- |
| Backbone taxonomy & keys | [GBIF Backbone Taxonomy](https://www.gbif.org/dataset/d7dddbf4-2cf0-4f39-9b2a-bb099caae36c) | **CC BY 4.0** |
| Prehistoric / fossil taxa | [Paleobiology Database (PBDB)](https://paleobiodb.org/) | **CC BY 4.0** |
| Species summaries & URLs | [English Wikipedia](https://en.wikipedia.org/) | **CC BY-SA 4.0** |
| Quantitative traits & official IUCN status | [Wikidata](https://www.wikidata.org/) | **CC0 1.0 (Public Domain)** |
| Extant species names & observation counts | [iNaturalist API](https://api.inaturalist.org/v1/docs/) | Taxonomic names & counts are factual data; attributed to iNaturalist |
| Linked photo URLs (metadata only) | iNaturalist & Wikimedia Commons | Individual open licenses recorded per row in `image_license`, `image_credit`, and `image_commercial_ok`. |

## Image License Breakdown

| License | Rows |
| --- | ---: |
{licenses_md}

## Top Taxonomic Classes

| Class | Species |
| --- | ---: |
{top_classes_md}

## Reproducibility

Generated cleanly from public APIs via:

```bash
python scripts/rebuild_catalog.py
python scripts/export_dataset.py
```
"""
    (EXPORT_DIR / "README.md").write_text(readme_md, encoding="utf-8")
    con.close()

    print(f"[OK] Exported dataset to {EXPORT_DIR}")
    print(f"     CSV   : {csv_path.name} ({csv_path.stat().st_size / 1_048_576:.2f} MB)")
    print(f"     JSONL : {jsonl_path.name} ({jsonl_path.stat().st_size / 1_048_576:.2f} MB)")
    print(f"     Card  : README.md")
    print(f"     Rows  : {total:,} total | {extinct:,} extinct | {with_img:,} with checked photo links")
    print("\nImage license breakdown:")
    for lic, cnt in sorted(license_counts.items(), key=lambda x: -x[1]):
        print(f"  {lic:20s}: {cnt:,}")


if __name__ == "__main__":
    export_dataset()
    sys.exit(0)
