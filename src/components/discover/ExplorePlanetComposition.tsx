import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Compass, Mountain } from "lucide-react";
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
 * - Elevated botanical branching stem + tall organic borderless habitat lenses
 *   with embedded geographic coordinates and subtle atmospheric depth
 * - Live 4-Map PBR GPU 3D NASA Blue Marble Earth (real satellite clouds, cloud shadows,
 *   topographic mountain relief, ocean glint) responding smoothly to habitat hover
 * - Translucent golden skeleton leaf bridging Earth's southern rim into Field Journal
 */
export function ExplorePlanetComposition() {
  const navigate = useNavigate();
  const [hoveredHabitat, setHoveredHabitat] = useState<PlanetHabitatBranch | null>(null);

  const branchPaths = [
    "M 2,130 C 34,130 28,36 74,36",
    "M 2,130 C 30,130 44,130 74,130",
    "M 2,130 C 34,130 28,224 74,224",
  ];
  const nodeYs = [36, 130, 224];

  return (
    <section className="relative w-full overflow-visible pt-4 pb-10">
      <div className="relative w-full grid grid-cols-1 lg:grid-cols-[0.98fr_1.12fr] items-center gap-4 pl-6 pr-6 sm:pl-10 sm:pr-10 lg:pl-[max(3.5rem,calc((100vw-1440px)/2+3.5rem))] lg:pr-0">
        {/* LEFT: TITLE + ELEVATED BOTANICAL HABITAT LENSES */}
        <div className="relative z-20 flex flex-col items-start">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-[clamp(2.35rem,3.6vw,3.4rem)] font-medium leading-none tracking-[-0.02em] text-[var(--ink-primary)]">
              Explore the planet
            </h2>
            <span className="h-px w-14 bg-[var(--border-strong)] mt-2" />
          </div>
          <p className="mt-1.5 scientific-name text-[1.05rem] text-[var(--ink-secondary)]">
            Life in context — across Earth&apos;s great habitats.
          </p>

          {/* Botanical Medallion Origin + Tapered Organic Branches → 3 Lush Habitat Lenses */}
          <div className="mt-6 flex items-center gap-0 w-full max-w-[38rem]">
            <div className="hidden sm:flex items-center shrink-0">
              <Link
                to="/ecosystems"
                title="View all 18 Habitats"
                className="relative flex h-13 w-13 items-center justify-center rounded-full bg-[#21372B] text-[#F2F0E6] shadow-[0_8px_20px_rgba(24,33,31,0.22)] ring-4 ring-[var(--bg-canvas)] hover:bg-[#CB5A42] hover:scale-105 transition"
              >
                <Mountain className="h-5 w-5" />
              </Link>
              <svg
                width="78"
                height="260"
                viewBox="0 0 78 260"
                className="shrink-0 overflow-visible"
                aria-hidden="true"
              >
                {PLANET_HABITAT_BRANCHES.map((hab, idx) => {
                  const active = hoveredHabitat?.id === hab.id;
                  return (
                    <g key={hab.id}>
                      <path
                        d={branchPaths[idx]}
                        fill="none"
                        stroke={active ? hab.accentHex : "#4A664D"}
                        strokeOpacity={active ? "0.95" : "0.42"}
                        strokeWidth={active ? "2.1" : "1.35"}
                        strokeLinecap="round"
                        className="transition-all duration-300"
                      />
                      {/* Tiny organic leaf bud mid-stem */}
                      {idx !== 1 && (
                        <ellipse
                          cx="32"
                          cy={idx === 0 ? 74 : 186}
                          rx="3.5"
                          ry="1.8"
                          transform={idx === 0 ? "rotate(-35 32 74)" : "rotate(35 32 186)"}
                          fill={active ? hab.accentHex : "#4A664D"}
                          fillOpacity={active ? "0.9" : "0.45"}
                          className="transition-all duration-300"
                        />
                      )}
                      <circle
                        cx="74"
                        cy={nodeYs[idx]}
                        r={active ? "4.2" : "2.8"}
                        fill={active ? hab.accentHex : "var(--bg-canvas)"}
                        stroke={active ? hab.accentHex : "#4A664D"}
                        strokeOpacity={active ? "1" : "0.65"}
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
                    className="group flex items-center gap-4.5 focus-visible:outline-none"
                  >
                    {/* Tall, borderless organic habitat lens with warm paper offset ring & subtle coordinate stamp */}
                    <div
                      className={`relative h-[4.8rem] w-48 sm:w-56 shrink-0 overflow-hidden rounded-[2.6rem] bg-[#101814] shadow-[0_12px_24px_rgba(24,33,31,0.16)] ring-1 ring-offset-2 ring-offset-[var(--bg-canvas)] transition-all duration-300 ${
                        isHovered
                          ? "ring-[var(--accent-primary)] shadow-[0_16px_30px_rgba(24,33,31,0.24)] -translate-y-0.5 scale-[1.02]"
                          : "ring-[var(--border-hairline)]"
                      }`}
                    >
                      <img
                        src={assetUrl(hab.assetId)}
                        alt={`${hab.title} habitat panorama`}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-110"
                      />
                      {/* Gentle sunlight rim + bottom atmospheric scrim for crisp micro-coordinates */}
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D1611]/55 via-transparent to-white/10" />
                      <span className="pointer-events-none absolute bottom-2 left-3.5 text-[0.62rem] font-semibold tracking-[0.12em] text-[#F2F0E6]/90 drop-shadow">
                        {hab.coordinates}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-[1.4rem] font-semibold leading-tight text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                          {hab.title}
                        </h3>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform duration-300 group-hover:translate-x-1.5 group-hover:text-[var(--accent-primary)]" />
                      </div>
                      <p className="mt-0.5 scientific-name text-[0.84rem] text-[var(--ink-secondary)]">
                        {hab.subtitle}
                      </p>
                      <p className="mt-0.5 text-[0.68rem] uppercase tracking-[0.14em] text-[var(--ink-muted)] opacity-80 group-hover:opacity-100 transition">
                        {hab.regionLabel}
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
              <Compass className="h-3.5 w-3.5" />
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
          <p className="mt-2.5 text-[0.68rem] scientific-name text-[var(--ink-muted)]">
            {hoveredHabitat
              ? `Orbital focus locked on ${hoveredHabitat.regionLabel} (${hoveredHabitat.coordinates})`
              : "Drag the 3D Earth to explore from orbit, or hover a habitat to fly there."}
          </p>
        </div>

        {/* RIGHT: PHOTOREALISTIC 4-MAP PBR 3D NASA BLUE MARBLE EARTH */}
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
              initialView={{ lat: 8, lon: -64 }}
              idleSpinSpeed={0.055}
              onClickGlobe={() => navigate("/explorer")}
              className="h-full w-full"
              ariaLabel="Interactive 3D NASA Blue Marble Earth — drag to spin or click to open Explorer"
            />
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
