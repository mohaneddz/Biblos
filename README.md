![Biblos](screenshots/cover.avif)

<h1 style="font-family: Arial, sans-serif; font-size: 36px; color: #4F46E5; display: flex; align-items: center; gap: 12px; border-bottom: 3px solid #4F46E5; padding-bottom: 8px;">
  Biblos — Interactive Biodiversity Explorer
</h1>

Biblos is a Tauri desktop application for exploring species, ecosystems, taxonomy, and natural-history media. It combines curated local data with optional live species services and interactive visual tools.

---

## Tech Used

![Tauri](https://img.shields.io/badge/Tauri-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-000000?style=for-the-badge&logo=rust&logoColor=white)
[![Release](https://img.shields.io/github/v/release/mohaneddz/Biblos?style=for-the-badge)](https://github.com/mohaneddz/Biblos/releases/latest)

---

## Features

- Explore a clean, deduplicated **26,528-species Book of Life** local SQLite + FTS5 index across **Animals** (11,943), **Plants** (8,658), **Fungi** (4,100), **Deep Sea** (828 tagged), **Prehistoric** (843 extinct), and **Microcosmos** (1,827)
- Fast local-only species search with a clean **Realm Switcher**, ranked by match tier, phonetic typo tolerance, and global popularity, with server-side filtering and pagination (online GBIF/iNaturalist lookup runs only when clicked)
- **23,796 checked medium-size photos (89.7%)** stored per species with explicit open licenses, photographer credits, and a commercial-safe flag (preferring life photos and paleoart reconstructions; rejecting skeletons, museum specimens, diagrams, and text scans)
- Enriched with **Wikidata Q-IDs (97.3%)**, official IUCN statuses, quantitative physical traits (weight, length, wingspan, lifespan, top speed), **Wikipedia summaries & URLs**, and prehistoric geological eras
- Personal collections, bookmarks, favorites, and custom folders
- AI Naturalist workspace (with live Groq & YouTube API key test buttons in Settings) and side-by-side species comparison
- 3D models on species pages: search Sketchfab and the Smithsonian without leaving the app, or build one from a photo. Saved models open offline.
- Reproducible Python multi-realm catalog rebuild (`scripts/rebuild_catalog.py`) and Hugging Face / Kaggle dataset exporter (`scripts/export_dataset.py`)

---

## Prehistoric Life Update — 0.9.0

- Expanded the local catalog from 23,259 to 41,000 indexed records.
- Added 1,580 dinosaur records and 9,043 records from the broader prehistoric-life pass.
- Added Ornithischia and Saurischia branches to the interactive Tree of Life.
- Verified rich profiles for major dinosaurs and prehistoric animals, including Tyrannosaurus, Allosaurus, Diplodocus, Pteranodon, Ichthyosaurus, Liopleurodon, Mosasaurus, Dimetrodon, Dunkleosteus, woolly mammoth, and Smilodon.
- Migrated AI enrichment to current Groq-hosted GPT-OSS models, with retry handling and reliable extinct-status fallbacks.
- Added reproducible PBDB dataset generation and canonical-name deduplication for fossil seeding.

---

## Screenshots

<img src="screenshots/home.avif" alt="Biblos species explorer home screen" width="88%"/>

**Home:** Search the species directory, access quick portal actions, and view daily animal highlights and recently explored records.

<img src="screenshots/species.avif" alt="Biblos species directory view" width="88%"/>

**Species:** Search and filter thousands of indexed species records using real-time taxonomy, habitat, diet, and conservation status filters.

<img src="screenshots/tree-of-life.avif" alt="Biblos tree of life view" width="88%"/>

**Tree of Life:** Navigate global biological classification and animal classes through an interactive hierarchical taxonomy tree.

<img src="screenshots/explorer.avif" alt="Biblos explorer view" width="88%"/>

**Explorer:** Discover Earth's wildlife across biomes, dietary patterns, activity rhythms, conservation tiers, and geographic regions.

<img src="screenshots/ecosystem.avif" alt="Biblos ecosystems view" width="88%"/>

**Ecosystems:** Browse global biomes and detailed habitat records alongside their representative species.

<img src="screenshots/chatbot.avif" alt="Biblos AI naturalist chatbot view" width="88%"/>

**AI Naturalist:** Consult an intelligent conversational AI assistant for natural-history insights and detailed species analysis.

<img src="screenshots/compare.avif" alt="Biblos species comparison view" width="88%"/>

**Compare:** Perform side-by-side comparative analysis of species physical traits, habitats, diets, and taxonomy.

<img src="screenshots/collection.avif" alt="Biblos collection and folders view" width="88%"/>

**Collection:** Organize starred favorites, bookmarked species records, and custom research folders.

<img src="screenshots/settings.avif" alt="Biblos settings view" width="88%"/>

**Settings:** Manage application caching, local storage, API keys, error logs, and user preferences.

---

## Project Structure

```text
src/
|-- assets/                 # Brand graphics
|-- components/             # Search, species, taxonomy, collection, and modal UI
|-- data/                   # Curated animals, discovery, ecosystems, tree-of-life data
|-- pages/                  # Explorer, species, ecosystems, compare, collection, settings
|-- services/               # Live data, media, cache, AI, and search services
|-- hooks/                  # Species-media hooks
|-- App.tsx                 # Main application and routes
`-- main.tsx                # React entry point

src-tauri/
|-- data/                   # PBDB dinosaur and broader prehistoric seed datasets
|-- src/                    # Tauri backend and seed binary
|-- tauri.conf.json         # Desktop window and bundle configuration
`-- Cargo.toml              # Rust dependencies
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm
- Rust toolchain
- Tauri system dependencies for your operating system

### Install and run

```bash
pnpm install
pnpm tauri dev
```

For frontend-only development:

```bash
pnpm dev
```

The Vite server is configured for `http://localhost:8668`.

---

## Available Scripts

```bash
pnpm dev           # Start Vite
pnpm build         # Type-check and build frontend assets
pnpm preview       # Preview the production frontend build
pnpm tauri dev     # Run the desktop app
pnpm tauri build   # Build the production desktop bundle
python scripts/rebuild_catalog.py # Rebuild the deduplicated Animalia SQLite catalog
python scripts/check_species_index.py # Report rows whose facts look wrong; exits 1 if any do
python scripts/export_dataset.py  # Export CSV, JSONL, and Dataset Card for HF/Kaggle
python scripts/prepareCutoutModel.py # Build the model behind the cut-out button (public/models, not in git)
```

To rebuild the complete local Animalia catalog from scratch:

```bash
python scripts/rebuild_catalog.py
```

To correct an existing index without rebuilding it, fetch the source records once, then write a repaired copy with a report of every change:

```bash
python scripts/species_sources.py --database src-tauri/biblos.sqlite3
python scripts/repair_species_index.py --database src-tauri/biblos.sqlite3 --output repaired.sqlite3 --report repairReport
python scripts/check_species_index.py --database repaired.sqlite3
```

Ranks, range, habitat, diet, activity and conservation status are stored only when a source states them (GBIF, the World Checklist of Vascular Plants, IUCN, Wikidata, Wikipedia, PBDB, iNaturalist or the hand-entered lists), and are left empty otherwise. The `species_fact_sources` table records which source each value came from.

---

## Exploration Modes

- **Species:** Search the directory and open detailed species records.
- **Explorer:** Browse discovery data and filter the natural world by topic.
- **Tree of Life:** Follow classification relationships from broad groups to individual species.
- **Ecosystems:** Explore ecosystem records and their species context.
- **Compare:** Place species side by side for a focused comparison.
- **Collection:** Save records into personal folders.

---

## Data and Media Notes

- Curated data is bundled under `src/data` so the core experience is immediately explorable.
- Dinosaur and prehistoric seed datasets are sourced from the Paleobiology Database and matched against the GBIF taxonomy backbone before indexing.
- Service modules provide optional live species, taxonomy, media, and video enrichment.
- The app includes caching, error reporting, confirmation, and toast services to support long-running exploration workflows.
- Building a 3D model cuts the animal out on your computer, then sends the cut-out to Stable Fast 3D or TRELLIS on Hugging Face, or to Tripo with your own key. Free runs share a small daily allowance, and a free Hugging Face token raises it.
- Sketchfab models can be searched and viewed without an account. Downloading them needs a free Sketchfab API token, added in Settings.
- AI Naturalist tools rely on external providers and need a key.
