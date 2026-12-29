import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { TRAIT_SECTIONS, TRAITS, traitScope, type TraitCategory } from "../../data/traits";
import { assetUrl } from "../../services/assetPackLoader";
import { getHiddenSpecies } from "../../services/cache";
import { previewAnimalFromHit, searchSpeciesLocal } from "../../services/speciesStore";
import type { Animal } from "../../types/animal";
import { SpeciesImage } from "../SpeciesImage";

type TraitRecord = { total: number; faces: Animal[] };

/** Kept for the session so returning to the tab does not recount the index. */
const records = new Map<string, TraitRecord>();

function useTraitRecord(category: TraitCategory, key: string) {
  const [record, setRecord] = useState(() => records.get(key));

  useEffect(() => {
    if (records.has(key)) return;
    let cancelled = false;
    void searchSpeciesLocal("", 12, 0, traitScope(category, TRAITS[key].title))
      .then((response) => {
        const hidden = new Set(getHiddenSpecies());
        const faces = response.hits.filter((hit) => hit.image_url && !hidden.has(hit.id)).slice(0, 3);
        const next = { total: response.total_count ?? response.hits.length, faces: faces.map(previewAnimalFromHit) };
        records.set(key, next);
        if (!cancelled) setRecord(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [category, key]);

  return record;
}

/** Each trait is a pebble of its own sky, with the best known species that share it. */
function TraitPebble({ category, traitKey, beside }: { category: TraitCategory; traitKey: string; beside: boolean }) {
  const trait = TRAITS[traitKey];
  const record = useTraitRecord(category, traitKey);

  return (
    <li className={beside ? "flex items-start gap-5" : "flex flex-col items-center text-center"}>
      <Link
        to={`/explore/${category}/${encodeURIComponent(traitKey)}`}
        aria-hidden="true"
        tabIndex={-1}
        className={`trait-pebble group block ${beside ? "w-[9.5rem] shrink-0" : "w-full max-w-[14rem]"}`}
        style={{ "--sky": trait.sky, "--soil": trait.ground } as CSSProperties}
      >
        <span className="trait-stone flex aspect-square items-center justify-center">
          <img src={assetUrl(trait.art)} alt="" loading="lazy" className="trait-engraving h-[58%] w-[62%] object-contain" />
        </span>
      </Link>
      <div className={`flex min-w-0 flex-1 flex-col ${beside ? "pt-2" : "mt-3 items-center"}`}>
        <Link to={`/explore/${category}/${encodeURIComponent(traitKey)}`} className="font-display text-[1.2rem] font-medium leading-tight hover:text-[var(--accent-primary)]">
          {trait.title}
        </Link>
        <p className="mt-0.5 min-h-[1.3rem] text-[0.85rem] tabular-nums text-[var(--ink-secondary)]">{record && `${record.total.toLocaleString()} species`}</p>
        <p className="mt-2 max-w-[17rem] flex-1 text-[0.88rem] leading-[1.5] text-[var(--ink-muted)]">{trait.tagline}</p>
        <ul className="mt-3 flex min-h-[2.75rem] -space-x-2">
          {record?.faces.map((animal) => (
            <li key={animal.id} className="relative transition-transform hover:z-10 hover:-translate-y-1">
              <Link to={`/species/${animal.id}`} title={animal.commonName} aria-label={animal.commonName} className="block rounded-full ring-2 ring-[var(--bg-canvas)]">
                <SpeciesImage animal={animal} className="h-11 w-11 rounded-full" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

const GRID: Record<TraitCategory, string> = {
  diet: "grid-cols-2 sm:grid-cols-4 2xl:grid-cols-8",
  activity: "grid-cols-1 md:grid-cols-2 xl:grid-cols-4",
  status: "grid-cols-2 sm:grid-cols-3 xl:grid-cols-6",
};

export function TraitExplorer() {
  return (
    <div className="grid gap-14 px-6 pb-20 pt-10 sm:px-10 lg:px-14">
      {TRAIT_SECTIONS.map(({ category, title, keys }) => (
        <section key={category}>
          <h2 className="section-heading mb-6">{title}</h2>
          <ul className={`grid gap-x-6 gap-y-10 ${GRID[category]}`}>
            {keys.map((key) => (
              <TraitPebble key={key} category={category} traitKey={key} beside={category === "activity"} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
