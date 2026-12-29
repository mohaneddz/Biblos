import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Compass, Globe, Search, Thermometer, X } from "lucide-react";
import { EcosystemCard } from "../components/EcosystemCard";
import { PageHeader } from "../components/PageHeader";
import { SpeciesImage } from "../components/SpeciesImage";
import { ecosystems, getFeaturedEcosystemSpecies } from "../data/ecosystems";
import { useWikipediaSummaries } from "../services/wikipedia";

type BiomeCategory = "All" | "Terrestrial" | "Aquatic" | "Coastal" | "Polar" | "Arid";

const CATEGORY_MAP: Record<Exclude<BiomeCategory, "All">, Set<string>> = {
  Terrestrial: new Set(["african-savanna", "tropical-rainforest", "temperate-forest", "taiga", "alpine", "mediterranean-scrub"]),
  Aquatic: new Set(["freshwater-wetland", "river-floodplain", "coral-reef", "kelp-forest", "open-ocean", "deep-ocean"]),
  Coastal: new Set(["mangrove", "estuary", "seagrass", "coral-reef", "kelp-forest"]),
  Polar: new Set(["tundra", "polar-sea-ice", "alpine", "taiga"]),
  Arid: new Set(["desert", "african-savanna", "mediterranean-scrub"]),
};

const FALLBACK_COVERS: Record<string, string> = {
  "tropical-rainforest": "/images/home/ecosystem-tropical-rainforest.jpg",
  "coral-reef": "/images/home/ecosystem-coral-reef.jpg",
  "african-savanna": "/images/home/ecosystem-african-savanna.jpg",
  tundra: "/images/home/ecosystem-arctic-tundra.jpg",
  "open-ocean": "/images/home/species-blue-whale.jpg",
  "deep-ocean": "/images/home/species-giant-pacific-octopus.jpg",
};

export default function Ecosystems() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<BiomeCategory>("All");
  const [spotlightId, setSpotlightId] = useState<string>("tropical-rainforest");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ecosystems.filter((eco) => {
      if (category !== "All" && !CATEGORY_MAP[category].has(eco.id)) {
        return false;
      }
      if (!q) return true;
      return (
        eco.title.toLowerCase().includes(q) ||
        eco.subtitle.toLowerCase().includes(q) ||
        eco.region.toLowerCase().includes(q) ||
        eco.climate.toLowerCase().includes(q) ||
        eco.habitatFilters.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  const spotlight = useMemo(
    () => ecosystems.find((e) => e.id === spotlightId) ?? ecosystems[0],
    [spotlightId],
  );
  const spotlightSummaries = useWikipediaSummaries([spotlight.articleTitle]);
  const spotlightImg =
    spotlightSummaries[spotlight.articleTitle]?.thumbnailUrl ||
    FALLBACK_COVERS[spotlight.id] ||
    "/images/home/ecosystem-tropical-rainforest.jpg";
  const spotlightSpecies = useMemo(() => getFeaturedEcosystemSpecies(spotlight), [spotlight]);

  return (
    <div className="page-frame">
      <PageHeader
        eyebrow="BIOMES & ECOSYSTEMS"
        title="Habitats"
        description={`Explore ${ecosystems.length} terrestrial, freshwater, coastal, polar, and marine biomes with representative species and climate profiles.`}
        storageKey="ecosystems"
      />

      {/* ── EDITORIAL HABITAT SPOTLIGHT (matches 06_Habitats.png) ──────────────── */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)]">
        {/* Panoramic Banner */}
        <div className="relative h-56 sm:h-64 w-full overflow-hidden bg-[#101814]">
          <img
            src={spotlightImg}
            alt={spotlight.title}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D1410]/90 via-[#0D1410]/35 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 text-[#F2F0E6]">
            <span className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#A5B8A2]">
              Habitats · {spotlight.atlasLabel}
            </span>
            <h2 className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-[-0.03em]">
              {spotlight.title}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[#E6E3D6]/90">{spotlight.subtitle}</p>
          </div>
        </div>

        {/* 3-Column Habitat Dossier */}
        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-[1.25fr_1fr_1fr]">
          <div>
            <h3 className="text-base font-extrabold text-[var(--ink-primary)]">Ecological Structure</h3>
            <p className="mt-2 text-sm leading-7 text-[var(--ink-secondary)]">
              {spotlight.description}
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-[var(--ink-secondary)]">
              {spotlight.fieldNotes.map((note) => (
                <li key={note} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] pt-4 lg:pt-0 lg:pl-6">
            <h3 className="text-base font-extrabold text-[var(--ink-primary)]">Notable Species</h3>
            <p className="text-xs text-[var(--ink-muted)]">Representative life forms from this habitat.</p>
            <div className="mt-3 space-y-2">
              {spotlightSpecies.slice(0, 4).map((sp) => (
                <Link
                  key={sp.id}
                  to={`/species/${sp.id}`}
                  className="flex items-center gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 hover:border-[var(--accent-primary)] transition"
                >
                  <div className="h-10 w-12 shrink-0 overflow-hidden rounded-md bg-[var(--bg-surface-muted)]">
                    <SpeciesImage animal={sp} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[var(--ink-primary)]">{sp.commonName}</p>
                    <p className="truncate text-[0.7rem] scientific-name text-[var(--ink-muted)]">
                      {sp.scientificName}
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                </Link>
              ))}
            </div>
          </div>

          <div className="border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] pt-4 lg:pt-0 lg:pl-6 flex flex-col justify-between">
            <div>
              <h3 className="text-base font-extrabold text-[var(--ink-primary)]">Habitat Overview</h3>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-start gap-2">
                  <Globe className="h-3.5 w-3.5 mt-0.5 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <dt className="font-bold text-[var(--ink-muted)]">Distribution</dt>
                    <dd className="text-[var(--ink-primary)]">{spotlight.region}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Thermometer className="h-3.5 w-3.5 mt-0.5 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <dt className="font-bold text-[var(--ink-muted)]">Climate</dt>
                    <dd className="text-[var(--ink-primary)]">{spotlight.climate}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Compass className="h-3.5 w-3.5 mt-0.5 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <dt className="font-bold text-[var(--ink-muted)]">Key Characteristics</dt>
                    <dd className="text-[var(--ink-secondary)]">{spotlight.highlights.join(" · ")}</dd>
                  </div>
                </div>
              </dl>
            </div>

            <Link
              to={`/ecosystems/${spotlight.id}`}
              className="primary-button !rounded-lg mt-5 w-full text-xs"
            >
              Explore habitat dossier <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["All", "Terrestrial", "Aquatic", "Coastal", "Polar", "Arid"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                category === cat
                  ? "bg-[var(--accent-primary)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search habitats, regions, climate..."
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-8 text-xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* All Habitats Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((eco) => (
          <div key={eco.id} onMouseEnter={() => setSpotlightId(eco.id)}>
            <EcosystemCard ecosystem={eco} />
          </div>
        ))}
      </div>
    </div>
  );
}
