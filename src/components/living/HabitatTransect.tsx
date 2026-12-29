import { useRef, type KeyboardEvent } from "react";
import { ecosystems } from "../../data/ecosystems";
import { sceneFor } from "../../data/biomeScenes";
import { getHabitatAssetUrl } from "../../services/assetPackLoader";

type HabitatTransectProps = {
  selectedId: string;
  matches: Set<string>;
  onSelect: (id: string) => void;
};

const SEA_LEVEL = 54;
/** Floating habitats have no ground under them. */
const FLOATING = new Set(["open-ocean", "polar-sea-ice"]);

const ORDERED = [...ecosystems].sort((a, b) => sceneFor(a.id).transect.x - sceneFor(b.id).transect.x);

function terrainPath(): string {
  const points = [
    { x: 0, y: 46 },
    ...ORDERED.filter((eco) => !FLOATING.has(eco.id)).map((eco) => sceneFor(eco.id).transect),
    { x: 95.5, y: 88 },
    { x: 100, y: 94 },
  ];
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const to = points[i];
    const half = (to.x - from.x) / 2;
    d += ` C${from.x + half},${from.y} ${to.x - half},${to.y} ${to.x},${to.y}`;
  }
  return d;
}

const TERRAIN = terrainPath();

/** Every habitat on one slice of the planet, from the peaks to the trenches. */
export function HabitatTransect({ selectedId, matches, onSelect }: HabitatTransectProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const scene = sceneFor(selectedId);

  const handleKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const reachable = ORDERED.filter((eco) => matches.has(eco.id));
    if (reachable.length === 0) return;
    const current = reachable.findIndex((eco) => eco.id === selectedId);
    const next = reachable[(current + step + reachable.length) % reachable.length];
    onSelect(next.id);
    railRef.current?.querySelector<HTMLButtonElement>(`[data-habitat="${next.id}"]`)?.focus();
  };

  return (
    <div className="no-scrollbar overflow-x-auto">
      <div
        ref={railRef}
        role="radiogroup"
        aria-label="Habitats, from peaks to deep sea"
        onKeyDown={handleKeyDown}
        className="relative h-[clamp(14.5rem,29vh,17.5rem)] min-w-[74rem]"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <defs>
            <linearGradient id="transect-land" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.15" />
              <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="transect-sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6FB7D6" stopOpacity="0.42" />
              <stop offset="1" stopColor="#0B2C48" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          <path d={`M61,${SEA_LEVEL} L100,${SEA_LEVEL} L100,100 L61,100Z`} fill="url(#transect-sea)" />
          <path d={`${TERRAIN} L100,100 L0,100Z`} style={{ fill: scene.ground }} className="transition-[fill] duration-1000" />
          <path d={`${TERRAIN} L100,100 L0,100Z`} fill="url(#transect-land)" />
          <path d={TERRAIN} fill="none" stroke="#F2F0E6" strokeOpacity="0.42" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          <path d={`M61,${SEA_LEVEL} L100,${SEA_LEVEL}`} stroke="#BFE3F2" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
        </svg>

        {ORDERED.map((eco) => {
          const { transect, accent } = sceneFor(eco.id);
          const selected = eco.id === selectedId;
          const matched = matches.has(eco.id);
          return (
            <button
              key={eco.id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-habitat={eco.id}
              tabIndex={selected ? 0 : -1}
              disabled={!matched}
              onClick={() => onSelect(eco.id)}
              className="group absolute flex w-[5.2rem] -translate-x-1/2 flex-col items-center text-center transition-opacity duration-300 enabled:cursor-pointer disabled:opacity-20"
              style={{ left: `${transect.x}%`, top: `calc(${transect.y}% - 1.4rem)` }}
            >
              <span
                className={`block overflow-hidden rounded-full transition-all duration-500 ${
                  selected ? "-mt-3 h-[4.1rem] w-[4.1rem]" : "h-11 w-11 group-enabled:group-hover:scale-110"
                }`}
                style={{ boxShadow: selected ? `0 0 0 3px ${accent}, 0 0 34px ${accent}66` : "0 0 0 2px rgba(242,240,230,0.55)" }}
              >
                <img src={getHabitatAssetUrl(eco.id)} alt="" className="h-full w-full object-cover" />
              </span>
              <span
                className={`mt-1.5 text-[0.72rem] leading-[1.15] transition-colors ${
                  selected ? "font-bold text-white" : "font-medium text-[#F2F0E6]/80 group-hover:text-white"
                }`}
              >
                {eco.title}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
