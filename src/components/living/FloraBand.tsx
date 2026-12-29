import { memo, useMemo } from "react";
import { FLORA_HEIGHT, FLORA_WIDTH, growFlora, type FloraKind } from "../../utils/flora";

type FloraBandProps = {
  kind: FloraKind;
  seed: number;
  /** Colour of the front row. Match it to whatever the plants grow out of. */
  ground: string;
  haze: string;
  className?: string;
};

function FloraRow({ kind, seed, color, className }: { kind: FloraKind; seed: number; color: string; className: string }) {
  const { fills, strokes } = useMemo(() => {
    const all = growFlora(kind, seed);
    return {
      fills: all.filter((s) => !s.width).map((s) => s.d).join(""),
      strokes: all.filter((s) => s.width),
    };
  }, [kind, seed]);

  return (
    <svg
      viewBox={`0 0 ${FLORA_WIDTH} ${FLORA_HEIGHT}`}
      preserveAspectRatio="xMidYMax slice"
      className={className}
      style={{ color }}
      fill="currentColor"
    >
      {fills && <path d={fills} />}
      {strokes.map((stroke, i) => (
        <path key={i} d={stroke.d} fill="none" stroke="currentColor" strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** Two rows of silhouetted plants rising from the bottom edge of the parent. */
export const FloraBand = memo(function FloraBand({ kind, seed, ground, haze, className = "h-40" }: FloraBandProps) {
  return (
    <div key={`${kind}-${seed}`} aria-hidden="true" className={`flora-band pointer-events-none absolute inset-x-0 bottom-0 select-none ${className}`}>
      <FloraRow kind={kind} seed={seed + 100} color={haze} className="flora-row flora-row-back" />
      <FloraRow kind={kind} seed={seed} color={ground} className="flora-row flora-row-front" />
    </div>
  );
});
