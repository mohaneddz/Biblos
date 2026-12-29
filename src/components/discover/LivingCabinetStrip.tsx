import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, GitBranch } from "lucide-react";
import {
  CABINET_TAXONOMY_BRANCHES,
  LIVING_CABINET_SPECIMENS,
} from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

const PAGE_SIZE = 6;

/**
 * The Living Cabinet:
 * - Displays 6 large, borderless transparent specimens evenly across the ivory canvas (zero half-clipped edges!)
 * - Clean < / > paging through all 12 curated specimens
 * - Pixel-aligned SVG branching Tree of Life rail directly beneath
 */
export function LivingCabinetStrip() {
  const [page, setPage] = useState(0);
  const totalPages = Math.ceil(LIVING_CABINET_SPECIMENS.length / PAGE_SIZE);
  const visible = LIVING_CABINET_SPECIMENS.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  return (
    <section className="relative mx-auto max-w-[1520px] px-6 pt-6 pb-10 sm:px-12 lg:px-16">
      {/* Editorial Section Header */}
      <div className="mb-6">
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

      {/* Borderless 6-Up Specimen Showcase with Understated < > Arrows */}
      <div className="relative flex items-center gap-3">
        <button
          type="button"
          onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}
          aria-label="Previous cabinet specimens"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="grid flex-1 grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6 items-end py-2">
          {visible.map((spec) => (
            <Link
              key={spec.id}
              to={spec.route}
              className="group flex flex-col items-center text-center focus-visible:outline-none animate-fade-in"
            >
              <div className="flex h-36 sm:h-40 w-full items-center justify-center px-1">
                <img
                  src={assetUrl(spec.assetId)}
                  alt={`${spec.title} (${spec.taxonLabel} specimen illustration)`}
                  loading="lazy"
                  className="max-h-36 sm:max-h-40 max-w-full object-contain drop-shadow-[0_12px_18px_rgba(24,33,31,0.16)] transition duration-300 ease-out group-hover:-translate-y-2 group-hover:scale-105 group-hover:drop-shadow-[0_18px_24px_rgba(24,33,31,0.24)]"
                />
              </div>

              <span className="mt-3 text-[0.88rem] font-bold leading-snug tracking-[-0.01em] text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                {spec.title}
              </span>
              <span className="mt-0.5 inline-flex items-center gap-1 scientific-name text-xs text-[var(--ink-muted)]">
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

      {/* Pixel-Aligned Branching Taxonomy Navigation Rail */}
      <div className="mt-8 flex flex-col gap-3 md:flex-row md:items-start md:gap-4 px-2 sm:px-12">
        <Link
          to="/tree"
          className="inline-flex shrink-0 items-center gap-1.5 scientific-name text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)] transition md:pt-1"
        >
          Tree of Life <ArrowRight className="h-3.5 w-3.5" />
        </Link>

        <div className="flex-1 min-w-0">
          {/* 6-column aligned phylogenetic bracket — each tick sits dead-center over its label */}
          <div className="relative grid grid-cols-3 sm:grid-cols-6">
            {/* Horizontal connecting stem spanning center of col 1 to center of col 6 */}
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute top-[9px] left-[8.333%] right-[8.333%] h-px bg-[var(--ink-secondary)]/45"
            />
            {CABINET_TAXONOMY_BRANCHES.map((branch) => (
              <Link
                key={branch.id}
                to={branch.to}
                className="group relative flex flex-col items-center pt-5 text-center"
              >
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute top-[9px] h-2.5 w-px bg-[var(--ink-secondary)]/45 group-hover:bg-[var(--accent-primary)] transition"
                />
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute top-[6.5px] h-1.5 w-1.5 rounded-full bg-[var(--ink-secondary)]/60 group-hover:bg-[var(--accent-primary)] group-hover:scale-125 transition"
                />
                <span className="font-serif-upright text-[0.94rem] font-medium text-[var(--ink-secondary)] group-hover:text-[var(--accent-primary)] transition">
                  {branch.label}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
