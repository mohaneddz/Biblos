import { useMemo } from "react";
import { FLORA_HEIGHT, FLORA_WIDTH, soilPath } from "../../utils/flora";

type SoilEdgeProps = {
  color: string;
  seed: number;
  /** Which way the ground lies from this edge. */
  toward: "above" | "below";
  className?: string;
};

/** The uneven line where coloured ground meets paper. */
export function SoilEdge({ color, seed, toward, className = "h-10" }: SoilEdgeProps) {
  const d = useMemo(() => soilPath(seed, 44), [seed]);
  return (
    <svg
      viewBox={`0 ${FLORA_HEIGHT - 48} ${FLORA_WIDTH} 48`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none block w-full transition-colors duration-1000 ${toward === "above" ? "-mt-px -scale-y-100" : "-mb-px"} ${className}`}
      style={{ color }}
    >
      <path d={d} fill="currentColor" />
    </svg>
  );
}
