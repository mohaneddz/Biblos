import { useEffect, useRef, useState } from "react";
import { ComposableMap, Geographies, Geography, Graticule, Sphere } from "react-simple-maps";
import { Globe, Map as MapIcon, Minus, Plus, RotateCcw, Sparkles } from "lucide-react";
import { PlanetaryEarthGlobe, type GlobeHotspot } from "./PlanetaryEarthGlobe";
import type { Continent } from "../types/animal";

const GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

export const CONTINENT_COUNTRY_IDS: Record<string, Set<number>> = {
  Africa: new Set([12, 24, 72, 108, 120, 132, 140, 148, 174, 175, 178, 180, 204, 226, 231, 232, 260, 262, 266, 270, 288, 324, 384, 404, 426, 430, 434, 450, 454, 466, 478, 504, 508, 516, 562, 566, 624, 638, 646, 678, 686, 694, 706, 710, 716, 728, 729, 732, 748, 768, 788, 800, 818, 834, 854, 894]),
  Asia: new Set([4, 31, 48, 50, 51, 64, 96, 104, 116, 142, 144, 156, 158, 196, 268, 275, 356, 360, 364, 368, 376, 392, 398, 400, 408, 410, 414, 417, 418, 422, 458, 462, 496, 512, 524, 586, 608, 626, 634, 643, 682, 704, 760, 762, 764, 784, 792, 795, 860, 887]),
  Europe: new Set([8, 20, 40, 56, 70, 100, 112, 191, 203, 208, 233, 246, 250, 276, 300, 348, 352, 372, 380, 428, 438, 440, 442, 470, 492, 498, 499, 528, 578, 616, 620, 642, 688, 703, 705, 724, 752, 756, 804, 807, 826]),
  "North America": new Set([28, 44, 52, 84, 124, 188, 192, 214, 222, 304, 320, 332, 340, 388, 484, 558, 591, 630, 659, 662, 670, 780, 840]),
  "South America": new Set([32, 68, 76, 152, 170, 218, 238, 328, 600, 604, 740, 858, 862]),
  Australia: new Set([36, 90, 242, 540, 548, 554, 598]),
  Antarctica: new Set([10]),
};

/** Fallback for world-atlas territories that ship without a numeric ISO id. */
const TERRITORY_NAME_CONTINENT: Record<string, Continent> = {
  Somaliland: "Africa",
  Kosovo: "Europe",
  "N. Cyprus": "Asia",
};

export function continentOfGeography(geo: { id?: string | number; properties?: { name?: string } }): Continent | null {
  const numId = Number(geo.id);
  if (Number.isFinite(numId)) {
    for (const [continent, set] of Object.entries(CONTINENT_COUNTRY_IDS)) {
      if (set.has(numId)) return continent as Continent;
    }
  }
  const name = geo.properties?.name;
  return name ? (TERRITORY_NAME_CONTINENT[name] ?? null) : null;
}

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
  selectedCountry?: string | null;
  onSelectContinent: (continent: Continent) => void;
  onSelectCountry?: (country: string | null, continent: Continent) => void;
};

/**
 * Interactive 3D Planetary Observatory with reusable NASA Satellite 3D WebGL Globe,
 * clickable Vector Globe, smooth animated continent fly-to, and 2D Atlas toggle.
 */
export function InteractiveEarthGlobe({
  selectedContinent,
  selectedCountry = null,
  onSelectContinent,
  onSelectCountry,
}: InteractiveEarthGlobeProps) {
  const [viewProjection, setViewProjection] = useState<"satellite" | "globe" | "flat">("satellite");
  const [rotation, setRotation] = useState<[number, number]>(
    () => CONTINENT_ROTATIONS[selectedContinent] ?? [-20, -4],
  );
  const [scale, setScale] = useState(235);
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);
  const [hoveredContinent, setHoveredContinent] = useState<Continent | null>(null);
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
      className={`relative h-full w-full overflow-hidden text-[#F2F0E6] select-none ${
        viewProjection === "globe" ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
      }`}
    >
      {viewProjection === "satellite" ? (
        <div className="relative z-10 flex h-full w-full items-center justify-center p-2">
          <PlanetaryEarthGlobe
            focusTarget={CONTINENT_LAT_LON[selectedContinent] ?? CONTINENT_LAT_LON.Africa}
            hotspots={CONTINENT_HOTSPOTS.filter((h) => h.label === selectedContinent)}
            highlightColor="#CB5A42"
            idleSpinSpeed={0.04}
            className="aspect-square h-full max-h-[46rem]"
            ariaLabel={`3D NASA Satellite Earth focused on ${selectedContinent}`}
          />
        </div>
      ) : (
        <ComposableMap
          projection={viewProjection === "globe" ? "geoOrthographic" : "geoEquirectangular"}
          projectionConfig={
            viewProjection === "globe"
              ? { rotate: [rotation[0], rotation[1], 0], scale }
              : { scale: Math.round(scale * 0.53) }
          }
          width={800}
          height={540}
          className={`relative z-10 h-full w-full ${viewProjection === "flat" ? "pl-44 pr-5" : ""}`}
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
              : viewProjection === "flat"
                ? "#10272B"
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
              const geoContinent = continentOfGeography(geo);
              const countryName = geo.properties?.name || null;
              const isSelectedContinent =
                selectedContinent !== "Oceans" && geoContinent === selectedContinent;
              const isSelectedCountry =
                Boolean(selectedCountry && countryName) &&
                countryName?.toLowerCase() === selectedCountry?.toLowerCase();
              const isHoveredContinent =
                Boolean(hoveredContinent && geoContinent) && geoContinent === hoveredContinent;
              const isHoveredCountry =
                Boolean(hoveredCountry && countryName) && countryName === hoveredCountry;

              let defaultFill = "#2D4739";
              let defaultStroke = "#0D1A17";
              let defaultStrokeWidth = 0.55;

              if (isSelectedCountry) {
                defaultFill = "#EE8368";
                defaultStroke = "#F2F0E6";
                defaultStrokeWidth = 1.0;
              } else if (isSelectedContinent) {
                defaultFill = isHoveredContinent
                  ? "#D86A52"
                  : selectedCountry
                    ? "#B04E3A"
                    : "#CB5A42";
              } else if (isHoveredContinent) {
                defaultFill = "#3D624E";
              }

              const hoverFill = isSelectedCountry
                ? "#F5957D"
                : isSelectedContinent
                  ? "#E67961"
                  : "#557D63";

              return (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  onMouseEnter={() => {
                    setHoveredCountry(countryName);
                    setHoveredContinent(geoContinent);
                  }}
                  onMouseLeave={() => {
                    setHoveredCountry(null);
                    setHoveredContinent(null);
                  }}
                  onClick={() => {
                    if (dragRef.current?.moved) return;
                    if (!geoContinent) return;
                    if (onSelectCountry && countryName) {
                      const nextCountry = isSelectedCountry ? null : countryName;
                      onSelectCountry(nextCountry, geoContinent);
                    } else {
                      onSelectContinent(geoContinent);
                    }
                  }}
                  style={{
                    default: {
                      fill: defaultFill,
                      stroke: isHoveredCountry ? "#F2F0E6" : defaultStroke,
                      strokeWidth: isHoveredCountry ? 0.85 : defaultStrokeWidth,
                      outline: "none",
                      cursor: "pointer",
                      transition: "fill 140ms ease, stroke 140ms ease",
                    },
                    hover: {
                      fill: hoverFill,
                      stroke: "#F2F0E6",
                      strokeWidth: isSelectedCountry ? 1.1 : 0.85,
                      outline: "none",
                      cursor: "pointer",
                    },
                    pressed: {
                      fill: "#EE8368",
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
      <div className="absolute right-5 top-4 z-20 flex items-center gap-2">
        <div className="inline-flex rounded-full bg-black/25 p-0.5">
          <button
            type="button"
            onClick={() => setViewProjection("satellite")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.8rem] font-semibold transition cursor-pointer ${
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
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.8rem] font-semibold transition cursor-pointer ${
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
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.8rem] font-semibold transition cursor-pointer ${
              viewProjection === "flat"
                ? "bg-[#CB5A42] text-white"
                : "text-[#C7CBC2] hover:text-white"
            }`}
          >
            <MapIcon className="h-3 w-3" /> 2D Atlas
          </button>
        </div>

        <div className="inline-flex items-center gap-0.5 rounded-full bg-black/25 p-0.5">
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

      <p className="pointer-events-none absolute bottom-4 right-5 z-20 text-right text-[0.82rem] text-[#F2F0E6]/65">
        {hoveredCountry
          ? hoveredContinent
            ? `${hoveredCountry} · ${hoveredContinent}`
            : hoveredCountry
          : selectedCountry
            ? `${selectedCountry} · ${selectedContinent} — click again for all of ${selectedContinent}`
            : viewProjection === "satellite"
              ? "Drag to spin the Earth."
              : "Click a country to prioritize its fauna within the continent."}
      </p>
    </div>
  );
}
