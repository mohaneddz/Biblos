import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ComposableMap, Geographies, Geography, ZoomableGroup } from "react-simple-maps";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Globe,
  History,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { SpeciesImage } from "../components/SpeciesImage";
import { EditorialOrnament } from "../components/EditorialOrnament";
import { resolveEditorialAsset } from "../services/assetPackLoader";
import { continents } from "../data/discovery";
import { ecosystems } from "../data/ecosystems";
import { previewAnimalFromHit, searchSpeciesLocal } from "../services/speciesStore";
import type { Animal, Continent } from "../types/animal";
import { isLatinText } from "../services/gbifService";

type ExplorerMode = "geography" | "traits" | "deeptime";

const GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

const CONTINENT_COUNTRY_IDS: Record<string, Set<number>> = {
  Africa: new Set([12, 24, 72, 108, 120, 132, 140, 144, 148, 174, 175, 178, 180, 204, 226, 231, 232, 260, 262, 266, 270, 288, 324, 384, 404, 426, 430, 434, 450, 454, 466, 478, 504, 508, 516, 562, 566, 624, 638, 646, 678, 686, 694, 706, 710, 716, 729, 732, 788, 800, 818, 834, 894]),
  Asia: new Set([4, 31, 48, 50, 64, 96, 104, 116, 142, 156, 158, 268, 356, 360, 364, 368, 376, 392, 398, 400, 408, 410, 414, 417, 418, 422, 458, 462, 496, 524, 512, 586, 608, 634, 643, 682, 703, 704, 784, 760, 762, 764, 792, 860]),
  Europe: new Set([8, 20, 40, 56, 70, 100, 112, 191, 203, 208, 233, 246, 250, 276, 300, 348, 352, 372, 380, 428, 438, 440, 442, 470, 492, 498, 499, 528, 578, 616, 620, 642, 688, 703, 705, 724, 752, 756, 804, 826]),
  "North America": new Set([28, 44, 52, 84, 124, 188, 192, 214, 222, 320, 332, 340, 388, 484, 558, 591, 659, 662, 670, 780]),
  "South America": new Set([32, 68, 76, 152, 170, 218, 328, 600, 604, 740, 858, 862]),
  Australia: new Set([36, 540, 548, 598]),
  Antarctica: new Set([10]),
};

type GeologicalPeriod = {
  id: string;
  name: string;
  era: "Paleozoic" | "Mesozoic" | "Cenozoic";
  ageRangeMa: string;
  summary: string;
  matchTokens: string[];
};

/** Sourced from International Commission on Stratigraphy (ICS 2024 Chronostratigraphic Chart) */
const GEOLOGICAL_PERIODS: GeologicalPeriod[] = [
  {
    id: "cambrian",
    name: "Cambrian",
    era: "Paleozoic",
    ageRangeMa: "538.8 – 485.4 Ma",
    summary: "Rapid diversification of marine animal body plans, arthropods including trilobites, and early chordates.",
    matchTokens: ["cambrian"],
  },
  {
    id: "ordovician",
    name: "Ordovician",
    era: "Paleozoic",
    ageRangeMa: "485.4 – 443.8 Ma",
    summary: "Major radiation of marine invertebrates, cephalopods, corals, and early jawless fishes.",
    matchTokens: ["ordovician"],
  },
  {
    id: "silurian",
    name: "Silurian",
    era: "Paleozoic",
    ageRangeMa: "443.8 – 419.2 Ma",
    summary: "Colonization of land by vascular plants and arthropods alongside eurypterids and early jawed fishes.",
    matchTokens: ["silurian"],
  },
  {
    id: "devonian",
    name: "Devonian",
    era: "Paleozoic",
    ageRangeMa: "419.2 – 358.9 Ma",
    summary: "Diversification of armored placoderms, ammonoids, early forests, and the first tetrapods.",
    matchTokens: ["devonian"],
  },
  {
    id: "carboniferous",
    name: "Carboniferous",
    era: "Paleozoic",
    ageRangeMa: "358.9 – 298.9 Ma",
    summary: "Vast coal-forming swamp forests, giant arthropods, early amniotes, and flourishing sharks.",
    matchTokens: ["carboniferous", "mississippian", "pennsylvanian"],
  },
  {
    id: "permian",
    name: "Permian",
    era: "Paleozoic",
    ageRangeMa: "298.9 – 251.9 Ma",
    summary: "Supercontinent Pangaea dominated by synapsids and early archosaurs prior to the end-Permian extinction.",
    matchTokens: ["permian"],
  },
  {
    id: "triassic",
    name: "Triassic",
    era: "Mesozoic",
    ageRangeMa: "251.9 – 201.4 Ma",
    summary: "Post-extinction recovery witnessing the origin of dinosaurs, pterosaurs, marine reptiles, and early mammals.",
    matchTokens: ["triassic"],
  },
  {
    id: "jurassic",
    name: "Jurassic",
    era: "Mesozoic",
    ageRangeMa: "201.4 – 145.0 Ma",
    summary: "Warm greenhouse climates with conifer-cycad forests, giant sauropods, theropods, ammonites, and early birds.",
    matchTokens: ["jurassic"],
  },
  {
    id: "cretaceous",
    name: "Cretaceous",
    era: "Mesozoic",
    ageRangeMa: "145.0 – 66.0 Ma",
    summary: "Rise of flowering plants (angiosperms), horned and duck-billed dinosaurs, mosasaurs, and tyrannosaurs.",
    matchTokens: ["cretaceous"],
  },
  {
    id: "paleogene",
    name: "Paleogene",
    era: "Cenozoic",
    ageRangeMa: "66.0 – 23.0 Ma",
    summary: "Rapid mammalian and avian radiation into terrestrial and marine niches following the K–Pg extinction.",
    matchTokens: ["paleogene", "paleocene", "eocene", "oligocene"],
  },
  {
    id: "neogene",
    name: "Neogene",
    era: "Cenozoic",
    ageRangeMa: "23.0 – 2.58 Ma",
    summary: "Expansion of grasslands, grazing mammals, modern marine megafauna, and early hominins.",
    matchTokens: ["neogene", "miocene", "pliocene"],
  },
  {
    id: "quaternary",
    name: "Quaternary",
    era: "Cenozoic",
    ageRangeMa: "2.58 – 0 Ma",
    summary: "Ice Age megafauna including mammoths and saber-toothed cats transitioning into Holocene ecosystems.",
    matchTokens: ["quaternary", "pleistocene", "holocene"],
  },
];

const TRAIT_GROUPS = {
  diet: ["Carnivore", "Herbivore", "Omnivore", "Insectivore", "Filter Feeder", "Piscivore"],
  status: [
    "Critically Endangered",
    "Endangered",
    "Vulnerable",
    "Near Threatened",
    "Least Concern",
    "Extinct",
  ],
  activity: ["Diurnal", "Nocturnal", "Crepuscular", "Cathemeral"],
};

function nameOf(a: Animal) {
  return isLatinText(a.commonName) ? a.commonName : a.classification?.species || a.scientificName;
}

export default function Explorer() {
  const [searchParams, setSearchParams] = useSearchParams();
  const modeParam = (searchParams.get("mode") as ExplorerMode | null) ?? "geography";
  const mode: ExplorerMode =
    modeParam === "traits" || modeParam === "deeptime" ? modeParam : "geography";

  const selectedContinent = (searchParams.get("continent") as Continent | null) ?? "Africa";
  const [geoQuery, setGeoQuery] = useState("");
  const [geoHabitat, setGeoHabitat] = useState("");
  const [geoSpecies, setGeoSpecies] = useState<Animal[]>([]);
  const [geoTotal, setGeoTotal] = useState(0);
  const [selectedSpecies, setSelectedSpecies] = useState<Animal | null>(null);
  const [mapZoom, setMapZoom] = useState(1);
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);

  // Deep Time state
  const [periodIndex, setPeriodIndex] = useState(7); // Jurassic default
  const [extinctPool, setExtinctPool] = useState<Animal[]>([]);
  const [extinctLoading, setExtinctLoading] = useState(false);

  const setMode = (nextMode: ExplorerMode) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("mode", nextMode);
        return next;
      },
      { preventScrollReset: true },
    );
  };

  const setContinent = (continent: Continent) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("continent", continent);
        return next;
      },
      { preventScrollReset: true },
    );
  };

  // Query real local SQLite species for Geography mode
  useEffect(() => {
    if (mode !== "geography") return;
    let active = true;
    void searchSpeciesLocal(geoQuery.trim(), 48, 0, {
      continent: selectedContinent,
      habitat: geoHabitat || undefined,
    }).then((res) => {
      if (!active) return;
      const list = res.hits.map(previewAnimalFromHit);
      setGeoSpecies(list);
      setGeoTotal(res.total_count ?? list.length);
      setSelectedSpecies((prev) =>
        prev && list.some((x) => x.id === prev.id) ? prev : list[0] ?? null,
      );
    });
    return () => {
      active = false;
    };
  }, [mode, selectedContinent, geoQuery, geoHabitat]);

  // Query real local SQLite extinct taxa for Deep Time mode
  useEffect(() => {
    if (mode !== "deeptime" || extinctPool.length > 0) return;
    let active = true;
    setExtinctLoading(true);
    void searchSpeciesLocal("", 250, 0, { extinctOnly: true })
      .then((res) => {
        if (!active) return;
        setExtinctPool(res.hits.map(previewAnimalFromHit));
      })
      .finally(() => {
        if (active) setExtinctLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, extinctPool.length]);

  const activePeriod = GEOLOGICAL_PERIODS[periodIndex];

  const periodTaxa = useMemo(() => {
    if (!activePeriod) return [];
    const matched = extinctPool.filter((taxon) => {
      const eraText = (taxon.geologicalEra || "").toLowerCase();
      return activePeriod.matchTokens.some((token) => eraText.includes(token));
    });
    return matched;
  }, [extinctPool, activePeriod]);

  const activeCountrySet = CONTINENT_COUNTRY_IDS[selectedContinent] ?? null;

  return (
    <div className="page-frame">
      {/* Mode Switch Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="eyebrow-label">Spatial, Trait &amp; Geological Atlas</span>
          <h1 className="page-title mt-1">Explorer</h1>
        </div>

        <div
          role="tablist"
          aria-label="Explorer modes"
          className="inline-flex rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 self-start md:self-end"
        >
          {(
            [
              ["geography", "Geography", Globe],
              ["traits", "Traits & Ecology", Compass],
              ["deeptime", "Deep Time", History],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => setMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                mode === id
                  ? "bg-[var(--accent-primary)] text-white"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── MODE 1: GEOGRAPHY EXPLORER (matches 05_Geographic_Explorer.png) ────── */}
      {mode === "geography" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] items-start">
          {/* Left Species & Region Filter Rail */}
          <aside className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3 max-h-[76vh]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={geoQuery}
                onChange={(e) => setGeoQuery(e.target.value)}
                placeholder="Filter regional species..."
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-1">
                  Region
                </label>
                <select
                  value={selectedContinent}
                  onChange={(e) => setContinent(e.target.value as Continent)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
                >
                  {continents.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-1">
                  Habitat
                </label>
                <select
                  value={geoHabitat}
                  onChange={(e) => setGeoHabitat(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
                >
                  <option value="">All</option>
                  {["Rainforest", "Forest", "Savannah", "Desert", "Ocean", "Mountain", "Wetland", "Tundra"].map(
                    (h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2 text-xs">
              <span className="font-bold text-[var(--ink-primary)]">
                Species ({geoTotal.toLocaleString()})
              </span>
              <Link
                to={`/species?continent=${encodeURIComponent(selectedContinent)}`}
                className="text-[0.72rem] font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Open all →
              </Link>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {geoSpecies.map((animal) => {
                const isSelected = selectedSpecies?.id === animal.id;
                return (
                  <button
                    key={animal.id}
                    type="button"
                    onClick={() => setSelectedSpecies(animal)}
                    className={`flex w-full items-center gap-2.5 rounded-lg border p-2 text-left transition cursor-pointer ${
                      isSelected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="h-11 w-12 shrink-0 overflow-hidden rounded-md bg-[var(--bg-surface-muted)]">
                      <SpeciesImage
                        animal={animal}
                        className="h-full w-full"
                        fitClassName="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[var(--ink-primary)]">
                        {nameOf(animal)}
                      </p>
                      <p className="truncate text-[0.7rem] scientific-name text-[var(--ink-muted)]">
                        {animal.scientificName}
                      </p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                  </button>
                );
              })}
              {geoSpecies.length === 0 && (
                <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
                  No matching local records for this region filter.
                </p>
              )}
            </div>
          </aside>

          {/* Right Map + Bottom Species Preview */}
          <div className="flex flex-col gap-4 min-w-0">
            <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[#101814] text-[#F2F0E6]">
              {/* Continent quick bar */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-[#0B110E]/90 px-3.5 py-2.5">
                {continents.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setContinent(c)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      selectedContinent === c
                        ? "bg-[#CB5A42] text-white"
                        : "bg-white/6 text-[#D2D4CA] hover:bg-white/12 hover:text-white"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <div className="relative h-[24rem] w-full">
                <ComposableMap
                  projection="geoEqualEarth"
                  projectionConfig={{ scale: 155 }}
                  className="h-full w-full"
                >
                  <ZoomableGroup zoom={mapZoom} onMoveEnd={({ zoom }: { zoom: number }) => setMapZoom(zoom)}>
                    <Geographies geography={GEO_URL}>
                      {({
                        geographies,
                      }: {
                        geographies: Array<{
                          rsmKey: string;
                          id: string | number;
                          properties?: { name?: string };
                        }>;
                      }) =>
                        geographies.map((geo) => {
                          const numId = Number(geo.id);
                          const isHighlighted =
                            selectedContinent === "Oceans"
                              ? false
                              : Boolean(activeCountrySet?.has(numId));
                          return (
                            <Geography
                              key={geo.rsmKey}
                              geography={geo}
                              onMouseEnter={() => setHoveredCountry(geo.properties?.name || null)}
                              onMouseLeave={() => setHoveredCountry(null)}
                              onClick={() => {
                                for (const [cont, set] of Object.entries(CONTINENT_COUNTRY_IDS)) {
                                  if (set.has(numId)) {
                                    setContinent(cont as Continent);
                                    break;
                                  }
                                }
                              }}
                              style={{
                                default: {
                                  fill: isHighlighted ? "#CB5A42" : "#26352D",
                                  stroke: "#101814",
                                  strokeWidth: 0.6,
                                  outline: "none",
                                  cursor: "pointer",
                                },
                                hover: {
                                  fill: isHighlighted ? "#E0715A" : "#4A664D",
                                  stroke: "#F2F0E6",
                                  strokeWidth: 0.7,
                                  outline: "none",
                                  cursor: "pointer",
                                },
                                pressed: {
                                  fill: "#CB5A42",
                                  outline: "none",
                                },
                              }}
                            />
                          );
                        })
                      }
                    </Geographies>
                  </ZoomableGroup>
                </ComposableMap>

                {/* Map Zoom Controls */}
                <div className="absolute right-3 top-3 flex flex-col gap-1 rounded-lg border border-white/12 bg-[#0B110E]/85 p-1 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setMapZoom((z) => Math.min(4, z * 1.35))}
                    className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/10 cursor-pointer"
                    aria-label="Zoom in map"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapZoom((z) => Math.max(1, z / 1.35))}
                    className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/10 cursor-pointer"
                    aria-label="Zoom out map"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapZoom(1)}
                    className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/10 cursor-pointer"
                    aria-label="Reset map zoom"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Map Semantics Legend */}
                <div className="absolute bottom-3 left-3 rounded-lg border border-white/12 bg-[#0B110E]/88 px-3 py-2 text-[0.7rem] text-[#D2D4CA] backdrop-blur-md">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#CB5A42]" />
                      Selected Region: {selectedContinent}
                    </span>
                    {hoveredCountry && <span className="text-[#A5B8A2]">· {hoveredCountry}</span>}
                  </div>
                  <p className="mt-0.5 text-[0.65rem] text-[#98A49B]">
                    Continental occurrence highlight (regional metadata, not point-level GPS tracking)
                  </p>
                </div>
              </div>
            </div>

            {/* Selected Species Drawer */}
            {selectedSpecies && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 md:grid-cols-[12rem_minmax(0,1fr)_auto] items-center">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
                  <SpeciesImage
                    animal={selectedSpecies}
                    className="h-full w-full"
                    fitClassName="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <span className="eyebrow-label">Selected Regional Record</span>
                  <h3 className="mt-0.5 text-xl font-extrabold text-[var(--ink-primary)] truncate">
                    {nameOf(selectedSpecies)}
                  </h3>
                  <p className="text-xs scientific-name text-[var(--ink-muted)]">
                    {selectedSpecies.scientificName} · {selectedSpecies.classification.className}
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {selectedSpecies.shortDescription}
                  </p>
                </div>
                <Link
                  to={`/species/${selectedSpecies.id}`}
                  className="primary-button !rounded-lg text-xs shrink-0"
                >
                  Open Profile <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODE 2: TRAITS & ECOLOGY EXPLORER ──────────────────────────────────── */}
      {mode === "traits" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Diet */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <span className="eyebrow-label">Trophic Niches</span>
              <h2 className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">Dietary Profiles</h2>
              <div className="mt-4 grid gap-2">
                {TRAIT_GROUPS.diet.map((diet) => (
                  <Link
                    key={diet}
                    to={`/explore/diet/${encodeURIComponent(diet.toLowerCase())}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition"
                  >
                    <span>{diet}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  </Link>
                ))}
              </div>
            </section>

            {/* Conservation Status */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <span className="eyebrow-label">IUCN Categories</span>
              <h2 className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">Conservation Tiers</h2>
              <div className="mt-4 grid gap-2">
                {TRAIT_GROUPS.status.map((status) => (
                  <Link
                    key={status}
                    to={`/explore/status/${encodeURIComponent(status.toLowerCase())}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition"
                  >
                    <span>{status}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  </Link>
                ))}
              </div>
            </section>

            {/* Activity Patterns + Habitats */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <span className="eyebrow-label">Circadian Rhythms</span>
              <h2 className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">Activity Patterns</h2>
              <div className="mt-4 grid gap-2">
                {TRAIT_GROUPS.activity.map((act) => (
                  <Link
                    key={act}
                    to={`/explore/activity/${encodeURIComponent(act.toLowerCase())}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition"
                  >
                    <span>{act}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  </Link>
                ))}
              </div>

              <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                <p className="text-xs text-[var(--ink-muted)]">
                  Explore all <strong>{ecosystems.length}</strong> documented terrestrial and marine biomes in the Habitats atlas.
                </p>
                <Link to="/ecosystems" className="ghost-button !rounded-lg !min-h-9 mt-3 w-full text-xs">
                  Open Habitats Atlas <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ── MODE 3: DEEP TIME GEOLOGICAL TIMELINE (matches 10_Deep_Time.png) ───── */}
      {mode === "deeptime" && activePeriod && (
        <div className="space-y-5">
          {/* Interactive ICS Chronostratigraphic Ruler */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={periodIndex <= 0}
                  onClick={() => setPeriodIndex((i) => Math.max(0, i - 1))}
                  className="ghost-button !rounded-lg !min-h-8 !px-2.5 text-xs"
                  aria-label="Older geological period"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Older
                </button>
                <button
                  type="button"
                  disabled={periodIndex >= GEOLOGICAL_PERIODS.length - 1}
                  onClick={() => setPeriodIndex((i) => Math.min(GEOLOGICAL_PERIODS.length - 1, i + 1))}
                  className="ghost-button !rounded-lg !min-h-8 !px-2.5 text-xs"
                  aria-label="Younger geological period"
                >
                  Younger <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="text-[0.7rem] text-[var(--ink-muted)]">
                Boundaries: International Commission on Stratigraphy (ICS)
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12 gap-1">
              {GEOLOGICAL_PERIODS.map((period, idx) => {
                const isSelected = idx === periodIndex;
                return (
                  <button
                    key={period.id}
                    type="button"
                    onClick={() => setPeriodIndex(idx)}
                    className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                      isSelected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white shadow-sm"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <span className={`text-[0.58rem] font-bold uppercase tracking-[0.12em] ${isSelected ? "text-white/80" : "text-[var(--ink-muted)]"}`}>
                      {period.era}
                    </span>
                    <span className="text-xs font-extrabold leading-tight mt-0.5 truncate w-full">
                      {period.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Feature Diorama + Period Inspector */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.55fr_1fr] items-stretch">
            <div className="relative min-h-[19rem] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#101814] shadow-[var(--shadow-panel)]">
              <img
                src={resolveEditorialAsset("deeptime-mural").filepath}
                alt={resolveEditorialAsset("deeptime-mural").altText}
                className="h-full w-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E]/90 via-[#0B110E]/30 to-transparent" />
              <span className="absolute top-3 right-3 rounded bg-black/65 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[#F2F0E6] backdrop-blur-sm">
                Artistic reconstruction (non-evidentiary)
              </span>
              <div className="absolute bottom-5 left-6 right-6 text-[#F2F0E6]">
                <span className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#C0A574]">
                  {activePeriod.era} Era · {activePeriod.ageRangeMa}
                </span>
                <h2 className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-[-0.03em]">
                  The {activePeriod.name} Period
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#E6E3D6]/90">
                  {activePeriod.summary}
                </p>
              </div>
            </div>

            <aside className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between">
              <EditorialOrnament
                slot="deeptime-fossil-corner"
                className="absolute -right-8 -top-6 w-36 opacity-35"
              />
              <div className="relative z-10">
                <span className="eyebrow-label">Stratigraphic Dossier</span>
                <h3 className="mt-1 text-2xl font-extrabold text-[var(--ink-primary)]">
                  {activePeriod.name}
                </h3>
                <dl className="mt-4 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] text-xs">
                  <div className="flex justify-between py-2">
                    <dt className="font-bold text-[var(--ink-muted)]">Era</dt>
                    <dd className="font-semibold text-[var(--ink-primary)]">{activePeriod.era}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="font-bold text-[var(--ink-muted)]">Age Range</dt>
                    <dd className="font-semibold text-[var(--ink-primary)]">{activePeriod.ageRangeMa}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="font-bold text-[var(--ink-muted)]">Indexed Fossil Taxa</dt>
                    <dd className="font-bold text-[var(--accent-primary)]">
                      {extinctLoading ? "Loading..." : `${periodTaxa.length} matching`}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Fossil taxa below are filtered directly from the local PBDB + GBIF prehistoric SQLite index using verified <code className="font-mono text-[0.7rem]">geological_era</code> fields.
                </p>
              </div>

              <Link
                to="/species?realm=Prehistoric"
                className="relative z-10 primary-button !rounded-lg mt-4 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" /> Browse All Prehistoric Taxa
              </Link>
            </aside>
          </div>

          {/* Real Fossil Record Strip for Selected Period */}
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="eyebrow-label">Fossil Record</span>
                <h3 className="text-lg font-extrabold text-[var(--ink-primary)]">
                  Documented {activePeriod.name} Taxa ({periodTaxa.length})
                </h3>
              </div>
            </div>

            {extinctLoading ? (
              <p className="text-xs text-[var(--ink-muted)]">Querying local prehistoric index...</p>
            ) : periodTaxa.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {periodTaxa.slice(0, 12).map((taxon) => (
                  <Link
                    key={taxon.id}
                    to={`/species/${taxon.id}`}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)] transition"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--bg-surface-muted)]">
                      <SpeciesImage
                        animal={taxon}
                        className="h-full w-full"
                        fitClassName="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-bold text-[var(--ink-primary)]">
                        {nameOf(taxon)}
                      </p>
                      <p className="truncate text-[0.68rem] scientific-name text-[var(--ink-muted)]">
                        {taxon.scientificName}
                      </p>
                      <p className="mt-1 truncate text-[0.62rem] font-semibold text-[var(--accent-primary)]">
                        {taxon.geologicalEra}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">
                No taxa in the top 250 indexed extinct records carry the exact &ldquo;{activePeriod.name}&rdquo; tag yet. Try Jurassic, Cretaceous, Permian, or Devonian—or browse the full Prehistoric catalogue.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
