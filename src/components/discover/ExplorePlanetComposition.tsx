import { Link } from "react-router-dom";
import { ArrowRight, Mountain } from "lucide-react";
import { PLANET_HABITAT_BRANCHES } from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

/**
 * Explore the Planet:
 * - Left: Editorial serif heading + organic SVG branching connector linking
 *   pill-masked habitat photographs (Forests, Deserts, Oceans)
 * - Right: Large clean alpha-masked Earth hemisphere (ZERO black space ring!)
 *   bleeding gracefully off the right viewport edge
 * - Oversized translucent amber skeleton leaf sweeping horizontally across the
 *   lower Earth curvature and bridging straight into Your Field Journal below!
 */
export function ExplorePlanetComposition() {
  return (
    <section className="relative w-full overflow-visible pt-10 pb-20">
      <div className="relative w-full grid grid-cols-1 lg:grid-cols-[0.95fr_1.15fr] items-center gap-6 pl-6 pr-6 sm:pl-12 sm:pr-12 lg:pl-[max(3rem,calc((100%-1520px)/2+4rem))] lg:pr-0">
        {/* LEFT: TITLE + BRANCHING ORGANIC HABITAT PILLS */}
        <div className="relative z-20 flex flex-col items-start">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-[clamp(2.3rem,3.7vw,3.4rem)] font-medium leading-none tracking-[-0.02em] text-[var(--ink-primary)]">
              Explore the planet
            </h2>
            <span className="h-px w-14 bg-[var(--border-strong)] mt-2" />
          </div>
          <p className="mt-2 scientific-name text-[1.04rem] text-[var(--ink-secondary)]">
            Life in context — across Earth&apos;s great habitats.
          </p>

          {/* Forest Emblem Origin + SVG Organic Branches → 3 Pill Habitat Windows */}
          <div className="mt-8 flex items-center gap-0 w-full max-w-xl">
            <div className="hidden sm:flex items-center shrink-0">
              <Link
                to="/ecosystems"
                title="View all 18 Habitats"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-[#243B2E] text-[#F2F0E6] shadow-md hover:bg-[#CB5A42] transition"
              >
                <Mountain className="h-5 w-5" />
              </Link>
              <svg
                width="68"
                height="216"
                viewBox="0 0 68 216"
                className="text-[var(--ink-secondary)]/55 shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M 0,108 C 28,108 24,30 62,30"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <path
                  d="M 0,108 L 62,108"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <path
                  d="M 0,108 C 28,108 24,186 62,186"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <circle cx="62" cy="30" r="3" fill="var(--bg-canvas)" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="62" cy="108" r="3" fill="var(--bg-canvas)" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="62" cy="186" r="3" fill="var(--bg-canvas)" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </div>

            <div className="flex flex-1 flex-col gap-5">
              {PLANET_HABITAT_BRANCHES.map((hab) => (
                <Link
                  key={hab.id}
                  to={hab.to}
                  className="group flex items-center gap-4 focus-visible:outline-none"
                >
                  <div className="h-15 w-40 sm:w-48 shrink-0 overflow-hidden rounded-full border border-[var(--border-hairline)] shadow-md bg-[#101814]">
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

        {/* RIGHT: MASSIVE AUTHENTIC NASA BLUE MARBLE EARTH HEMISPHERE (ZERO BLACK RING, ZERO SHADOW BOX!) */}
        <div className="relative flex justify-end overflow-visible lg:pr-0">
          <Link
            to="/explorer"
            title="Open 3D Planetary Explorer (NASA Blue Marble)"
            className="group relative block h-[26rem] w-[26rem] sm:h-[33rem] sm:w-[33rem] lg:h-[40rem] lg:w-[40rem] -mr-20 sm:-mr-24 lg:-mr-28"
          >
            <img
              src="/asset-pack/planet/earth_globe.webp?v=nasa"
              alt="NASA Blue Marble orbital view of Earth"
              loading="lazy"
              className="h-full w-full object-contain transition duration-700 group-hover:scale-[1.03]"
            />
          </Link>
        </div>
      </div>

      {/* OVERSIZED TRANSLUCENT AMBER SKELETON LEAF SWEEPING HORIZONTALLY ACROSS THE LOWER GLOBE */}
      <img
        src={assetUrl("overlay/amber_skeleton_leaf")}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="pointer-events-none select-none hidden md:block absolute right-0 lg:right-[-2%] -bottom-8 z-30 w-[34rem] lg:w-[46rem] -scale-x-100 -rotate-[22deg] opacity-95 drop-shadow-[0_12px_20px_rgba(156,126,75,0.20)]"
      />
    </section>
  );
}
