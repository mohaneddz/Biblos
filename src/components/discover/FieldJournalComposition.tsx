import { useMemo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { assetUrl } from "../../services/assetPackLoader";
import { getFolders } from "../../services/cache";
import type { Animal } from "../../types/animal";
import { binomialOf, displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { FloraBand } from "../living/FloraBand";
import { LineageFrame } from "../living/LineageFrame";
import { SpeciesImage } from "../SpeciesImage";

const GROUND = "#1C2A22";

function JournalColumn({ title, animals, children }: { title: string; animals: Animal[]; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-display text-[1.3rem] font-medium">{title}</h3>
      {animals.length === 0 ? (
        <div className="mt-3 max-w-[24rem] text-[0.96rem] leading-relaxed text-[var(--ink-secondary)]">{children}</div>
      ) : (
        <ul className="mt-4 grid gap-4">
          {animals.slice(0, 4).map((animal) => (
            <li key={animal.id}>
              <Link to={`/species/${animal.id}`} className="group flex items-center gap-4">
                <LineageFrame shape={lineageShapeOf(animal)} className="h-[4.2rem] w-[5.4rem] shrink-0">
                  <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                </LineageFrame>
                <span className="min-w-0">
                  <span className="specimen-name font-display text-[1.12rem] font-medium group-hover:text-[var(--accent-primary)]">{displayNameOf(animal)}</span>
                  <span className="scientific-name block truncate text-[0.88rem] text-[var(--ink-muted)]">{binomialOf(animal)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What the reader has looked at and kept. */
export function FieldJournalComposition({ recentAnimals, savedAnimals }: { recentAnimals: Animal[]; savedAnimals: Animal[] }) {
  const folders = useMemo(() => getFolders(), [savedAnimals.length]);

  return (
    <section className="relative overflow-clip pb-44 pt-10">
      <div className="relative z-10 px-6 sm:px-10 lg:px-14">
        <div className="mb-8 flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2">
          <h2 className="section-heading">Your field journal</h2>
          <Link to="/collection" className="text-link">
            Open your collection <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid items-start gap-x-16 gap-y-12 md:grid-cols-2 lg:grid-cols-[1fr_1fr_18rem]">
          <JournalColumn title="Lately seen" animals={recentAnimals}>
            <p>Every species you open is noted here, so you can find your way back.</p>
            <Link to="/species" className="text-link mt-3">
              Open the catalogue <ArrowRight className="h-4 w-4" />
            </Link>
          </JournalColumn>
          <div>
            <JournalColumn title="Kept" animals={savedAnimals}>
              <p>Bookmark or favorite a species and it stays here.</p>
            </JournalColumn>
            {folders.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1">
                {folders.slice(0, 5).map((folder) => (
                  <li key={folder.id}>
                    <Link to="/collection" className="text-[0.92rem] font-medium underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--accent-primary)]">
                      {folder.name} ({folder.animalIds.length})
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <img src={assetUrl("engraving/bird")} alt="" aria-hidden="true" loading="lazy" className="engraving-ink hidden w-full lg:block" />
        </div>
      </div>
      <FloraBand kind="ferns" seed={64} ground={GROUND} haze="#7E9C80" className="h-40" stature={0.8} />
    </section>
  );
}
