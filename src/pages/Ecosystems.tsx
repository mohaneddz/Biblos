import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Search, X } from "lucide-react";
import { HabitatStage } from "../components/living/HabitatStage";
import { HabitatTransect } from "../components/living/HabitatTransect";
import { LineageFrame } from "../components/living/LineageFrame";
import { SpeciesImage } from "../components/SpeciesImage";
import { sceneFor } from "../data/biomeScenes";
import { ecosystems, getEcosystemById, getFeaturedEcosystemSpecies } from "../data/ecosystems";
import { lineageShapeOf } from "../utils/lineage";

const ZONES = {
  "On land": new Set(["african-savanna", "tropical-rainforest", "temperate-forest", "taiga", "alpine", "mediterranean-scrub", "desert", "tundra"]),
  "Fresh water": new Set(["freshwater-wetland", "river-floodplain", "estuary"]),
  Coast: new Set(["mangrove", "estuary", "seagrass", "coral-reef", "kelp-forest"]),
  "Open sea": new Set(["open-ocean", "deep-ocean", "polar-sea-ice"]),
  Frozen: new Set(["tundra", "polar-sea-ice", "alpine", "taiga"]),
} as const;

type Zone = keyof typeof ZONES;
const ZONE_NAMES = Object.keys(ZONES) as Zone[];
const DEFAULT_HABITAT = "tropical-rainforest";

export default function Ecosystems() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [zone, setZone] = useState<Zone | null>(null);

  const selected = getEcosystemById(searchParams.get("view") ?? DEFAULT_HABITAT) ?? ecosystems[0];
  const scene = sceneFor(selected.id);
  const residents = useMemo(() => getFeaturedEcosystemSpecies(selected).slice(0, 4), [selected]);

  const select = (id: string) => setSearchParams({ view: id }, { replace: true });

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    return new Set(
      ecosystems
        .filter((eco) => !zone || ZONES[zone].has(eco.id))
        .filter(
          (eco) =>
            !term ||
            [eco.title, eco.subtitle, eco.region, eco.climate, ...eco.habitatFilters].some((text) =>
              text.toLowerCase().includes(term),
            ),
        )
        .map((eco) => eco.id),
    );
  }, [query, zone]);

  useEffect(() => {
    if (matches.size > 0 && !matches.has(selected.id)) {
      select([...matches][0]);
    }
    // Only a change of filter should move the selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches]);

  return (
    <div className="flex h-full min-h-[42rem] flex-col">
      <HabitatStage ecosystemId={selected.id} title={selected.title} className="min-h-0 flex-1">
        <div key={selected.id} className="reveal-in flex h-full max-w-[29rem] flex-col justify-center px-6 pt-6 pb-24 sm:px-10 lg:pl-14 lg:pr-0">
          <h1 className="font-display text-[clamp(2.6rem,min(4.7vw,8vh),4.6rem)] font-medium leading-[0.98] tracking-[-0.025em] text-balance">
            {selected.title}
          </h1>
          <p className="scientific-name mt-3 max-w-[23rem] text-[1.08rem] leading-snug text-[var(--ink-secondary)]">
            {selected.subtitle}
          </p>

          <dl className="mt-4 grid max-w-[22rem] grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1.5 text-[0.84rem] leading-snug">
            <dt className="text-[var(--ink-muted)]">Found in</dt>
            <dd className="font-medium">{selected.region}</dd>
            <dt className="text-[var(--ink-muted)]">Climate</dt>
            <dd className="font-medium">{selected.climate}</dd>
          </dl>

          {residents.length > 0 && (
            <ul className="mt-4 flex gap-4">
              {residents.map((animal) => (
                <li key={animal.id} className="w-[5.2rem]">
                  <Link to={`/species/${animal.id}`} className="group block text-center">
                    <LineageFrame shape={lineageShapeOf(animal)} className="h-[4.4rem] w-[5.2rem]">
                      <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                    </LineageFrame>
                    <span className="mt-2 block text-[0.74rem] font-medium leading-tight text-[var(--ink-secondary)] group-hover:text-[var(--accent-primary)]">
                      {animal.commonName}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <Link to={`/ecosystems/${selected.id}`} className="primary-button mt-5 w-fit !px-6 !text-[0.9rem]">
            {scene.callToAction} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </HabitatStage>

      <section
        aria-label="Choose a habitat"
        className="relative shrink-0 transition-colors duration-1000"
        style={{ backgroundColor: scene.ground }}
      >
        <div className="relative z-20 -mb-9 flex flex-wrap items-center justify-end gap-x-5 gap-y-2 px-6 pt-2 text-[#F2F0E6] sm:px-10 lg:px-14">
          <div role="group" aria-label="Filter habitats" className="flex flex-wrap gap-x-4 gap-y-1 text-[0.82rem]">
            {[null, ...ZONE_NAMES].map((name) => (
              <button
                key={name ?? "all"}
                type="button"
                aria-pressed={zone === name}
                onClick={() => setZone(name)}
                className={`cursor-pointer border-b-2 py-1 transition ${
                  zone === name ? "font-semibold text-white" : "border-transparent text-[#F2F0E6]/65 hover:text-white"
                }`}
                style={zone === name ? { borderColor: scene.accent } : undefined}
              >
                {name ?? `All ${ecosystems.length}`}
              </button>
            ))}
          </div>
          <label className="flex h-9 w-60 items-center gap-2 rounded-full bg-white/10 px-3.5 focus-within:bg-white/18">
            <Search className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span className="sr-only">Find a habitat</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Region, climate, terrain"
              className="w-full bg-transparent text-[0.82rem] text-white placeholder:text-[#F2F0E6]/55"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
        </div>

        <HabitatTransect selectedId={selected.id} matches={matches} onSelect={select} />

        <p role="status" className="absolute bottom-3 left-6 text-[0.75rem] text-[#F2F0E6]/70 sm:left-10 lg:left-14">
          {matches.size === 0
            ? "No habitat matches that. Clear the search to see all of them."
            : "From mountain peak to ocean trench. Schematic, not to scale."}
        </p>
      </section>
    </div>
  );
}
