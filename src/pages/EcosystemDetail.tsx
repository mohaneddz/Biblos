import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { ComposableMap, Geographies, Geography, Sphere, ZoomableGroup } from "react-simple-maps";
import { ArrowLeft, ArrowRight, ArrowUpRight, Minus, Plus, RotateCcw } from "lucide-react";
import { AnimalCard } from "../components/AnimalCard";
import { HabitatPorthole } from "../components/living/HabitatPorthole";
import { HabitatStage } from "../components/living/HabitatStage";
import { SoilEdge } from "../components/living/SoilEdge";
import { sceneFor } from "../data/biomeScenes";
import { describesHabitat, ecosystems, getEcosystemById, getFeaturedEcosystemSpecies, type Ecosystem } from "../data/ecosystems";
import { previewAnimalFromHit, searchSpeciesLocal } from "../services/speciesStore";
import { useWikipediaSummaries } from "../services/wikipedia";
import type { Animal } from "../types/animal";

const GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const RESIDENT_LIMIT = 12;

/** ISO numeric country codes for the major countries of each continent. */
const CONTINENT_COUNTRIES: Record<string, Set<number>> = {
  Africa: new Set([12, 24, 72, 86, 108, 120, 132, 140, 144, 148, 174, 175, 178, 180, 204, 226, 231, 232, 260, 262, 266, 270, 288, 324, 384, 404, 426, 430, 434, 450, 454, 466, 478, 504, 508, 516, 562, 566, 624, 638, 646, 678, 686, 694, 706, 710, 716, 728, 729, 732, 788, 800, 818, 834, 854, 894]),
  Asia: new Set([4, 31, 48, 50, 64, 96, 104, 116, 142, 156, 158, 268, 356, 360, 364, 368, 376, 392, 398, 400, 408, 410, 414, 417, 418, 422, 458, 462, 496, 512, 524, 586, 608, 626, 634, 643, 682, 703, 704, 760, 762, 764, 784, 792, 795, 860, 887]),
  Europe: new Set([8, 20, 40, 56, 70, 100, 112, 191, 203, 208, 233, 246, 250, 276, 300, 348, 352, 372, 380, 428, 438, 440, 442, 470, 492, 498, 499, 528, 578, 616, 620, 630, 642, 643, 688, 703, 705, 724, 752, 756, 804, 826]),
  "North America": new Set([28, 44, 52, 84, 124, 188, 192, 214, 222, 304, 320, 332, 340, 388, 484, 558, 591, 659, 662, 670, 780, 840]),
  "South America": new Set([32, 68, 76, 152, 170, 218, 238, 328, 600, 604, 740, 858, 862]),
  Australia: new Set([36, 90, 242, 540, 548, 554, 598]),
  Antarctica: new Set([10]),
  Oceans: new Set([]),
};

function getContinentRelevance(numericId: number, continents: string[]): number {
  let maxScore = 0;
  for (const continent of continents) {
    const set = CONTINENT_COUNTRIES[continent];
    if (set && set.has(numericId)) {
      maxScore = 1;
    }
  }
  return maxScore;
}

const DEFAULT_CENTER: [number, number] = [0, 12];

function RangeMap({ ecosystem }: { ecosystem: Ecosystem }) {
  const scene = sceneFor(ecosystem.id);
  const [hovered, setHovered] = useState<{ name: string; x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState(DEFAULT_CENTER);

  const controls = [
    { label: "Zoom in", Icon: Plus, run: () => setZoom((z) => Math.min(z * 1.5, 8)) },
    { label: "Zoom out", Icon: Minus, run: () => setZoom((z) => Math.max(z / 1.5, 1)) },
    { label: "Reset the map", Icon: RotateCcw, run: () => { setZoom(1); setCenter(DEFAULT_CENTER); } },
  ];

  return (
    <div className="relative" style={{ "--range": scene.accent } as CSSProperties}>
      <ComposableMap projection="geoNaturalEarth1" width={800} height={400} projectionConfig={{ scale: 138 }} className="h-auto w-full">
        <ZoomableGroup
          zoom={zoom}
          center={center}
          onMoveEnd={({ zoom: z, coordinates }: { zoom: number; coordinates: [number, number] }) => {
            setZoom(z);
            setCenter(coordinates);
          }}
        >
          <Sphere
            id="range-sea"
            stroke="none"
            strokeWidth={0}
            fill={ecosystem.continents.includes("Oceans") ? `color-mix(in srgb, ${scene.accent} 26%, transparent)` : "transparent"}
          />
          <Geographies geography={GEO_URL}>
            {({ geographies }: { geographies: any[] }) =>
              geographies.map((geo: any) => {
                const present = getContinentRelevance(Number(geo.id), ecosystem.continents) > 0;
                const track = (event: React.MouseEvent) =>
                  setHovered({ name: geo.properties.name, x: event.clientX, y: event.clientY });
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    tabIndex={-1}
                    className={present ? "range-land range-land-present" : "range-land"}
                    onMouseEnter={track}
                    onMouseMove={track}
                    onMouseLeave={() => setHovered(null)}
                  />
                );
              })
            }
          </Geographies>
        </ZoomableGroup>
      </ComposableMap>
      <div className="absolute bottom-2 right-0 flex gap-1">
        {controls.map(({ label, Icon, run }) => (
          <button key={label} type="button" onClick={run} aria-label={label} title={label} className="quiet-button">
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
      {hovered && (
        <span
          className="pointer-events-none fixed z-50 rounded-sm bg-[var(--ink-primary)] px-2 py-1 text-xs text-[var(--ink-inverse)]"
          style={{ left: hovered.x + 12, top: hovered.y - 6 }}
        >
          {hovered.name}
        </span>
      )}
    </div>
  );
}

/** Hand-picked residents first, then indexed species whose own description names the habitat. */
function useHabitatResidents(ecosystem: Ecosystem | undefined) {
  const [species, setSpecies] = useState<Animal[]>([]);

  useEffect(() => {
    if (!ecosystem) return;
    let active = true;
    const picked = getFeaturedEcosystemSpecies(ecosystem);
    setSpecies(picked);

    void Promise.all(ecosystem.habitatFilters.map((habitat) => searchSpeciesLocal("", 200, 0, { habitat }))).then((responses) => {
      if (!active) return;
      const known = new Set(picked.map((animal) => animal.commonName.toLowerCase()));
      const hits = new Map(responses.flatMap((response) => response.hits).map((hit) => [hit.id, hit]));
      const indexed = [...hits.values()]
        .filter((hit) => hit.source !== "mock" && hit.image_url && describesHabitat(ecosystem.id, hit.summary))
        .sort((a, b) => (b.popularity_score ?? 0) - (a.popularity_score ?? 0))
        .map(previewAnimalFromHit)
        .filter((animal) => !known.has(animal.commonName.toLowerCase()));
      setSpecies([...picked, ...indexed].slice(0, RESIDENT_LIMIT));
    });

    return () => {
      active = false;
    };
  }, [ecosystem]);

  return species;
}

export default function EcosystemDetail() {
  const { id = "" } = useParams();
  const ecosystem = getEcosystemById(id);
  const summaries = useWikipediaSummaries(ecosystem ? [ecosystem.articleTitle] : []);
  const summary = ecosystem ? summaries[ecosystem.articleTitle] : undefined;
  const species = useHabitatResidents(ecosystem);

  const neighbours = useMemo(() => {
    if (!ecosystem) return [];
    return ecosystems
      .filter((other) => other.id !== ecosystem.id)
      .map((other) => ({
        other,
        kinship:
          other.habitatFilters.filter((filter) => ecosystem.habitatFilters.includes(filter)).length * 2 +
          other.continents.filter((continent) => ecosystem.continents.includes(continent)).length,
      }))
      .filter(({ kinship }) => kinship > 0)
      .sort((a, b) => b.kinship - a.kinship)
      .slice(0, 5)
      .map(({ other }) => other);
  }, [ecosystem]);

  if (!ecosystem) {
    return (
      <div className="page-frame place-items-center py-24 text-center">
        <h1 className="page-title">That habitat is not in the atlas</h1>
        <Link to="/ecosystems" className="primary-button mt-4">
          See all habitats
        </Link>
      </div>
    );
  }

  const scene = sceneFor(ecosystem.id);
  const browseUrl = `/species?habitat=${encodeURIComponent(ecosystem.habitatFilters[0] ?? "")}`;

  return (
    <article key={ecosystem.id}>
      <HabitatStage ecosystemId={ecosystem.id} title={ecosystem.title} className="h-[clamp(27rem,64vh,39rem)]">
        <div className="reveal-in flex h-full max-w-[30rem] flex-col justify-center px-6 pb-20 pt-4 sm:px-10 lg:pl-14 lg:pr-0">
          <Link
            to={`/ecosystems?view=${ecosystem.id}`}
            className="mb-5 inline-flex w-fit items-center gap-1.5 text-[0.84rem] font-medium text-[var(--ink-secondary)] hover:text-[var(--accent-primary)]"
          >
            <ArrowLeft className="h-4 w-4" /> All habitats
          </Link>
          <h1 className="font-display text-[clamp(2.8rem,5.4vw,5.2rem)] font-medium leading-[0.96] tracking-[-0.028em] text-balance">
            {ecosystem.title}
          </h1>
          <p className="scientific-name mt-4 max-w-[24rem] text-[1.12rem] leading-snug text-[var(--ink-secondary)]">{ecosystem.subtitle}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link to={browseUrl} className="primary-button">
              Browse its species <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </HabitatStage>

      <section className="text-[#F2F0E6]" style={{ backgroundColor: scene.ground }}>
        <div className="mx-auto grid max-w-[1800px] gap-x-20 gap-y-10 px-6 pb-14 pt-10 sm:px-10 lg:grid-cols-[1.35fr_1fr] lg:px-14">
          <div>
            <p className="max-w-[40rem] font-display text-[clamp(1.35rem,1.9vw,1.75rem)] leading-[1.42] text-pretty">{ecosystem.description}</p>
            {summary?.extract && (
              <p className="mt-6 line-clamp-5 max-w-[40rem] text-[0.94rem] leading-[1.75] text-[#F2F0E6]/75">{summary.extract}</p>
            )}
            {summary?.pageUrl && (
              <a href={summary.pageUrl} target="_blank" rel="noopener noreferrer" className="ground-link mt-3 inline-flex items-center gap-1 text-[0.86rem]">
                Read on Wikipedia <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <div>
            <ul className="grid gap-5">
              {ecosystem.fieldNotes.map((note) => (
                <li key={note} className="scientific-name border-l-2 pl-5 text-[1.12rem] leading-snug" style={{ borderColor: scene.accent }}>
                  {note}
                </li>
              ))}
            </ul>
            <dl className="mt-8 grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-2.5 text-[0.88rem] leading-snug">
              <dt className="text-[#F2F0E6]/60">Climate</dt>
              <dd>{ecosystem.climate}</dd>
              <dt className="text-[#F2F0E6]/60">Found in</dt>
              <dd>{ecosystem.region}</dd>
              <dt className="text-[#F2F0E6]/60">Shaped by</dt>
              <dd>{ecosystem.highlights.join(", ")}</dd>
              <dt className="text-[#F2F0E6]/60">Terrain</dt>
              <dd className="flex flex-wrap gap-x-3 gap-y-1">
                {ecosystem.habitatFilters.map((filter) => (
                  <Link key={filter} to={`/species?habitat=${encodeURIComponent(filter)}`} className="ground-link">
                    {filter}
                  </Link>
                ))}
              </dd>
            </dl>
          </div>
        </div>
      </section>
      <SoilEdge color={scene.ground} seed={scene.floraSeed} toward="above" />

      {species.length > 0 && (
        <section className="mx-auto max-w-[1800px] px-6 pt-10 sm:px-10 lg:px-14">
          <div className="mb-9 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
            <h2 className="section-heading">Who lives here</h2>
            <Link to={browseUrl} className="text-link">
              Search the catalogue for more <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="specimen-grid">
            {species.map((animal) => (
              <AnimalCard key={animal.id} animal={animal} compact />
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto grid max-w-[1800px] items-center gap-x-14 gap-y-6 px-6 pt-20 sm:px-10 lg:grid-cols-[19rem_1fr] lg:px-14">
        <div>
          <h2 className="section-heading">Where it grows</h2>
          <ul className="mt-5 grid gap-1">
            {ecosystem.continents.map((continent) => (
              <li key={continent}>
                <Link
                  to={`/explorer?continent=${encodeURIComponent(continent)}`}
                  className="group inline-flex items-center gap-2 py-1 text-[1rem] font-medium hover:text-[var(--accent-primary)]"
                >
                  <span aria-hidden="true" className="h-3 w-3 [border-radius:0_70%_0_70%]" style={{ backgroundColor: scene.accent }} />
                  {continent}
                  <ArrowRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[0.82rem] leading-relaxed text-[var(--ink-muted)]">
            Whole continents are shaded where this habitat occurs. It does not cover every country shown.
          </p>
        </div>
        <RangeMap ecosystem={ecosystem} />
      </section>

      {neighbours.length > 0 && (
        <section className="mx-auto max-w-[1800px] px-6 pb-20 pt-16 sm:px-10 lg:px-14">
          <h2 className="section-heading mb-8">Neighbouring habitats</h2>
          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {neighbours.map((neighbour) => (
              <HabitatPorthole key={neighbour.id} ecosystem={neighbour} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
