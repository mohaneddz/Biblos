import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, GitBranch } from "lucide-react";
import {
  CABINET_TAXONOMY_BRANCHES,
  LIVING_CABINET_SPECIMENS,
  type LivingCabinetSpecimen,
} from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";
import {
  areExtractedCutoutsEnabled,
  loadCachedCutoutsManifest,
  type CachedSpecimenCutout,
} from "../../services/specimenCutoutService";
import { getCachedSpecies } from "../../services/cache";
import { animalMap } from "../../data/animals";

const PAGE_SIZE = 6;

type CabinetEntry = LivingCabinetSpecimen & {
  customImgUrl?: string;
};

/**
 * The Living Cabinet:
 * - Large, prominent borderless transparent specimens displayed directly on ivory/dark paper
 * - Natural aspect ratios, tight visual cadence, editorial serif binomial typography
 * - Dynamic data-driven integration with cached user-extracted cutouts when available
 * - Organic curved SVG branching phylogenetic navigation rail with animated hover paths
 */
export function LivingCabinetStrip() {
  const [page, setPage] = useState(0);
  const [hoveredSpec, setHoveredSpec] = useState<CabinetEntry | null>(null);
  const [hoveredBranchIdx, setHoveredBranchIdx] = useState<number | null>(null);
  const [cutoutManifest, setCutoutManifest] = useState<Record<string, CachedSpecimenCutout>>({});

  useEffect(() => {
    if (!areExtractedCutoutsEnabled()) return;
    let active = true;
    void loadCachedCutoutsManifest().then((manifest) => {
      if (active) setCutoutManifest(manifest);
    });
    return () => {
      active = false;
    };
  }, []);

  // Dynamically append any locally extracted transparent specimen cutouts from cache
  const allSpecimens = useMemo<CabinetEntry[]>(() => {
    const base: CabinetEntry[] = [...LIVING_CABINET_SPECIMENS];
    const entries = Object.values(cutoutManifest);
    for (const cutout of entries.slice(0, 6)) {
      const animal = getCachedSpecies(cutout.species_id) ?? animalMap.get(cutout.species_id);
      if (cutout.filepath && animal) {
        base.push({
          id: `cutout-${animal.id}`,
          assetId: "",
          customImgUrl: cutout.filepath.startsWith("/") ? cutout.filepath : `/${cutout.filepath}`,
          title: animal.scientificName || animal.commonName,
          isBinomial: true,
          taxonLabel: animal.classification.className || animal.classification.kingdom || "Specimen",
          contextNote: animal.shortDescription || `${animal.habitat.slice(0, 2).join(" · ")}`,
          isExtinct: animal.isExtinct,
          route: `/species/${animal.id}`,
        });
      }
    }
    return base;
  }, [cutoutManifest]);

  const totalPages = Math.max(1, Math.ceil(allSpecimens.length / PAGE_SIZE));
  const safePage = page % totalPages;
  const visible = allSpecimens.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  // Branch anchor centers in 0..1000 SVG coordinate space for 6 equal columns
  const branchCenters = [83.3, 250, 416.7, 583.3, 750, 916.7];

  return (
    <section className="relative mx-auto max-w-[1440px] px-6 pt-3 pb-7 sm:px-10 lg:px-14">
      {/* Editorial Section Header + Contextual Hover Line */}
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-[var(--ink-primary)]">
              The Living Cabinet
            </span>
            <span className="h-px w-14 bg-[var(--border-strong)]" />
          </div>
          <p className="mt-1 scientific-name text-[1.04rem] text-[var(--ink-secondary)]">
            A browsable collection of Earth&apos;s life, across time and form.
          </p>
        </div>

        {/* Quiet contextual specimen insight shown smoothly on hover */}
        <div className="min-h-[1.3rem] text-xs scientific-name text-[var(--ink-muted)] transition-opacity duration-300">
          {hoveredSpec ? (
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] animate-fade-in">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
              <strong className="font-semibold not-italic text-[var(--ink-primary)]">
                {hoveredSpec.title}
              </strong>
              <span>— {hoveredSpec.contextNote}</span>
            </span>
          ) : (
            <span>
              Cabinet {safePage + 1} of {totalPages} · Hover or select any specimen
            </span>
          )}
        </div>
      </div>

      {/* Borderless 6-Up Prominent Specimen Showcase with Understated < > Arrows */}
      <div className="relative flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}
          aria-label="Previous cabinet specimens"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6 lg:gap-5 items-end py-1">
          {visible.map((spec) => (
            <Link
              key={spec.id}
              to={spec.route}
              onMouseEnter={() => setHoveredSpec(spec)}
              onMouseLeave={() => setHoveredSpec((cur) => (cur?.id === spec.id ? null : cur))}
              onFocus={() => setHoveredSpec(spec)}
              onBlur={() => setHoveredSpec((cur) => (cur?.id === spec.id ? null : cur))}
              className="group flex flex-col items-center text-center focus-visible:outline-none animate-fade-in"
            >
              <div className="flex h-40 sm:h-44 lg:h-48 w-full items-center justify-center px-0.5">
                <img
                  src={spec.customImgUrl ?? assetUrl(spec.assetId)}
                  alt={`${spec.title} (${spec.taxonLabel} specimen)`}
                  loading="lazy"
                  className="max-h-full max-w-full w-auto object-contain drop-shadow-[0_14px_18px_rgba(24,33,31,0.16)] transition-transform duration-300 ease-out group-hover:-translate-y-2 group-hover:scale-[1.06] group-hover:drop-shadow-[0_20px_24px_rgba(24,33,31,0.24)]"
                />
              </div>

              <span
                className={[
                  "mt-2.5 text-[0.95rem] leading-snug tracking-[-0.01em] text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition",
                  spec.isBinomial ? "scientific-name font-semibold" : "font-serif-upright font-semibold",
                ].join(" ")}
              >
                {spec.title}
              </span>
              <span className="mt-0.5 inline-flex items-center gap-1 scientific-name text-[0.76rem] text-[var(--ink-muted)]">
                <GitBranch className="h-3 w-3 text-[var(--accent-eucalyptus-deep)]" />
                {spec.taxonLabel}
                {spec.isExtinct ? " †" : ""}
              </span>
            </Link>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setPage((p) => (p + 1) % totalPages)}
          aria-label="Next cabinet specimens"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Organic Curved Branching Taxonomy Navigation Rail */}
      <div className="mt-6 flex flex-col gap-2 md:flex-row md:items-start md:gap-4 px-1 sm:px-11">
        <Link
          to="/tree"
          className="inline-flex shrink-0 items-center gap-1.5 scientific-name text-[0.95rem] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)] transition md:pt-1"
        >
          Tree of Life <ArrowRight className="h-3.5 w-3.5" />
        </Link>

        <div className="flex-1 min-w-0">
          {/* Continuous organic cladogram SVG with curved bifurcating branches */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 34"
            preserveAspectRatio="none"
            className="hidden sm:block w-full h-8 overflow-visible"
          >
            {/* Primary phylogenetic trunk gently curving from Tree of Life root */}
            <path
              d="M 0,10 C 48,10 62,10 916.7,10"
              fill="none"
              stroke="var(--ink-secondary)"
              strokeOpacity="0.34"
              strokeWidth="1.25"
              vectorEffect="non-scaling-stroke"
            />
            {/* Organic curved bifurcating twigs descending to each domain/kingdom */}
            {branchCenters.map((cx, idx) => {
              const isActive = hoveredBranchIdx === idx;
              const startX = Math.max(8, cx - 34);
              return (
                <g key={cx}>
                  <path
                    d={`M ${startX},10 C ${startX + 20},10 ${cx},14 ${cx},30`}
                    fill="none"
                    stroke={isActive ? "var(--accent-primary)" : "var(--ink-secondary)"}
                    strokeOpacity={isActive ? "0.95" : "0.42"}
                    strokeWidth={isActive ? "1.8" : "1.2"}
                    vectorEffect="non-scaling-stroke"
                    className="transition-all duration-200"
                  />
                  {/* Active highlighted trunk path back to Tree of Life origin */}
                  {isActive && (
                    <path
                      d={`M 0,10 L ${startX},10`}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth="1.8"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={30}
                    r={isActive ? 4 : 2.6}
                    fill={isActive ? "var(--accent-primary)" : "var(--bg-canvas)"}
                    stroke={isActive ? "var(--accent-primary)" : "var(--ink-secondary)"}
                    strokeOpacity={isActive ? "1" : "0.55"}
                    strokeWidth="1.4"
                    className="transition-all duration-200"
                  />
                </g>
              );
            })}
          </svg>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-y-2 pt-1">
            {CABINET_TAXONOMY_BRANCHES.map((branch, idx) => (
              <Link
                key={branch.id}
                to={branch.to}
                onMouseEnter={() => setHoveredBranchIdx(idx)}
                onMouseLeave={() => setHoveredBranchIdx((cur) => (cur === idx ? null : cur))}
                onFocus={() => setHoveredBranchIdx(idx)}
                onBlur={() => setHoveredBranchIdx((cur) => (cur === idx ? null : cur))}
                className="group flex flex-col items-center text-center focus-visible:outline-none"
              >
                <span className="font-serif-upright text-[0.96rem] font-medium text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                  {branch.label}
                </span>
                <span className="text-[0.62rem] uppercase tracking-[0.14em] text-[var(--ink-muted)] opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  {branch.rank}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
