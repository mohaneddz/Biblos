import type { CSSProperties } from "react";
import { assetUrl } from "../../services/assetPackLoader";
import { AmbientParticles } from "../living/AmbientParticles";
import { FloraBand } from "../living/FloraBand";
import { SoilEdge } from "../living/SoilEdge";

/** Shared with `.trait-world` and `.trait-soil`, so each edge melts into the ground it belongs to. */
const FOREST = "#0B1A12";
const SOIL = "#17201A";

type Placed = { asset: string; style: CSSProperties };

const HANGING: Placed[] = [
  { asset: "botanical/palm", style: { right: "15%", top: "-3.5rem", width: "13rem", rotate: "118deg" } },
  { asset: "botanical/monstera", style: { right: "5%", top: "-2.5rem", width: "12rem", rotate: "14deg" } },
  { asset: "botanical/palm", style: { right: "-3.5rem", top: "-2rem", width: "16rem", rotate: "152deg" } },
];

/** Sparse under the thriving, crowded under the lost. */
const FOSSILS: Placed[] = [
  { asset: "fossil/bivalve_fossil", style: { left: "21%", bottom: "1.6rem", width: "5rem", rotate: "-16deg" } },
  { asset: "fossil/fern_imprint", style: { left: "43%", bottom: "2.6rem", width: "6.5rem", rotate: "22deg" } },
  { asset: "fossil/shark_tooth", style: { left: "60%", bottom: "1.2rem", width: "4.8rem", rotate: "-28deg" } },
  { asset: "fossil/crinoid_imprint", style: { left: "72%", bottom: "2.8rem", width: "7.5rem", rotate: "12deg" } },
  { asset: "fossil/vertebra", style: { left: "86%", bottom: "0.8rem", width: "8.5rem", rotate: "-14deg" } },
];

const fraction = (value: number) => value - Math.floor(value);

const STARS = Array.from({ length: 90 }, (_, i) => ({
  x: fraction(i * 0.754877) * 100,
  y: fraction(i * 0.569841) * 100,
  size: 1 + fraction(i * 0.381966) * 1.6,
  glow: 0.3 + fraction(i * 0.618034) * 0.6,
}));

const cutouts = (items: Placed[], className: string) =>
  items.map(({ asset, style }, i) => <img key={i} src={assetUrl(asset)} alt="" className={`absolute max-w-none ${className}`} style={style} />);

/** Looking out from under the canopy at a whole day, from sun to moon. */
export function SkyScenery() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-clip">
      <div className="trait-sun" />
      <div className="trait-night">
        {STARS.map(({ x, y, size, glow }, i) => (
          <span key={i} className="absolute rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, opacity: glow }} />
        ))}
        <AmbientParticles kind="fireflies" className="absolute inset-0" />
      </div>
      <svg viewBox="0 0 100 100" className="trait-moon">
        <path d="M62 6A46 46 0 1 0 94 68A38 38 0 0 1 62 6Z" fill="#F4EBD0" />
      </svg>
      <div className="absolute inset-x-0 top-0 hidden h-60 origin-top-right scale-[0.68] md:block 2xl:scale-100">{cutouts(HANGING, "trait-hanging")}</div>
      <SoilEdge color={FOREST} seed={17} toward="above" className="absolute inset-x-0 top-0 h-14" />
      <FloraBand kind="grass" seed={43} ground={SOIL} haze="#4A3B45" rise={130} low={0.7} />
    </div>
  );
}

/** Under the grass: roots first, then what the ground has kept. */
export function SoilScenery() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-clip">
      <div className="trait-strata stratum" />
      <img src={assetUrl("botanical/roots")} alt="" className="absolute -top-2 right-[8%] hidden w-44 opacity-60 md:block" />
      <img src={assetUrl("botanical/roots")} alt="" className="absolute -top-3 right-[23%] hidden w-28 -scale-x-100 opacity-40 md:block" />
      {cutouts(FOSSILS, "trait-fossil")}
    </div>
  );
}
