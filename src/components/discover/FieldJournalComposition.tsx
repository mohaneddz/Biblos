import { Link } from "react-router-dom";
import { ArrowRight, Bookmark } from "lucide-react";
import { SpeciesImage } from "../SpeciesImage";
import { assetUrl } from "../../services/assetPackLoader";
import type { Animal } from "../../types/animal";
import { isLatinText } from "../../services/gbifService";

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
 * - Open archival paper layout separated by thin vertical hairline rules (ZERO boxed cards!)
 * - Column 1: Actual Recently Viewed species (or honest quiet prompt)
 * - Column 2: Actual Saved / Bookmarked species
 * - Column 3: Natural-history archival engravings occupying open negative space
 */
export function FieldJournalComposition({
  recentAnimals,
  savedAnimals,
}: FieldJournalCompositionProps) {
  return (
    <section className="relative mx-auto max-w-[1680px] border-t border-[var(--border-hairline)] px-6 pt-14 pb-16 sm:px-12 lg:px-16">
      <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="font-display text-[clamp(2rem,3.4vw,3.1rem)] font-medium leading-none tracking-[-0.02em] text-[var(--ink-primary)]">
              Your field journal
            </h2>
            <span className="h-px w-14 bg-[var(--border-strong)] mt-2" />
          </div>
          <p className="mt-2 scientific-name text-[1rem] text-[var(--ink-secondary)]">
            A personal record of the life you explore, discover, and collect.
          </p>
        </div>

        <Link
          to="/collection"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)] hover:underline"
        >
          Open Full Journal <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Cardless 3-Column Editorial Grid Separated by Thin Hairline Rules */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.1fr_1.05fr_0.95fr] items-start">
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
                      <p className="truncate text-sm font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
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
                      {animal.classification.className || "Viewed"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-6 text-xs leading-6 text-[var(--ink-muted)]">
              Species you inspect will appear here automatically.{" "}
              <Link to="/species" className="font-semibold text-[var(--accent-primary)] hover:underline">
                Browse the catalogue →
              </Link>
            </div>
          )}
        </div>

        {/* Column 2: Saved Items */}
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
                      <p className="truncate text-sm font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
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
            <div className="py-6 text-xs leading-6 text-[var(--ink-muted)]">
              No saved specimens yet. Bookmark any organism to start your personal natural-history cabinet.
            </div>
          )}
        </div>

        {/* Column 3: Natural-History Engravings Occupying Negative Space */}
        <div className="hidden lg:flex relative min-h-[15rem] items-end justify-between gap-2 pl-4 pt-2">
          <div className="flex flex-col items-center gap-2">
            <img
              src={assetUrl("engraving/bird")}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="asset-engraving-ornament !opacity-70 h-24 w-auto object-contain"
            />
            <img
              src={assetUrl("engraving/flower_section")}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="asset-engraving-ornament !opacity-65 h-28 w-auto object-contain"
            />
          </div>
          <img
            src={assetUrl("engraving/fern")}
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="asset-engraving-ornament !opacity-75 h-52 w-auto object-contain self-end"
          />
        </div>
      </div>
    </section>
  );
}
