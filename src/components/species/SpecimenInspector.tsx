import { Link } from "react-router-dom";
import { ArrowRight, Bookmark, GitCompare } from "lucide-react";
import { toggleBookmark } from "../../services/cache";
import { toastService } from "../../services/toastService";
import type { Animal } from "../../types/animal";
import { binomialOf, displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { LineageFrame } from "../living/LineageFrame";
import { SpeciesImage } from "../SpeciesImage";

const known = (value?: string | null) => (value && value !== "Unknown" ? value : null);

/** A closer look at the selected specimen, without leaving the catalogue. */
export function SpecimenInspector({ animal, bookmarked }: { animal: Animal; bookmarked: boolean }) {
  const { kingdom, phylum, className, order, family } = animal.classification;
  const facts: [string, string | null][] = [
    ["Status", known(animal.conservationStatus)],
    ["Habitat", known(animal.habitat.filter((entry) => entry !== "Unknown").join(", "))],
    ["Diet", known(animal.diet)],
    ["Range", known(animal.continents.filter((entry) => entry !== "Unknown").join(", "))],
    ["Era", known(animal.geologicalEra)],
    ["Depth", known(animal.depthZone)],
  ];

  return (
    <div key={animal.id} className="reveal-in">
      <Link to={`/species/${animal.id}`} state={{ preview: animal }} tabIndex={-1} aria-hidden="true" className="group block">
        <LineageFrame shape={lineageShapeOf(animal)} className="aspect-[5/4] w-full">
          <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
        </LineageFrame>
      </Link>
      <h2 className="mt-5 font-display text-[1.9rem] font-medium leading-[1.05] tracking-[-0.02em] text-balance">{displayNameOf(animal)}</h2>
      <p className="scientific-name mt-1 text-[1rem] text-[var(--ink-muted)]">{binomialOf(animal)}</p>
      <p className="mt-3 text-[0.8rem] leading-relaxed text-[var(--ink-secondary)]">
        {[kingdom, phylum, className, order, family].filter(known).join(" › ")}
      </p>
      {animal.shortDescription && !/pending/i.test(animal.shortDescription) && (
        <p className="mt-4 line-clamp-5 text-[0.9rem] leading-relaxed">{animal.shortDescription}</p>
      )}
      <dl className="mt-4 grid grid-cols-[4.6rem_1fr] gap-y-1.5 text-[0.86rem] leading-snug">
        {facts.map(([label, value]) =>
          value ? (
            <div key={label} className="contents">
              <dt className="text-[var(--ink-muted)]">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <div className="mt-6 flex items-center gap-1.5">
        <Link to={`/species/${animal.id}`} state={{ preview: animal }} className="primary-button">
          Open profile <ArrowRight className="h-4 w-4" />
        </Link>
        <button
          type="button"
          aria-pressed={bookmarked}
          aria-label="Bookmark this species"
          title={bookmarked ? "Remove bookmark" : "Bookmark"}
          onClick={() => {
            toggleBookmark(animal.id);
            toastService.success(bookmarked ? "Removed from bookmarks" : "Saved to bookmarks");
          }}
          className="quiet-button"
        >
          <Bookmark className={`h-4 w-4 ${bookmarked ? "fill-current text-[var(--accent-primary)]" : ""}`} />
        </button>
        <Link to={`/compare?left=${encodeURIComponent(animal.id)}`} aria-label="Compare this species" title="Compare" className="quiet-button">
          <GitCompare className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
