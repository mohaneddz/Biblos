import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { assetUrl } from "../../services/assetPackLoader";
import { FLORA_HEIGHT, growFlora, growStencils, soilPath, TALLEST, type FloraKind } from "../../utils/flora";

type FloraBandProps = {
  kind: FloraKind;
  seed: number;
  /** Colour of the front row. Match it to whatever the plants grow out of. */
  ground: string;
  haze: string;
  /** Height in px that no plant grows past. Leave at least this much room under text. */
  rise: number;
  /** Share of `rise` the plants keep on the left side of the band. */
  low?: number;
  /** Height of the uneven ground line in px. */
  soil?: number;
};

type FloraRowProps = { kind: FloraKind; seed: number; color: string; className: string; soil: number; rise: number; low: number; width: number };

/** Px between swells in the ground line. */
const SWELL = 150;
/** Bands are drawn to the next multiple of this, so dragging a window edge does not regrow them each frame. */
const WIDTH_STEP = 120;

function FloraRow({ kind, seed, color, className, soil, rise, low, width }: FloraRowProps) {
  const scale = rise / TALLEST[kind];
  const { fills, strokes, stencils } = useMemo(() => {
    const all = growFlora(kind, seed, width / scale, low);
    return {
      fills: [soilPath(seed, soil / scale, width / scale, SWELL / scale), ...all.filter((s) => !s.width).map((s) => s.d)].join(""),
      strokes: all.filter((s) => s.width),
      stencils: growStencils(kind, seed, width, rise, low),
    };
  }, [kind, seed, soil, rise, low, width, scale]);

  return (
    <div className={className} style={{ color }}>
      <svg
        viewBox={`0 ${FLORA_HEIGHT - TALLEST[kind]} ${width / scale} ${TALLEST[kind]}`}
        width={width}
        height={rise}
        className="absolute bottom-0 left-0 max-w-none overflow-visible"
        fill="currentColor"
      >
        <path d={fills} />
        {strokes.map((stroke, i) => (
          <path key={i} d={stroke.d} fill="none" stroke="currentColor" strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      {stencils.map((stencil, i) => {
        const mask = `url(${assetUrl(stencil.asset)})`;
        const rootX = stencil.flip ? 1 - stencil.root[0] : stencil.root[0];
        const style: CSSProperties = {
          left: stencil.x - rootX * stencil.width,
          bottom: soil * 0.25 - (1 - stencil.root[1]) * stencil.height,
          width: stencil.width,
          height: stencil.height,
          transformOrigin: `${rootX * 100}% ${stencil.root[1] * 100}%`,
          transform: `rotate(${stencil.rotate.toFixed(1)}deg) scaleX(${stencil.flip ? -1 : 1})`,
          maskImage: mask,
          WebkitMaskImage: mask,
        };
        return <span key={i} className="flora-stencil" style={style} />;
      })}
    </div>
  );
}

/** Two rows of silhouetted plants rising from the bottom edge of the parent. */
export const FloraBand = memo(function FloraBand({ kind, seed, ground, haze, rise, low = 0.32, soil = 16 }: FloraBandProps) {
  const bandRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const node = bandRef.current;
    if (!node) return;
    const measure = () => setWidth(Math.ceil(node.offsetWidth / WIDTH_STEP) * WIDTH_STEP);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [kind, seed]);

  return (
    <div ref={bandRef} key={`${kind}-${seed}`} aria-hidden="true" className="flora-band pointer-events-none absolute inset-x-0 bottom-0 select-none" style={{ height: rise, clipPath: "inset(-100vh 0 0 0)" }}>
      {width > 0 && (
        <>
          <FloraRow kind={kind} seed={seed + 100} color={haze} soil={soil * 1.4} rise={rise} low={low} width={width} className="flora-row flora-row-back" />
          <FloraRow kind={kind} seed={seed} color={ground} soil={soil} rise={rise} low={low} width={width} className="flora-row flora-row-front" />
        </>
      )}
    </div>
  );
});
