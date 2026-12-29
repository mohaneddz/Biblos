import type { ShownCutout } from "../../hooks/useCutout";
import { creditLine } from "../../services/specimenCutoutService";

export function CutoutCredits({ cutouts, className = "" }: { cutouts: (ShownCutout | null)[]; className?: string }) {
  const lines = [...new Set(cutouts.flatMap((cutout) => (cutout ? [creditLine(cutout.photo)] : [])))];
  if (lines.length === 0) return null;
  return <p className={`text-[0.76rem] leading-relaxed ${className}`}>Cut from photos by {lines.join("; ")}. Backgrounds removed.</p>;
}
