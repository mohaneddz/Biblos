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
- [x] **Phase 2 — Identity, Tokens, Fonts & Unified Shell:** CSS token system (`light` + `dark`), Manrope + Source Serif 4 typography, new branching-cell `BiblosEmblem` vector logo + app favicon, unified `TopNav` desktop bar with native Tauri window controls, Back/Forward, theme toggle, and global `Ctrl+K` Command Palette (`GlobalSearchModal`).
- [x] **Phase 3 — Replaceable Asset System & Manifest:** Versioned `src/data/assetManifest.ts`, slot-based `src/services/assetPackLoader.ts` with drop-in external override support (`/asset-pack/manifest.json`), and `<EditorialOrnament slot="..." />` component with graceful failure fallback (zero hardcoded decorative file paths in pages).
- [x] **Phase 4 — Core Editorial Pages:** `Home.tsx` (Discover), 3-pane `Species.tsx` (Species Catalogue + live Inspector), and flagship tabbed `SpeciesDetail.tsx` (Species Profile + real `geologicalEra`/`depthZone`).
- [x] **Phase 5 — Explorers & Systems:** Dual-theme `TreeOfLife.tsx` & `InteractiveTreeCanvas.tsx` (Cladogram, Radial Canopy, Taxonomic Outline, specimen thumbnails, live Overview Minimap), 3-mode `Explorer.tsx` (Geography + Traits + ICS Deep Time backed by SQLite prehistoric records), and spotlight `Ecosystems.tsx` (Habitats) with corrected biome category IDs.
- [x] **Phase 6 — Lab, Journal & Companion:** `Compare.tsx` + `CompareTable.tsx` (Comparative Biology Lab with verified relative scale & shared taxonomy fork), `Collection.tsx` (3-pane Field Journal with persisted per-species field notes), `AiNaturalist.tsx`, and `Settings.tsx` (with Living Systems / Nocturnal Museum appearance switcher).
- [x] **Phase 7 — Verification & Documentation:** `tsc && vite build` clean, live Light/Dark browser verification, and project docs synced.

---

## 4. Integrating `Biblos_Zoes_Asset_Pack.zip`

No page code edits are required when the external asset pack is ready:
1. Extract `Biblos_Zoes_Asset_Pack.zip` into `public/asset-pack/`.
2. Add `public/asset-pack/manifest.json` mapping any subset of the 9 semantic slots (`discover-taxonomy-margin`, `discover-featured-corner`, `discover-habitats-margin`, `catalogue-header-corner`, `profile-context-margin`, `compare-header-margin`, `collection-journal-margin`, `deeptime-mural`, `deeptime-fossil-corner`) to relative file paths:
```json
{
  "version": "1.0.0",
  "baseUrl": "/asset-pack/",
  "slots": {
    "discover-taxonomy-margin": { "filepath": "botanical/leaf-skeleton.webp" },
    "compare-header-margin": { "filepath": "botanical/branch-corner.webp" },
    "deeptime-mural": { "filepath": "scenes/late-jurassic.webp", "altText": "Artistic Late Jurassic reconstruction" }
  }
}
```
3. `loadExternalAssetPack()` loads `/asset-pack/manifest.json` automatically at runtime and notifies every `<EditorialOrnament />` instance; missing or invalid files fall back cleanly without errors.
