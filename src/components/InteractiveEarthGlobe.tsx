import { useEffect, useRef, useState } from "react";
import { ComposableMap, Geographies, Geography, Graticule, Sphere } from "react-simple-maps";
import { Globe, Map as MapIcon, Minus, Plus, RotateCcw, Sparkles } from "lucide-react";
import { PlanetaryEarthGlobe, type GlobeHotspot } from "./PlanetaryEarthGlobe";
import type { Continent } from "../types/animal";

const GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

export const CONTINENT_COUNTRY_IDS: Record<string, Set<number>> = {
  Africa: new Set([12, 24, 72, 108, 120, 132, 140, 144, 148, 174, 175, 178, 180, 204, 226, 231, 232, 260, 262, 266, 270, 288, 324, 384, 404, 426, 430, 434, 450, 454, 466, 478, 504, 508, 516, 562, 566, 624, 638, 646, 678, 686, 694, 706, 710, 716, 729, 732, 788, 800, 818, 834, 894]),
  Asia: new Set([4, 31, 48, 50, 64, 96, 104, 116, 142, 156, 158, 268, 356, 360, 364, 368, 376, 392, 398, 400, 408, 410, 414, 417, 418, 422, 458, 462, 496, 524, 512, 586, 608, 634, 643, 682, 703, 704, 784, 760, 762, 764, 792, 860]),
  Europe: new Set([8, 20, 40, 56, 70, 100, 112, 191, 203, 208, 233, 246, 250, 276, 300, 348, 352, 372, 380, 428, 438, 440, 442, 470, 492, 498, 499, 528, 578, 616, 620, 642, 688, 703, 705, 724, 752, 756, 804, 826]),
  "North America": new Set([28, 44, 52, 84, 124, 188, 192, 214, 222, 320, 332, 340, 388, 484, 558, 591, 659, 662, 670, 780]),
  "South America": new Set([32, 68, 76, 152, 170, 218, 328, 600, 604, 740, 858, 862]),
  Australia: new Set([36, 540, 548, 598]),
  Antarctica: new Set([10]),
};

/** Camera target [rotateLon, rotateLat] for smoothly rotating the 3D globe to each continent */
const CONTINENT_ROTATIONS: Record<string, [number, number]> = {
  Africa: [-20, -4],
  Asia: [-92, -32],
  Europe: [-14, -50],
  "North America": [98, -42],
  "South America": [60, 18],
  Australia: [-134, 25],
  Antarctica: [0, 82],
  Oceans: [155, -8],
};

/** Geographic [lat, lon] centers for the NASA Satellite 3D WebGL Globe */
const CONTINENT_LAT_LON: Record<string, { lat: number; lon: number }> = {
  Africa: { lat: 4, lon: 20 },
  Asia: { lat: 32, lon: 92 },
  Europe: { lat: 50, lon: 14 },
  "North America": { lat: 42, lon: -98 },
  "South America": { lat: -16, lon: -60 },
  Australia: { lat: -25, lon: 134 },
  Antarctica: { lat: -74, lon: 0 },
  Oceans: { lat: -6, lon: -145 },
};

const CONTINENT_HOTSPOTS: GlobeHotspot[] = Object.entries(CONTINENT_LAT_LON).map(([label, coords]) => ({
  id: label.toLowerCase().replace(/\s+/g, "-"),
  label,
  lat: coords.lat,
  lon: coords.lon,
}));

type InteractiveEarthGlobeProps = {
  selectedContinent: Continent;
  onSelectContinent: (continent: Continent) => void;
};

/**
 * Interactive 3D Planetary Observatory with reusable NASA Satellite 3D WebGL Globe,
 * clickable Vector Globe, smooth animated continent fly-to, and 2D Atlas toggle.
 */
export function InteractiveEarthGlobe({
  selectedContinent,
  onSelectContinent,
}: InteractiveEarthGlobeProps) {
  const [viewProjection, setViewProjection] = useState<"satellite" | "globe" | "flat">("satellite");
  const [rotation, setRotation] = useState<[number, number]>(
    () => CONTINENT_ROTATIONS[selectedContinent] ?? [-20, -4],
  );
  const [scale, setScale] = useState(235);
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startRot: [number, number];
    moved: boolean;
  } | null>(null);

  // Smoothly animate globe rotation when selectedContinent changes
  useEffect(() => {
    const target = CONTINENT_ROTATIONS[selectedContinent];
    if (!target || viewProjection !== "globe") return;

    let frame = 0;
    const start = rotation;
    const totalFrames = 24;
    let rafId = 0;

    const tick = () => {
      frame += 1;
      const t = 1 - Math.pow(1 - frame / totalFrames, 3);
      setRotation([
        start[0] + (target[0] - start[0]) * t,
        start[1] + (target[1] - start[1]) * t,
      ]);
      if (frame < totalFrames) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContinent, viewProjection]);

  const activeCountrySet = CONTINENT_COUNTRY_IDS[selectedContinent] ?? null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewProjection !== "globe" || e.button !== 0) return;
    if ((e.target as Element).closest("button")) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startRot: rotation,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      setDragging(true);
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    if (drag.moved) {
      const sensitivity = 0.35 * (235 / scale);
      setRotation([
        drag.startRot[0] + dx * sensitivity,
        Math.max(-85, Math.min(85, drag.startRot[1] - dy * sensitivity)),
      ]);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative h-[30rem] sm:h-[34rem] w-full overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#0B1513] text-[#F2F0E6] select-none ${
        viewProjection === "globe" ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
      }`}
    >
      {/* Atmospheric orbital backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(74, 126, 114, 0.22) 0%, rgba(16, 30, 26, 0.55) 48%, rgba(8, 15, 13, 0.98) 78%)",
        }}
      />

      {viewProjection === "satellite" ? (
        <div className="relative z-10 flex h-full w-full items-center justify-center p-4">
          <PlanetaryEarthGlobe
            focusTarget={CONTINENT_LAT_LON[selectedContinent] ?? CONTINENT_LAT_LON.Africa}
            hotspots={CONTINENT_HOTSPOTS.filter((h) => h.label === selectedContinent)}
            highlightColor="#CB5A42"
            idleSpinSpeed={0.04}
            className="h-[26rem] w-[26rem] sm:h-[30rem] sm:w-[30rem]"
            ariaLabel={`3D NASA Satellite Earth focused on ${selectedContinent}`}
          />
        </div>
      ) : (
        <ComposableMap
          projection={viewProjection === "globe" ? "geoOrthographic" : "geoEqualEarth"}
          projectionConfig={
            viewProjection === "globe"
              ? { rotate: [rotation[0], rotation[1], 0], scale }
              : { scale: Math.round(scale * 0.72) }
          }
          width={800}
          height={540}
          className="relative z-10 h-full w-full"
        >
        <defs>
          <radialGradient id="biblos-ocean-sphere" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#1D4347" />
            <stop offset="58%" stopColor="#10272B" />
            <stop offset="100%" stopColor="#081417" />
          </radialGradient>
        </defs>

        <Sphere
          id="earth-sphere"
          fill={
            selectedContinent === "Oceans"
              ? "#24555B"
              : "url(#biblos-ocean-sphere)"
          }
          stroke="rgba(165, 184, 162, 0.32)"
          strokeWidth={1.2}
        />

        <Graticule stroke="rgba(230, 227, 214, 0.08)" strokeWidth={0.5} />

        <Geographies geography={GEO_URL}>
          {({
            geographies,
          }: {
            geographies: Array<{
              rsmKey: string;
              id: string | number;
              properties?: { name?: string };
            }>;
          }) =>
            geographies.map((geo) => {
              const numId = Number(geo.id);
              const isHighlighted =
                selectedContinent !== "Oceans" && Boolean(activeCountrySet?.has(numId));
              return (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  onMouseEnter={() => setHoveredCountry(geo.properties?.name || null)}
                  onMouseLeave={() => setHoveredCountry(null)}
                  onClick={() => {
                    if (dragRef.current?.moved) return;
                    for (const [cont, set] of Object.entries(CONTINENT_COUNTRY_IDS)) {
                      if (set.has(numId)) {
                        onSelectContinent(cont as Continent);
                        break;
                      }
                    }
                  }}
                  style={{
                    default: {
                      fill: isHighlighted ? "#CB5A42" : "#2D4739",
                      stroke: "#0D1A17",
                      strokeWidth: 0.55,
                      outline: "none",
                      cursor: "pointer",
                    },
                    hover: {
                      fill: isHighlighted ? "#E0715A" : "#4E7259",
                      stroke: "#F2F0E6",
                      strokeWidth: 0.75,
                      outline: "none",
                      cursor: "pointer",
                    },
                    pressed: {
                      fill: "#CB5A42",
                      outline: "none",
                    },
                  }}
                />
              );
            })
          }
        </Geographies>
        </ComposableMap>
      )}

      {/* Top-right 3D Satellite / Vector Globe / 2D Atlas toggle + Zoom Controls */}
      <div className="absolute right-3.5 top-3.5 z-20 flex items-center gap-2">
        <div className="inline-flex rounded-full border border-white/15 bg-[#0B110E]/85 p-0.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setViewProjection("satellite")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold transition cursor-pointer ${
              viewProjection === "satellite"
                ? "bg-[#CB5A42] text-white"
                : "text-[#C7CBC2] hover:text-white"
            }`}
          >
            <Sparkles className="h-3 w-3" /> 3D Earth
          </button>
          <button
            type="button"
            onClick={() => setViewProjection("globe")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold transition cursor-pointer ${
              viewProjection === "globe"
                ? "bg-[#CB5A42] text-white"
                : "text-[#C7CBC2] hover:text-white"
            }`}
          >
            <Globe className="h-3 w-3" /> Vector
          </button>
          <button
            type="button"
            onClick={() => setViewProjection("flat")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold transition cursor-pointer ${
              viewProjection === "flat"
                ? "bg-[#CB5A42] text-white"
                : "text-[#C7CBC2] hover:text-white"
            }`}
          >
            <MapIcon className="h-3 w-3" /> 2D Atlas
          </button>
        </div>

        <div className="inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-[#0B110E]/85 p-0.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(460, Math.round(s * 1.18)))}
            aria-label="Zoom in globe"
            className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/12 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(150, Math.round(s / 1.18)))}
            aria-label="Zoom out globe"
            className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/12 cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setScale(235);
              setRotation(CONTINENT_ROTATIONS[selectedContinent] ?? [-20, -4]);
            }}
            aria-label="Reset globe camera"
            className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/12 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Legend & Semantics */}
      <div className="absolute bottom-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-end justify-between gap-2 pointer-events-none">
        <div className="rounded-xl border border-white/12 bg-[#0B110E]/85 px-3.5 py-2 text-[0.7rem] text-[#D2D4CA] backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-bold text-white">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#CB5A42]" />
              {selectedContinent}
            </span>
            {hoveredCountry && <span className="text-[#A5B8A2]">· {hoveredCountry}</span>}
          </div>
          <p className="mt-0.5 text-[0.64rem] text-[#98A49B]">
            {viewProjection === "globe"
              ? "Drag to spin 3D Earth · Click any landmass to filter regional fauna"
              : "Equal-Earth 2D projection · Click any landmass to filter regional fauna"}
          </p>
        </div>
      </div>
    </div>
  );
}
