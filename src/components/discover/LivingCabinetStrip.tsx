import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { animalMap } from "../../data/animals";
import { CABINET_TAXONOMY_BRANCHES, LIVING_CABINET_SPECIMENS, type LivingCabinetSpecimen } from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";
import { getCachedSpecies } from "../../services/cache";
import { areExtractedCutoutsEnabled, loadCachedCutoutsManifest, type CachedSpecimenCutout } from "../../services/specimenCutoutService";
import { FloraBand } from "../living/FloraBand";
import { SoilEdge } from "../living/SoilEdge";

const PAGE_SIZE = 6;
const GROUND = "#1C2A22";
const HAZE = "#83A081";

type CabinetEntry = LivingCabinetSpecimen & { customImgUrl?: string };

/** Specimens standing on a ground line, with the domains of life branching through the soil beneath them. */
export function LivingCabinetStrip() {
  const [page, setPage] = useState(0);
  const [studied, setStudied] = useState<CabinetEntry | null>(null);
  const [activeRoot, setActiveRoot] = useState<number | null>(null);
  const [cutouts, setCutouts] = useState<Record<string, CachedSpecimenCutout>>({});

  useEffect(() => {
    if (!areExtractedCutoutsEnabled()) return;
    let active = true;
    void loadCachedCutoutsManifest().then((manifest) => active && setCutouts(manifest));
    return () => {
      active = false;
    };
  }, []);

  const specimens = useMemo<CabinetEntry[]>(() => {
    const own = Object.values(cutouts)
      .slice(0, 6)
      .flatMap((cutout) => {
        const animal = getCachedSpecies(cutout.species_id) ?? animalMap.get(cutout.species_id);
        if (!cutout.filepath || !animal) return [];
        return [
          {
            id: `cutout-${animal.id}`,
            assetId: "",
            customImgUrl: cutout.filepath.startsWith("/") ? cutout.filepath : `/${cutout.filepath}`,
            title: animal.commonName,
            taxonLabel: animal.classification.className,
            contextNote: animal.shortDescription,
            isExtinct: animal.isExtinct,
            route: `/species/${animal.id}`,
          },
        ];
      });
    return [...LIVING_CABINET_SPECIMENS, ...own];
  }, [cutouts]);

  const pages = Math.ceil(specimens.length / PAGE_SIZE);
  const visible = specimens.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const turn = (by: number) => {
    setStudied(null);
    setPage((current) => (current + by + pages) % pages);
  };
  const study = (entry: CabinetEntry) => ({
    onMouseEnter: () => setStudied(entry),
    onMouseLeave: () => setStudied(null),
    onFocus: () => setStudied(entry),
    onBlur: () => setStudied(null),
  });

  return (
    <section className="relative pt-6">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3 px-6 sm:px-10 lg:px-14">
        <h2 className="section-heading">The living cabinet</h2>
        <div className="flex items-center gap-4">
          <p aria-live="polite" className="scientific-name text-[1rem] text-[var(--ink-secondary)]">
            {studied ? studied.contextNote.replace(" · ", ", ") : "Pick up a specimen to see where it fits."}
          </p>
          <div className="flex">
            <button type="button" onClick={() => turn(-1)} aria-label="Previous specimens" className="quiet-button">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => turn(1)} aria-label="Next specimens" className="quiet-button">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative mt-5">
        <FloraBand kind="grass" seed={52} ground={GROUND} haze={HAZE} className="h-28" stature={0.34} soil={12} />
        <div key={page} className="relative z-10 grid grid-cols-3 items-end gap-x-4 px-6 sm:px-10 lg:grid-cols-6 lg:gap-x-8 lg:px-14">
          {visible.map((entry, i) => (
            <Link key={entry.id} to={entry.route} {...study(entry)} aria-label={`${entry.title}, ${entry.taxonLabel}`} className="cabinet-specimen flex h-52 items-end justify-center" style={{ animationDelay: `${i * 70}ms` }}>
              <img src={entry.customImgUrl ?? assetUrl(entry.assetId)} alt="" className="max-h-full max-w-full object-contain" />
            </Link>
          ))}
        </div>
      </div>

      <div className="relative text-[#F2F0E6]" style={{ backgroundColor: GROUND }}>
        <div className="grid grid-cols-3 gap-x-4 px-6 pt-3 sm:px-10 lg:grid-cols-6 lg:gap-x-8 lg:px-14">
          {visible.map((entry) => (
            <Link key={entry.id} to={entry.route} tabIndex={-1} {...study(entry)} className="group pb-1 text-center">
              <span className={`block text-[1.02rem] leading-snug group-hover:text-white ${entry.isBinomial ? "scientific-name" : "font-display"} ${studied?.id === entry.id ? "text-white" : "text-[#F2F0E6]/90"}`}>
                {entry.title}
              </span>
              <span className="block text-[0.8rem] text-[#F2F0E6]/60">{entry.taxonLabel}</span>
            </Link>
          ))}
        </div>

        <nav aria-label="Domains and kingdoms of life" className="px-6 pb-3 pt-5 sm:px-10 lg:px-14">
          <svg viewBox="0 0 1200 74" preserveAspectRatio="none" aria-hidden="true" className="hidden h-[4.6rem] w-full overflow-visible sm:block" fill="none" strokeLinecap="round">
            {CABINET_TAXONOMY_BRANCHES.map((branch, i) => {
              const x = 100 + i * 200;
              const active = activeRoot === i;
              return (
                <path
                  key={branch.id}
                  d={`M600,-6 C600,${26 + Math.abs(x - 600) * 0.02} ${x},${20} ${x},72`}
                  stroke={active ? "#F0A58F" : "#8FA68C"}
                  strokeOpacity={active ? 1 : 0.55}
                  strokeWidth={active ? 3 : 1.8}
                  vectorEffect="non-scaling-stroke"
                  className="transition-all duration-200"
                />
              );
            })}
          </svg>
          <ul className="grid grid-cols-3 gap-y-2 sm:grid-cols-6">
            {CABINET_TAXONOMY_BRANCHES.map((branch, i) => (
              <li key={branch.id} className="text-center">
                <Link
                  to={branch.to}
                  onMouseEnter={() => setActiveRoot(i)}
                  onMouseLeave={() => setActiveRoot(null)}
                  onFocus={() => setActiveRoot(i)}
                  onBlur={() => setActiveRoot(null)}
                  className="inline-block px-3 py-1 font-display text-[1.14rem] font-medium hover:text-[#F0A58F]"
                >
                  {branch.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-center">
            <Link to="/tree" className="text-link !text-[#F0A58F]">
              Climb the Tree of Life <ArrowRight className="h-4 w-4" />
            </Link>
          </p>
        </nav>
      </div>
      <SoilEdge color={GROUND} seed={31} toward="above" />
    </section>
  );
}
