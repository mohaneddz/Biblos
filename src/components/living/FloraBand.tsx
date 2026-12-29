import { memo, useMemo, type CSSProperties } from "react";
import { assetUrl } from "../../services/assetPackLoader";
import { FLORA_HEIGHT, FLORA_WIDTH, growFlora, growStencils, soilPath, type FloraKind } from "../../utils/flora";

type FloraBandProps = {
  kind: FloraKind;
  seed: number;
  /** Colour of the front row. Match it to whatever the plants grow out of. */
  ground: string;
  haze: string;
  className?: string;
  /** Height of the uneven ground line in px. */
  soil?: number;
  /** Shrinks the plants without shrinking the band. 1 is full height. */
  stature?: number;
};

type FloraRowProps = { kind: FloraKind; seed: number; color: string; className: string; soil: number };

function FloraRow({ kind, seed, color, className, soil }: FloraRowProps) {
  const { fills, strokes, stencils } = useMemo(() => {
    const all = growFlora(kind, seed);
    return {
      fills: [soilPath(seed, soil), ...all.filter((s) => !s.width).map((s) => s.d)].join(""),
      strokes: all.filter((s) => s.width),
      stencils: growStencils(kind, seed),
    };
  }, [kind, seed, soil]);

  return (
    <div className={className} style={{ color }}>
      <svg
        viewBox={`0 0 ${FLORA_WIDTH} ${FLORA_HEIGHT}`}
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full overflow-visible"
        fill="currentColor"
      >
        <path d={fills} />
        {strokes.map((stroke, i) => (
          <path key={i} d={stroke.d} fill="none" stroke="currentColor" strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      {stencils.map((stencil, i) => {
        const mask = `url(${assetUrl(stencil.asset)})`;
        const root = stencil.flip ? 100 - stencil.root : stencil.root;
        const style: CSSProperties = {
          left: `${stencil.x}%`,
          width: `${stencil.width}rem`,
          aspectRatio: stencil.ratio,
          marginLeft: `${(-root / 100) * stencil.width}rem`,
          transformOrigin: `${root}% 100%`,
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
export const FloraBand = memo(function FloraBand({ kind, seed, ground, haze, className = "h-40", soil = 26, stature = 1 }: FloraBandProps) {
  return (
    <div key={`${kind}-${seed}`} aria-hidden="true" className={`flora-band pointer-events-none absolute inset-x-0 bottom-0 select-none ${className}`} style={{ scale: `1 ${stature}`, transformOrigin: "50% 100%" }}>
      <FloraRow kind={kind} seed={seed + 100} color={haze} soil={soil * 1.7} className="flora-row flora-row-back" />
      <FloraRow kind={kind} seed={seed} color={ground} soil={soil} className="flora-row flora-row-front" />
    </div>
  );
});
