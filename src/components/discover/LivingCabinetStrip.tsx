import { useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, GitBranch } from "lucide-react";
import {
  CABINET_TAXONOMY_BRANCHES,
  LIVING_CABINET_SPECIMENS,
} from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

/**
 * The Living Cabinet:
 * - Large, borderless transparent specimens displayed directly on the warm ivory canvas
 * - ZERO card boxes, ZERO borders, ZERO backgrounds
 * - Horizontal scroll with understated circular arrows
 * - Branching SVG Tree of Life navigation strip directly underneath
 */
export function LivingCabinetStrip() {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <section className="relative mx-auto max-w-[1680px] px-6 py-8 sm:px-12 lg:px-16">
      {/* Editorial Section Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <span className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-[var(--ink-primary)]">
            The Living Cabinet
          </span>
          <span className="h-px w-14 bg-[var(--border-strong)]" />
        </div>
        <p className="mt-1 scientific-name text-[1.02rem] text-[var(--ink-secondary)]">
          A browsable collection of Earth&apos;s life, across time and form.
        </p>
      </div>

      {/* Borderless Transparent Specimen Strip */}
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => scrollByAmount(-380)}
          aria-label="Scroll specimens left"
          className="z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)]/90 text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div
          ref={scrollRef}
          className="flex flex-1 items-end gap-8 overflow-x-auto px-4 py-3 scroll-smooth"
          style={{ scrollbarWidth: "none" }}
        >
          {LIVING_CABINET_SPECIMENS.map((spec) => (
            <Link
              key={spec.id}
              to={spec.route}
              className="group flex w-36 sm:w-40 shrink-0 flex-col items-center text-center focus-visible:outline-none"
            >
              {/* Specimen itself is the interactive element — NO card box! */}
              <div className="flex h-36 sm:h-40 w-full items-center justify-center">
                <img
                  src={assetUrl(spec.assetId)}
                  alt={`${spec.title} (${spec.taxonLabel} specimen illustration)`}
                  loading="lazy"
                  className="max-h-36 sm:max-h-40 max-w-full object-contain drop-shadow-[0_10px_16px_rgba(24,33,31,0.16)] transition duration-300 ease-out group-hover:-translate-y-2 group-hover:scale-105 group-hover:drop-shadow-[0_18px_24px_rgba(24,33,31,0.24)]"
                />
              </div>

              <span className="mt-3 text-[0.86rem] font-bold tracking-[-0.01em] text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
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
          onClick={() => scrollByAmount(380)}
          aria-label="Scroll specimens right"
          className="z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)]/90 text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Branching Taxonomy Navigation Strip (matches reference horizontal cladogram rail) */}
      <div className="mt-7 pt-2">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-5">
          <Link
            to="/tree"
            className="inline-flex shrink-0 items-center gap-1.5 scientific-name text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)] transition pt-1"
          >
            Tree of Life <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          <div className="flex-1 min-w-0">
            {/* Crisp SVG phylogenetic horizontal stem with subtle curved node forks */}
            <svg
              viewBox="0 0 900 22"
              preserveAspectRatio="none"
              className="hidden md:block h-5 w-full text-[var(--border-strong)]"
              aria-hidden="true"
            >
              <path
                d="M 0,14 L 105,14 C 125,14 130,5 150,5 L 840,5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              {[150, 288, 426, 564, 702, 840].map((cx) => (
                <g key={cx}>
                  <line x1={cx} y1={5} x2={cx} y2={16} stroke="currentColor" strokeWidth="1.2" />
                  <circle cx={cx} cy={5} r={2.5} fill="var(--accent-primary)" />
                </g>
              ))}
            </svg>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 mt-1">
              {CABINET_TAXONOMY_BRANCHES.map((branch) => (
                <Link
                  key={branch.id}
                  to={branch.to}
                  className="text-center font-serif-upright text-[0.9rem] font-medium text-[var(--ink-secondary)] hover:text-[var(--accent-primary)] transition py-0.5"
                >
                  {branch.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
