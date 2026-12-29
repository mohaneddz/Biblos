import { Link } from "react-router-dom";
import { ArrowRight, Mountain } from "lucide-react";
import { PLANET_HABITAT_BRANCHES } from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

/**
 * Explore the Planet:
 * - Left: Editorial serif heading + organic SVG branching connector linking
 *   pill-masked habitat photographs (Forests, Deserts, Oceans)
 * - Right: Large sweeping Earth hemisphere linking into the 3D Planetary Observatory
 * - Oversized translucent amber skeleton leaf overlapping the Earth horizon
 *   and gracefully bridging into Your Field Journal below!
 */
export function ExplorePlanetComposition() {
  return (
    <section className="relative mx-auto max-w-[1680px] overflow-visible py-10">
      <div className="relative grid grid-cols-1 lg:grid-cols-[1fr_1.08fr] items-center gap-8 px-6 sm:px-12 lg:px-16">
        {/* LEFT: TITLE + BRANCHING ORGANIC HABITAT PILLS */}
        <div className="relative z-20 flex flex-col items-start">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-[clamp(2.2rem,3.6vw,3.3rem)] font-medium leading-none tracking-[-0.02em] text-[var(--ink-primary)]">
              Explore the planet
            </h2>
            <span className="h-px w-14 bg-[var(--border-strong)] mt-2" />
          </div>
          <p className="mt-2 scientific-name text-[1.02rem] text-[var(--ink-secondary)]">
            Life in context — across Earth&apos;s great habitats.
          </p>

          {/* Branching Tree Node → 3 Organic Pill Habitat Windows */}
          <div className="mt-8 flex items-center gap-0 w-full max-w-xl">
            {/* Forest Emblem Origin + SVG Organic Branches */}
            <div className="hidden sm:flex items-center shrink-0">
              <Link
                to="/ecosystems"
                title="View all 18 Habitats"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#243B2E] text-[#F2F0E6] shadow-md hover:bg-[#CB5A42] transition"
              >
                <Mountain className="h-5 w-5" />
              </Link>
              <svg
                width="62"
                height="204"
                viewBox="0 0 62 204"
                className="text-[var(--ink-secondary)]/55 shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M 0,102 C 26,102 22,28 56,28"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <path
                  d="M 0,102 L 56,102"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <path
                  d="M 0,102 C 26,102 22,176 56,176"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <circle cx="56" cy="28" r="3" fill="var(--bg-canvas)" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="56" cy="102" r="3" fill="var(--bg-canvas)" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="56" cy="176" r="3" fill="var(--bg-canvas)" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </div>

            {/* Organic Pill-Masked Habitat Entries */}
            <div className="flex flex-1 flex-col gap-5">
              {PLANET_HABITAT_BRANCHES.map((hab) => (
                <Link
                  key={hab.id}
                  to={hab.to}
                  className="group flex items-center gap-4 focus-visible:outline-none"
                >
                  <div className="h-14 w-36 sm:w-44 shrink-0 overflow-hidden rounded-full border border-[var(--border-hairline)] shadow-md bg-[#101814]">
                    <img
                      src={assetUrl(hab.assetId)}
                      alt={`${hab.title} habitat illustration`}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-110"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                        {hab.title}
                      </h3>
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--accent-primary)]" />
                    </div>
                    <p className="scientific-name text-xs text-[var(--ink-muted)]">
                      {hab.subtitle}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-4 text-xs font-semibold">
            <Link
              to="/explorer"
              className="inline-flex items-center gap-1.5 text-[var(--accent-primary)] hover:underline"
            >
              Launch 3D Planetary Explorer <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <span className="text-[var(--border-strong)]">·</span>
            <Link
              to="/ecosystems"
              className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
            >
              All 18 Habitats
            </Link>
            <span className="text-[var(--border-strong)]">·</span>
            <Link
              to="/explorer?mode=deeptime"
              className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
            >
              Deep Time
            </Link>
          </div>
        </div>

        {/* RIGHT: SWEEPING EARTH HEMISPHERE */}
        <div className="relative flex justify-end overflow-visible">
          <Link
            to="/explorer"
            title="Open Planetary Explorer"
            className="group relative block h-[22rem] w-[22rem] sm:h-[28rem] sm:w-[28rem] lg:h-[32rem] lg:w-[32rem] -mr-10 lg:-mr-16 rounded-full overflow-hidden shadow-[0_24px_60px_rgba(16,24,20,0.28)] ring-1 ring-[var(--border-hairline)]"
          >
            <img
              src="/images/home/explore-atlas-earth.png"
              alt="Earth orbital observatory view"
              loading="lazy"
              className="h-full w-full object-cover scale-[1.12] transition duration-700 group-hover:scale-[1.16]"
            />
            <div className="absolute inset-0 rounded-full shadow-[inset_-24px_-20px_54px_rgba(10,18,14,0.65)]" />
          </Link>
        </div>
      </div>

      {/* OVERSIZED TRANSLUCENT AMBER SKELETON LEAF BRIDGING EARTH INTO FIELD JOURNAL */}
      <img
        src={assetUrl("overlay/amber_skeleton_leaf")}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="pointer-events-none select-none hidden md:block absolute right-6 lg:right-[8%] -bottom-16 z-30 w-[26rem] lg:w-[36rem] rotate-[4deg] opacity-90 drop-shadow-[0_14px_22px_rgba(156,126,75,0.24)]"
      />
    </section>
  );
}
