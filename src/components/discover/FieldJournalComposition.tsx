import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bookmark, Compass, Sparkles } from "lucide-react";
import { SpeciesImage } from "../SpeciesImage";
import { assetUrl } from "../../services/assetPackLoader";
import type { Animal } from "../../types/animal";
import { isLatinText } from "../../services/gbifService";
import { getFolders } from "../../services/cache";

type FieldJournalCompositionProps = {
  recentAnimals: Animal[];
  savedAnimals: Animal[];
};

function displayName(animal: Animal) {
  return isLatinText(animal.commonName)
    ? animal.commonName
    : animal.classification?.species || animal.scientificName;
}

/**
 * Your Field Journal:
 * - Aligned to the shared max-w-[1440px] editorial grid
 * - Open archival ledger separated by crisp vertical hairlines (ZERO boxed cards!)
 * - Evolves organically as the user views, bookmarks, and organizes organisms into folders
 * - Thoughtful empty states with ZERO fabricated species or fake counts
 */
export function FieldJournalComposition({
  recentAnimals,
  savedAnimals,
}: FieldJournalCompositionProps) {
  const folders = useMemo(() => getFolders(), [savedAnimals.length]);

  const distinctClasses = useMemo(() => {
    const classes = new Set<string>();
    for (const a of [...recentAnimals, ...savedAnimals]) {
      const cls = a.classification?.className;
      if (cls && cls !== "Unknown") classes.add(cls);
    }
    return classes.size;
  }, [recentAnimals, savedAnimals]);

  const hasActivity = recentAnimals.length > 0 || savedAnimals.length > 0 || folders.length > 0;

  return (
    <section className="relative mx-auto max-w-[1440px] border-t border-[var(--border-hairline)] px-6 pt-10 pb-14 sm:px-10 lg:px-14">
      <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="font-display text-[clamp(2.1rem,3.4vw,3.1rem)] font-medium leading-none tracking-[-0.02em] text-[var(--ink-primary)]">
              Your field journal
            </h2>
            <span className="h-px w-14 bg-[var(--border-strong)] mt-2" />
          </div>
          <p className="mt-1.5 scientific-name text-[1rem] text-[var(--ink-secondary)]">
            A personal record of the life you explore, discover, and collect.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {hasActivity && (
            <div className="flex items-center gap-3 text-[0.72rem] text-[var(--ink-muted)]">
              <span>
                <strong className="font-semibold text-[var(--ink-primary)]">{recentAnimals.length}</strong> viewed
              </span>
              <span className="opacity-40">·</span>
              <span>
                <strong className="font-semibold text-[var(--ink-primary)]">{savedAnimals.length}</strong> saved
              </span>
              {distinctClasses > 0 && (
                <>
                  <span className="opacity-40">·</span>
                  <span>
                    <strong className="font-semibold text-[var(--ink-primary)]">{distinctClasses}</strong> classes
                  </span>
                </>
              )}
              {folders.length > 0 && (
                <>
                  <span className="opacity-40">·</span>
                  <span>
                    <strong className="font-semibold text-[var(--ink-primary)]">{folders.length}</strong>{" "}
                    {folders.length === 1 ? "folder" : "folders"}
                  </span>
                </>
              )}
            </div>
          )}

          <Link
            to="/collection"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)] hover:underline"
          >
            Open Full Journal <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Cardless 3-Column Naturalist Ledger Separated by Thin Hairline Rules */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.12fr_1.05fr_0.93fr] items-start">
        {/* Column 1: Recent Discoveries */}
        <div>
          <h3 className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[var(--ink-muted)] pb-2.5 border-b border-[var(--border-hairline)]">
            Recent Discoveries
          </h3>
          {recentAnimals.length > 0 ? (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {recentAnimals.slice(0, 4).map((animal) => (
                <li key={animal.id}>
                  <Link
                    to={`/species/${animal.id}`}
                    className="group flex items-center gap-3.5 py-3 transition hover:translate-x-0.5"
                  >
                    <div className="h-11 w-14 shrink-0 overflow-hidden rounded-md bg-[var(--bg-surface-muted)]">
                      <SpeciesImage
                        animal={animal}
                        className="h-full w-full"
                        fitClassName="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif-upright text-[0.94rem] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                        {displayName(animal)}
                      </p>
                      <p className="truncate scientific-name text-xs text-[var(--ink-muted)]">
                        {animal.scientificName}
                        {animal.classification.family && animal.classification.family !== "Unknown"
                          ? ` · ${animal.classification.family}`
                          : ""}
                      </p>
                    </div>
                    <span className="shrink-0 scientific-name text-[0.72rem] text-[var(--ink-muted)]">
                      {animal.classification.className && animal.classification.className !== "Unknown"
                        ? animal.classification.className
                        : "Recorded"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-5 space-y-3">
              <p className="scientific-name text-[0.94rem] leading-6 text-[var(--ink-secondary)]">
                Your field notebook is open and waiting. Every organism you inspect is logged here automatically with its lineage and habitat.
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                <Link
                  to="/species"
                  className="inline-flex items-center gap-1.5 text-[var(--accent-primary)] hover:underline"
                >
                  <Compass className="h-3.5 w-3.5" /> Browse Species Catalogue
                </Link>
                <Link
                  to="/tree"
                  className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
                >
                  Traverse Tree of Life
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Column 2: Saved Items & Custom Collections */}
        <div className="lg:border-l lg:border-[var(--border-hairline)] lg:pl-8">
          <h3 className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[var(--ink-muted)] pb-2.5 border-b border-[var(--border-hairline)]">
            Saved Items ({savedAnimals.length})
          </h3>
          {savedAnimals.length > 0 ? (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {savedAnimals.slice(0, 4).map((animal) => (
                <li key={animal.id}>
                  <Link
                    to={`/species/${animal.id}`}
                    className="group flex items-center gap-3.5 py-3 transition hover:translate-x-0.5"
                  >
                    <div className="h-10 w-12 shrink-0 overflow-hidden rounded-md bg-[var(--bg-surface-muted)]">
                      <SpeciesImage
                        animal={animal}
                        className="h-full w-full"
                        fitClassName="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif-upright text-[0.94rem] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                        {displayName(animal)}
                      </p>
                      <p className="truncate scientific-name text-xs text-[var(--ink-muted)]">
                        {animal.scientificName}
                      </p>
                    </div>
                    <Bookmark className="h-4 w-4 shrink-0 fill-current text-[var(--accent-eucalyptus-deep)]" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-5 space-y-3">
              <p className="scientific-name text-[0.94rem] leading-6 text-[var(--ink-secondary)]">
                Bookmark organisms on any species profile to assemble a personal museum cabinet, add field notes, and compare anatomy side by side.
              </p>
              <Link
                to="/ai"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                <Sparkles className="h-3.5 w-3.5" /> Ask the AI Naturalist for a starting study
              </Link>
            </div>
          )}

          {/* Custom Collection Folders preview when the user has created any */}
          {folders.length > 0 && (
            <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
              <p className="text-[0.64rem] font-bold uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-2">
                Field Folders
              </p>
              <div className="flex flex-wrap gap-2">
                {folders.slice(0, 4).map((folder) => (
                  <Link
                    key={folder.id}
                    to="/collection"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-2.5 py-0.5 text-xs text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] transition"
                  >
                    <span>{folder.name}</span>
                    <span className="text-[0.66rem] text-[var(--ink-muted)]">
                      {folder.animalIds.length}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Column 3: Natural-History Archival Engravings Occupying Negative Space */}
        <div className="hidden lg:flex relative min-h-[15rem] items-end justify-between gap-3 pl-4 pt-1">
          <div className="flex flex-col items-center gap-3">
            <figure className="flex flex-col items-center">
              <img
                src={assetUrl("engraving/bird")}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="asset-engraving-ornament !opacity-72 h-24 w-auto object-contain"
              />
              <figcaption className="mt-1 scientific-name text-[0.64rem] text-[var(--ink-muted)]/75">
                Aves · lateral plate
              </figcaption>
            </figure>
            <figure className="flex flex-col items-center">
              <img
                src={assetUrl("engraving/flower_section")}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="asset-engraving-ornament !opacity-68 h-26 w-auto object-contain"
              />
              <figcaption className="mt-1 scientific-name text-[0.64rem] text-[var(--ink-muted)]/75">
                Floral morphology
              </figcaption>
            </figure>
          </div>
          <figure className="flex flex-col items-center self-end">
            <img
              src={assetUrl("engraving/fern")}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="asset-engraving-ornament !opacity-78 h-52 w-auto object-contain"
            />
            <figcaption className="mt-1 scientific-name text-[0.64rem] text-[var(--ink-muted)]/75">
              Pteridophyta frond
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
