import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { assetUrl } from "../../services/assetPackLoader";
import { getHiddenSpecies } from "../../services/cache";
import { previewAnimalFromHit, searchSpeciesLocal } from "../../services/speciesStore";
import type { Animal } from "../../types/animal";
import type { LocalSearchFilters } from "../../types/speciesStore";
import { AnimalCard } from "../AnimalCard";
import { STATUS_LADDER } from "./FilterRail";

const PAGE_SIZE = 30;

type RefineKey = "conservationStatus" | "habitat" | "diet";

const REFINE: { key: RefineKey; any: string; options: readonly string[] }[] = [
  { key: "conservationStatus", any: "Any status", options: STATUS_LADDER.map((tier) => tier.label) },
  { key: "habitat", any: "Any habitat", options: ["Ocean", "Coral Reef", "Rainforest", "Savannah", "Forest", "Grassland", "Desert", "Freshwater", "Mountain", "Arctic"] },
  { key: "diet", any: "Any diet", options: ["Carnivore", "Herbivore", "Omnivore", "Insectivore", "Filter Feeder", "Detritivore"] },
];

type SpecimenBrowserProps = {
  /** Fixed part of the query. Must be stable between renders. */
  scope: LocalSearchFilters;
  ground: string;
  noun: string;
  onTotal?: (total: number) => void;
};

/** Search strip set in the ground, with the matching specimens growing below it a page at a time. */
export function SpecimenBrowser({ scope, ground, noun, onTotal }: SpecimenBrowserProps) {
  const [query, setQuery] = useState("");
  const [refine, setRefine] = useState<Partial<Record<RefineKey, string>>>({});
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const request = useRef(0);

  const load = async (offset: number) => {
    const ticket = ++request.current;
    setLoading(true);
    const response = await searchSpeciesLocal(query.trim(), PAGE_SIZE, offset, { ...scope, ...refine }).catch(() => null);
    if (ticket !== request.current) return;
    setLoading(false);
    if (!response) return;
    const hidden = new Set(getHiddenSpecies());
    const page = response.hits.filter((hit) => !hidden.has(hit.id)).map(previewAnimalFromHit);
    setAnimals((current) => (offset === 0 ? page : [...current, ...page]));
    const count = response.total_count ?? page.length;
    setTotal(count);
    if (!query.trim() && Object.values(refine).every((value) => !value)) onTotal?.(count);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void load(0), query ? 180 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, query, refine]);

  const narrowed = Boolean(query.trim() || Object.values(refine).some(Boolean));

  return (
    <>
      <div className="sticky top-0 z-30 text-[#F2F0E6]" style={{ backgroundColor: ground }}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 sm:px-10 lg:px-14">
          <label className="flex min-w-[14rem] flex-1 items-center gap-2.5 border-b border-[#F2F0E6]/35 pb-1.5 focus-within:border-[#F2F0E6]">
            <Search className="h-4 w-4 shrink-0 opacity-70" />
            <span className="sr-only">Search {noun}</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${noun}`}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-[0.95rem] text-white placeholder:text-[#F2F0E6]/60"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          {REFINE.filter(({ key }) => !scope[key]).map(({ key, any, options }) => (
            <select
              key={key}
              aria-label={any}
              value={refine[key] ?? ""}
              onChange={(event) => setRefine((current) => ({ ...current, [key]: event.target.value || undefined }))}
              className={`ground-select text-[0.88rem] ${refine[key] ? "" : "!font-medium opacity-80"}`}
            >
              <option value="">{any}</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          ))}
        </div>
      </div>

      <section aria-label={noun} className="px-6 pb-20 pt-8 sm:px-10 lg:px-14">
        <p role="status" className="mb-7 text-[0.9rem] text-[var(--ink-secondary)] tabular-nums">
          {loading && animals.length === 0 ? "Searching" : `${total.toLocaleString()} species${narrowed ? " match" : ", best known first"}`}
        </p>
        {animals.length > 0 ? (
          <div className="specimen-grid">
            {animals.map((animal) => (
              <AnimalCard key={animal.id} animal={animal} compact />
            ))}
          </div>
        ) : (
          !loading && (
            <div className="flex flex-col items-center py-8 text-center">
              <img src={assetUrl("engraving/seed_pod")} alt="" className="engraving-ink h-40" />
              <h2 className="section-heading mt-6">Nothing recorded here</h2>
              <p className="mt-3 max-w-[27rem] text-[0.96rem] leading-relaxed text-[var(--ink-secondary)]">
                {narrowed ? "No species fits all of that. Loosen the search above." : "The local index has no species for this group yet."}
              </p>
            </div>
          )
        )}
        {animals.length > 0 && animals.length < total && (
          <div className="mt-14 text-center">
            <button type="button" disabled={loading} onClick={() => void load(animals.length)} className="ghost-button">
              {loading ? "Loading" : `Show ${Math.min(PAGE_SIZE, total - animals.length)} more`}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
