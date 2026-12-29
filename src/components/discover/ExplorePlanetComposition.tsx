import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Mountain } from "lucide-react";
import {
  PLANET_HABITAT_BRANCHES,
  type PlanetHabitatBranch,
} from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";
import { PlanetaryEarthGlobe, type GlobeHotspot } from "../PlanetaryEarthGlobe";

const ALL_HABITAT_HOTSPOTS: GlobeHotspot[] = PLANET_HABITAT_BRANCHES.map((hab) => ({
  id: hab.id,
  label: hab.regionLabel,
  lat: hab.focusLat,
  lon: hab.focusLon,
  color: hab.accentHex,
}));

/**
 * Explore the Planet:
 * - Tight vertical pacing aligned to the shared max-w-[1440px] editorial rail
 * - Interactive habitat branches linked to a live GPU 3D NASA Blue Marble Earth
 * - Hovering Forests, Deserts, or Oceans smoothly rotates the 3D globe and highlights that biome region
 * - Translucent amber skeleton leaf hugging Earth's lower curvature and bridging organically into Field Journal
 */
export function ExplorePlanetComposition() {
  const navigate = useNavigate();
  const [hoveredHabitat, setHoveredHabitat] = useState<PlanetHabitatBranch | null>(null);

  const branchPaths = [
    "M 0,104 C 28,104 24,28 62,28",
    "M 0,104 L 62,104",
    "M 0,104 C 28,104 24,180 62,180",
  ];
  const nodeYs = [28, 104, 180];

  return (
    <section className="relative w-full overflow-visible pt-4 pb-10">
      <div className="relative w-full grid grid-cols-1 lg:grid-cols-[0.94fr_1.16fr] items-center gap-4 pl-6 pr-6 sm:pl-10 sm:pr-10 lg:pl-[max(3.5rem,calc((100vw-1440px)/2+3.5rem))] lg:pr-0">
        {/* LEFT: TITLE + ANIMATED ORGANIC BRANCHING HABITAT PILLS */}
        <div className="relative z-20 flex flex-col items-start">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-[clamp(2.3rem,3.6vw,3.35rem)] font-medium leading-none tracking-[-0.02em] text-[var(--ink-primary)]">
              Explore the planet
            </h2>
            <span className="h-px w-14 bg-[var(--border-strong)] mt-2" />
          </div>
          <p className="mt-1.5 scientific-name text-[1.04rem] text-[var(--ink-secondary)]">
            Life in context — across Earth&apos;s great habitats.
          </p>

          {/* Forest Emblem Origin + Animated SVG Organic Branches → 3 Pill Habitat Windows */}
          <div className="mt-6 flex items-center gap-0 w-full max-w-xl">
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
                height="208"
                viewBox="0 0 68 208"
                className="shrink-0"
                aria-hidden="true"
              >
                {PLANET_HABITAT_BRANCHES.map((hab, idx) => {
                  const active = hoveredHabitat?.id === hab.id;
                  return (
                    <g key={hab.id}>
                      <path
                        d={branchPaths[idx]}
                        fill="none"
                        stroke={active ? hab.accentHex : "var(--ink-secondary)"}
                        strokeOpacity={active ? "0.95" : "0.45"}
                        strokeWidth={active ? "2.1" : "1.4"}
                        className="transition-all duration-300"
                      />
                      <circle
                        cx="62"
                        cy={nodeYs[idx]}
                        r={active ? "4" : "3"}
                        fill={active ? hab.accentHex : "var(--bg-canvas)"}
                        stroke={active ? hab.accentHex : "var(--ink-secondary)"}
                        strokeOpacity={active ? "1" : "0.55"}
                        strokeWidth="1.5"
                        className="transition-all duration-300"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-1 flex-col gap-4">
              {PLANET_HABITAT_BRANCHES.map((hab) => {
                const isHovered = hoveredHabitat?.id === hab.id;
                return (
                  <Link
                    key={hab.id}
                    to={hab.to}
                    onMouseEnter={() => setHoveredHabitat(hab)}
                    onMouseLeave={() => setHoveredHabitat((cur) => (cur?.id === hab.id ? null : cur))}
                    onFocus={() => setHoveredHabitat(hab)}
                    onBlur={() => setHoveredHabitat((cur) => (cur?.id === hab.id ? null : cur))}
                    className="group flex items-center gap-4 focus-visible:outline-none"
                  >
                    <div
                      className={`h-15 w-40 sm:w-48 shrink-0 overflow-hidden rounded-full border shadow-md bg-[#101814] transition duration-300 ${
                        isHovered
                          ? "border-[var(--accent-primary)] shadow-lg scale-[1.02]"
                          : "border-[var(--border-hairline)]"
                      }`}
                    >
                      <img
                        src={assetUrl(hab.assetId)}
                        alt={`${hab.title} habitat panorama`}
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
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-semibold">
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

        {/* RIGHT: LIVE INTERACTIVE 3D NASA BLUE MARBLE GLOBE BLEEDING OFF RIGHT EDGE */}
        <div className="relative flex justify-end overflow-visible lg:pr-0">
          <div className="relative h-[26rem] w-[26rem] sm:h-[33rem] sm:w-[33rem] lg:h-[39rem] lg:w-[39rem] -mr-16 sm:-mr-20 lg:-mr-24">
            <PlanetaryEarthGlobe
              focusTarget={
                hoveredHabitat
                  ? { lat: hoveredHabitat.focusLat, lon: hoveredHabitat.focusLon }
                  : null
              }
              hotspots={
                hoveredHabitat
                  ? ALL_HABITAT_HOTSPOTS.filter((h) => h.id === hoveredHabitat.id)
                  : []
              }
              highlightColor={hoveredHabitat?.accentHex ?? "#CB5A42"}
              initialView={{ lat: 12, lon: -66 }}
              idleSpinSpeed={0.075}
              onClickGlobe={() => navigate("/explorer")}
              className="h-full w-full"
              ariaLabel="Interactive 3D NASA Blue Marble Earth — drag to spin or click to open Explorer"
            />
            {/* Quiet orbital telemetry caption tucked cleanly above the globe (never behind the leaf) */}
            <p className="pointer-events-none absolute left-4 top-2 hidden sm:block text-[0.66rem] font-medium tracking-wide text-[var(--ink-muted)]/85">
              {hoveredHabitat
                ? `Focused on ${hoveredHabitat.regionLabel}`
                : "Drag to rotate 3D Earth · Hover a habitat"}
            </p>
          </div>
        </div>
      </div>

      {/* TRANSLUCENT GOLDEN SKELETON LEAF HUGGING EARTH'S LOWER RIM & BRIDGING INTO FIELD JOURNAL */}
      <img
        src={assetUrl("overlay/amber_skeleton_leaf")}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="pointer-events-none select-none hidden md:block absolute right-[-2%] lg:right-[1%] -bottom-11 z-30 w-[30rem] lg:w-[40rem] -scale-x-100 -rotate-[24deg] opacity-92 drop-shadow-[0_10px_18px_rgba(156,126,75,0.18)]"
      />
    </section>
  );
}
