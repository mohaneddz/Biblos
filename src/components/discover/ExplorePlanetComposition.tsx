import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Mountain } from "lucide-react";
import {
  PLANET_HABITAT_BRANCHES,
  type PlanetHabitatBranch,
} from "../../data/discoverTemplates";
import { sceneFor } from "../../data/biomeScenes";
import { assetUrl } from "../../services/assetPackLoader";
import { PlanetaryEarthGlobe, type GlobeHotspot } from "../PlanetaryEarthGlobe";

const ALL_HABITAT_HOTSPOTS: GlobeHotspot[] = PLANET_HABITAT_BRANCHES.map((hab) => ({
  id: hab.id,
  label: hab.regionLabel,
  lat: hab.focusLat,
  lon: hab.focusLon,
  color: hab.accentHex,
}));

/** Three habitats branching off one stem. Hovering one flies the globe to it. */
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
    <section className="relative w-full overflow-clip pb-16 pt-4">
      <div className="relative w-full grid grid-cols-1 lg:grid-cols-[0.98fr_1.12fr] items-center gap-4 pl-6 pr-6 sm:pl-10 sm:pr-10 lg:pl-14 lg:pr-14">
        {/* LEFT: TITLE + ELEVATED BOTANICAL HABITAT LENSES */}
        <div className="relative z-20 flex flex-col items-start">
          <h2 className="section-heading !text-[clamp(2.3rem,3.6vw,3.4rem)]">Explore the planet</h2>
          <p className="scientific-name mt-3 text-[1.08rem] text-[var(--ink-secondary)]">Point at a habitat and the Earth turns to it.</p>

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
                height="340"
                viewBox="0 0 78 260"
                preserveAspectRatio="none"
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
                    <div
                      className={`h-[6.4rem] w-44 shrink-0 overflow-hidden transition-transform duration-500 sm:w-52 ${isHovered ? "scale-105" : ""}`}
                      style={{ clipPath: `var(--window-${sceneFor(hab.id).window})` }}
                    >
                      <img src={assetUrl(hab.assetId)} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-[1.5rem] font-medium leading-tight group-hover:text-[var(--accent-primary)]">
                        <span className="specimen-name">{hab.title}</span>
                      </h3>
                      <p className="scientific-name mt-1 text-[0.96rem] text-[var(--ink-secondary)]">{hab.regionLabel}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-2">
            <Link to="/explorer" className="text-link">
              Open the globe <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/ecosystems" className="text-link">
              All 18 habitats <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/explorer?mode=deeptime" className="text-link">
              Deep time <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* RIGHT: PHOTOREALISTIC 4-MAP PBR 3D NASA BLUE MARBLE EARTH */}
        <div className="relative flex justify-center overflow-visible">
          <div className="relative aspect-square w-full max-w-[38rem]">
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
        className="pointer-events-none select-none hidden md:block absolute bottom-2 right-[3%] z-30 w-[26rem] lg:w-[33rem] -scale-x-100 -rotate-[24deg] opacity-92 drop-shadow-[0_10px_18px_rgba(156,126,75,0.18)]"
      />
    </section>
  );
}
