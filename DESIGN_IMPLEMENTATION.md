# Biblos Zoes — Desktop Redesign Implementation Plan & Audit

**Checkpoint Commit:** `c3c691a` (tagged `checkpoint/pre-redesign` on branch `fix/catalog-rebuild`)  
**Stack Preserved:** Tauri v2 + Rust (`rusqlite` bundled FTS5 SQLite) + React 18 + TypeScript + Vite 6 + Tailwind CSS v4 + React Router v7 + `react-simple-maps`

---

## 1. Repository Audit Summary

### Existing Runtime & Data Coverage
- **Local SQLite Catalog (`src-tauri/biblos.sqlite3`):** **20,436** indexed taxa (`Animals`: 10,891 · `Plants`: 5,210 · `Fungi`: 2,508 · `Microcosmos`: 1,827), including **843** extinct/prehistoric records (**729** with populated `geological_era`) and **829** deep-sea records (`depth_zone`).
- **Curated Static Data:** 20 rich seed species (`src/data/animals.ts`), 18 ecosystems (`src/data/ecosystems.ts`), 53 canonical taxonomy nodes (`src/data/treeOfLife.ts`), 72 attributed taxon covers (`src/data/classCovers.ts`), plus attributed local photography in `public/images/home/`.
- **Persisted User State (Preserved 100%):** `biblos.favorites`, `biblos.bookmarks`, `biblos.recent`, `biblos.folders`, `biblos.hidden`, `biblos.settings`, `biblos.species.*`, `biblos.chat_sessions`, `biblos.chat-settings`, `biblos.section_states`, `biblos.tree-of-life.view`, `biblos.tree-of-life.layout`.
- **Tauri Backend Commands (13 commands):** All existing Rust commands preserved (`initialize_species_store`, `search_species_local`, `lookup_species_and_store`, `hydrate_species_profile`, `delete_species_local`, `ask_ai_naturalist`, `has_groq_env_key`, etc.).

### Audit Findings Addressed in Redesign
1. **Brand typo:** `index.html` had `<title>Biblos Zoos</title>` → corrected to **Biblos Zoes** with custom branching-cell SVG emblem.
2. **Duplicate Chrome:** Previously combined a 40px top titlebar AND a 18rem left sidebar. Replaced with a **single unified desktop top navigation bar** integrating the Biblos Zoes emblem, Back/Forward history controls, primary nav (`Discover`, `Species`, `Tree of Life`, `Explorer`, `Habitats`, `Compare`, `Collection`, `Naturalist`), persistent global `Ctrl+K` search trigger, Light/Dark theme switcher, Settings, and native Tauri window controls.
3. **Theme Support:** Previously dark-only. Implementing full intentional **Living Systems (Light)** (`#F2F0E6` paper, `#18211F` ink, `#A5B8A2` eucalyptus, `#CB5A42` terracotta) AND **Nocturnal Museum (Dark)** (`#101814` charcoal-green, `#26352D` forest surface, `#E6E3D6` limestone, `#C0A574` antique brass) via CSS custom properties & `data-theme`.
4. **Hardcoded / Inconsistent Data:**
   - `Explorer.tsx` hardcoded `21,544` species and `15` biomes → replaced with real queried counts from `searchSpeciesLocal` and `ecosystems.length` (18).
   - `Ecosystems.tsx` category filter IDs (`seagrass-meadow`, `rocky-intertidal`, `arctic-tundra`) mismatched `ecosystems.ts` (`seagrass`, `tundra`) → corrected to match actual biome IDs.
   - `SpeciesDetail.tsx` omitted `geologicalEra` and `depthZone` despite SQLite having them → surfaced cleanly in overview/profile metadata.
   - **Deep Time mode:** Now backed by the real 729 prehistoric records with `geological_era` in SQLite, integrated into `/explorer` (Geography / Traits / Deep Time modes) with sourced ICS geological boundaries and transparent reconstruction labels.

---

## 2. Asset Strategy & Quota Budget

- **Original Non-Evidentiary Botanical/Editorial Ornaments (Pilot Batch: 8 generated assets):**
  1. `botanical-leaf-skeleton.png` — Translucent warm-terracotta/sepia skeletonized leaf venation ornament for editorial margins.
  2. `botanical-fern-frond.png` — Isolated botanical fern frond illustration for marginal framing.
  3. `specimen-ammonite-etching.png` — Archival natural-history copperplate ammonite shell engraving (Field Atlas motif).
  4. `specimen-diatom-cells.png` — Translucent geometric diatom / cellular rosette plate for Living Systems accents.
  5. `specimen-botanical-branch.png` — Pressed botanical twig & leaves marginal illustration for Compare & Collection headers.
  6. `specimen-octopus-etching.png` — Vintage sepia cephalopod natural-history marginal plate for Collection/Profile accents.
  7. `deeptime-mesozoic-scene.png` — Non-evidentiary artistic illustration of a Late Jurassic forest & marine shelf (explicitly labeled "Artistic reconstruction").
  8. `hero-iridescent-beetle.png` — Artistic macro natural-history cover plate for Living Systems Discover hero fallback/edition banner (explicitly labeled as artistic illustration; species profiles always use verified licensed photographs).
- **Manifest & Attribution (`src/data/assetManifest.ts`):** Versioned TypeScript manifest recording `asset_id`, `category`, `role`, `filepath`, `license`, `attribution`, `isEvidentiary`, `themeCompatibility`, `safeTextArea`, and `fallback` for both the generated non-evidentiary ornaments AND the existing attributed local photography in `public/images/home/`.
- **Strict Scientific Integrity:** Zero generated images are ever used as factual species photos, anatomical proof, or range data.

---

## 3. Phased Execution Checklist

- [x] **Phase 1 — Audit & Checkpoint:** Full inventory, `checkpoint/pre-redesign` git tag, `DESIGN_IMPLEMENTATION.md`.
- [ ] **Phase 2 — Identity, Tokens, Fonts & Unified Shell:** CSS token system (`light` + `dark`), Manrope + Source Serif 4 typography, new branching-cell `BiblosEmblem` vector logo + app favicon, unified `TopNav` desktop bar with native Tauri window controls, Back/Forward, theme toggle, and global `Ctrl+K` Command Palette (`GlobalSearchModal`).
- [ ] **Phase 3 — Curated Asset Pilot & Manifest:** Generate 8 non-evidentiary editorial/botanical ornaments, inspect quality, record in `src/data/assetManifest.ts` and `docs/ASSET_GENERATION_LOG.md`.
- [ ] **Phase 4 — Core Editorial Pages:**
  - `Home.tsx` (Discover): Living Systems asymmetric editorial hero with global search, rotating real DB featured species (deterministic daily + next/shuffle), illustrated browse-by-realm taxonomy ribbon (Animals, Plants, Fungi, Prehistoric, Deep Sea, Microcosmos), living specimen showcase, real recent/saved activity, curated habitats strip, and Tree of Life / Deep Time entry points.
  - `Species.tsx` (Species Catalogue): 3-pane desktop layout — compact left filter rail (Taxonomy tree + IUCN status + Continent + Habitat), dense specimen grid/list toggle in center, and live right Quick Inspector panel with mini range map & "View profile" CTA; preserves all URL params, pagination, and online lookup.
  - `SpeciesDetail.tsx` (Species Profile): Flagship editorial plate header (scientific italic binomial, taxonomy breadcrumb, Bookmark/Compare/Collection actions, structured facts), clean tabbed sections (`Overview`, `Characteristics & Measurements`, `Distribution & Habitat`, `Gallery & Media`, `Evolution & Relatives`), real `geologicalEra` / `depthZone` badges, and clean citation block (no developer-facing hydration banners).
- [ ] **Phase 5 — Explorers & Systems:**
  - `TreeOfLife.tsx` & `InteractiveTreeCanvas.tsx`: Full Living Systems / Nocturnal Museum dual-theme canvas with left control rail (View mode: Cladogram / Radial / Taxonomic List, Display toggles including specimen thumbnails & ranks, Clade filter, live interactive **Overview Minimap**), explicit distinction between taxonomic hierarchy & phylogeny, and clean right Selected Clade Inspector.
  - `Explorer.tsx`: Unified 3-mode explorer (`Geography` interactive map + species rail + bottom detail drawer; `Traits` filter explorer; `Deep Time` scrollable ICS geological timeline backed by real SQLite `geological_era` extinct taxa!).
  - `Ecosystems.tsx` & `EcosystemDetail.tsx`: Editorial Habitats hero showcase, fixed biome category filters, structured habitat overview + notable real species + related habitats strip.
- [ ] **Phase 6 — Lab, Journal & Companion:**
  - `Compare.tsx`: Comparative Biology Laboratory with species selectors, swap, side-by-side editorial trait table, verified-only common-scale silhouette comparison (honest "Unknown" handling), shared taxonomy ancestry tree, and AI Naturalist comparison summary.
  - `Collection.tsx`: Field Journal with real discovery progress bar, left collections/folders rail, central specimen cabinet grid/list, and right specimen field notes inspector (persisted in `localStorage` under `biblos.notes.<id>` while preserving all existing favorites/bookmarks/folders/hidden/recent data).
  - `AiNaturalist.tsx` & `AiNaturalistPanel.tsx`: Editorial 3-column Naturalist workspace (dark/ink history rail, clean paper/nocturnal reading canvas with cited sources & follow-up chips, right Current Species context card).
  - `Settings.tsx` & `LifeClass.tsx` & `TraitDetail.tsx`: Harmonized with the new Living Systems / Nocturnal Museum tokens and typography.
- [ ] **Phase 7 — Verification & Documentation:** Build (`tsc && vite build`), live visual verification in both Light and Dark themes across all screens, responsive checks (`1280×720` and wide), keyboard shortcut verification (`Ctrl+K`), README & `Biblos.md` updates, atomic commits.
