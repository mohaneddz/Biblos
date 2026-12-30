import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin, Search, X } from "lucide-react";
import { continents } from "../../data/discovery";
import { previewAnimalFromHit, searchSpeciesLocal } from "../../services/speciesStore";
import type { Animal, Continent } from "../../types/animal";
import { binomialOf, displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { InteractiveEarthGlobe } from "../InteractiveEarthGlobe";
import { filterOptions } from "../optionIcons";
import { Select } from "../Select";
import { LineageFrame } from "../living/LineageFrame";
import { SpeciesImage } from "../SpeciesImage";

const HABITATS = ["Rainforest", "Forest", "Savannah", "Desert", "Ocean", "Mountain", "Wetland", "Tundra"];
const REGIONS = continents.filter((continent) => continent !== "Unknown");

type GeographyExplorerProps = {
  continent: Continent;
  country: string | null;
  onContinent: (continent: Continent) => void;
  onCountry: (country: string | null, continent: Continent) => void;
};

export function GeographyExplorer({ continent, country, onContinent, onCountry }: GeographyExplorerProps) {
  const [query, setQuery] = useState("");
  const [habitat, setHabitat] = useState("");
  const [species, setSpecies] = useState<Animal[]>([]);
  const [countryMatchIds, setCountryMatchIds] = useState<Set<string>>(() => new Set());
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Animal | null>(null);

  useEffect(() => {
    let active = true;
    void searchSpeciesLocal(query.trim(), 60, 0, {
      continent,
      country: country || undefined,
      habitat: habitat || undefined,
    }).then((response) => {
      if (!active) return;
      const list = response.hits.map(previewAnimalFromHit);
      const priorityIds = new Set(
        response.hits.filter((hit) => hit.match_reason === "country").map((hit) => hit.id),
      );
      setSpecies(list);
      setCountryMatchIds(priorityIds);
      setTotal(response.total_count ?? list.length);
      setSelected(list[0] ?? null);
    });
    return () => {
      active = false;
    };
  }, [continent, country, query, habitat]);

  const placeLabel = country ? `${country}, ${continent}` : continent;
  const catalogueHref = country
    ? `/species?realm=All&continent=${encodeURIComponent(continent)}&country=${encodeURIComponent(country)}`
    : `/species?realm=All&continent=${encodeURIComponent(continent)}`;

  return (
    <div className="grid min-h-0 flex-1 gap-x-4 lg:grid-cols-[21rem_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col pb-4 pl-6 pt-4 sm:pl-10 lg:pl-14">
        <label className="flex items-center gap-2.5 border-b border-[#F2F0E6]/35 pb-1.5 focus-within:border-[#F2F0E6]">
          <Search className="h-4 w-4 shrink-0 opacity-70" />
          <span className="sr-only">Search species in {placeLabel}</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search in ${placeLabel}`} className="w-full bg-transparent text-[0.94rem] text-white placeholder:text-[#F2F0E6]/60" />
        </label>
        {country && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md bg-[#CB5A42]/20 px-2.5 py-1.5 text-[0.8rem] text-[#F2F0E6]">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F0A58F]" />
              <span className="truncate font-semibold text-white">{country}</span>
              <span className="text-[#F2F0E6]/65">prioritized</span>
            </span>
            <button
              type="button"
              onClick={() => onCountry(null, continent)}
              aria-label={`Clear ${country} filter`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-[#F0A58F] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="mt-3 flex items-center justify-between gap-3 text-[0.86rem]">
          <span className="tabular-nums text-[#F2F0E6]/70">
            {total.toLocaleString()} species
            {country && countryMatchIds.size > 0 && (
              <span className="ml-1.5 text-[#F0A58F]">· {countryMatchIds.size} in {country}</span>
            )}
          </span>
          <Select variant="ground" aria-label="Habitat" value={habitat} options={filterOptions("Any habitat", HABITATS)} onChange={setHabitat} />
        </div>
        <ul className="mt-3 min-h-0 flex-1 overflow-y-auto pr-2 max-lg:max-h-80">
          {species.map((animal) => {
            const isCountryMatch = Boolean(country && countryMatchIds.has(animal.id));
            return (
              <li key={animal.id}>
                <button
                  type="button"
                  aria-pressed={selected?.id === animal.id}
                  onClick={() => setSelected(animal)}
                  className={`group flex w-full cursor-pointer items-center gap-3.5 py-1.5 text-left ${selected?.id === animal.id ? "is-selected" : ""}`}
                >
                  <LineageFrame shape={lineageShapeOf(animal)} className="h-12 w-[3.75rem] shrink-0">
                    <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                  </LineageFrame>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className={`block truncate font-display text-[1.02rem] group-hover:text-[#F0A58F] ${selected?.id === animal.id ? "text-[#F0A58F]" : ""}`}>{displayNameOf(animal)}</span>
                      {isCountryMatch && (
                        <span className="shrink-0 rounded-full bg-[#CB5A42]/30 px-1.5 py-0.5 text-[0.66rem] font-semibold leading-none text-[#F7C3B4]">
                          {country}
                        </span>
                      )}
                    </span>
                    <span className="scientific-name block truncate text-[0.82rem] text-[#F2F0E6]/60">{binomialOf(animal)}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {species.length === 0 && <li className="py-6 text-[0.92rem] text-[#F2F0E6]/70">No records for {placeLabel} match that.</li>}
        </ul>
        <Link to={catalogueHref} className="text-link mt-3 !text-[#F0A58F]">
          Open {country ? `${country} · ${continent}` : continent} in the catalogue <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="relative min-h-[30rem] overflow-clip">
        <InteractiveEarthGlobe
          selectedContinent={continent}
          selectedCountry={country}
          onSelectContinent={onContinent}
          onSelectCountry={onCountry}
        />
        <ul aria-label="Regions" className="absolute left-4 top-5 z-20 grid gap-1">
          {REGIONS.map((region) => (
            <li key={region}>
              <button
                type="button"
                aria-pressed={region === continent}
                onClick={() => onContinent(region)}
                className={`cursor-pointer text-left font-display leading-snug transition-all ${region === continent ? "text-[1.7rem] text-white" : "text-[1.02rem] text-[#F2F0E6]/60 hover:text-white"}`}
              >
                {region}
              </button>
              {region === continent && country && (
                <div className="mt-0.5 flex items-center gap-1.5 text-[0.8rem] font-medium text-[#F0A58F]">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span>{country}</span>
                  <button
                    type="button"
                    onClick={() => onCountry(null, continent)}
                    aria-label={`View all of ${continent}`}
                    className="cursor-pointer opacity-75 hover:text-white hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {selected && (
          <Link key={selected.id} to={`/species/${selected.id}`} state={{ preview: selected }} className="group reveal-in absolute bottom-4 left-4 z-20 flex max-w-[27rem] items-center gap-5">
            <LineageFrame shape={lineageShapeOf(selected)} className="h-28 w-36 shrink-0">
              <SpeciesImage animal={selected} className="h-full w-full" fitClassName="h-full w-full object-cover" />
            </LineageFrame>
            <span className="[text-shadow:0_1px_10px_#0b1513,0_0_18px_#0b1513]">
              <span className="block font-display text-[1.45rem] font-medium leading-tight group-hover:text-[#F0A58F]">{displayNameOf(selected)}</span>
              <span className="mt-1 line-clamp-2 text-[0.88rem] leading-snug text-[#F2F0E6]/80">{selected.shortDescription}</span>
              <span className="mt-1.5 inline-flex items-center gap-1.5 text-[0.88rem] font-semibold text-[#F0A58F]">
                Open profile <ArrowRight className="h-4 w-4" />
              </span>
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
