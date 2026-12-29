import { describe, expect, it } from "vitest";
import { edgeRise, FLORA_HEIGHT, growFlora, growStencils, TALLEST, type FloraKind } from "./flora";

const KINDS = Object.keys(TALLEST) as FloraKind[];
const SEEDS = [1, 5, 8, 14, 15, 21, 61, 77, 90];

/** Every coordinate of the absolute path commands the growers use. */
function points(d: string): [number, number][] {
  if (/[a-z]/.test(d)) return [];
  return [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
}

describe("flora", () => {
  it.each(KINDS)("keeps %s under the height the band allows", (kind) => {
    for (const seed of SEEDS) {
      for (const width of [900, 4000, 9000]) {
        const top = Math.min(...growFlora(kind, seed, width, 0.5).flatMap(({ d }) => points(d).map(([, y]) => y)), FLORA_HEIGHT);
        expect(FLORA_HEIGHT - top).toBeLessThanOrEqual(TALLEST[kind]);
      }
    }
  });

  it.each(KINDS)("keeps %s low on the left, under the text", (kind) => {
    const width = 5000;
    const low = 0.34;
    const allowed = TALLEST[kind] * edgeRise(0, width, low) + 1;
    for (const seed of SEEDS) {
      const left = growFlora(kind, seed, width, low).flatMap(({ d }) => points(d).filter(([x]) => x > 0 && x < width * 0.4));
      for (const [, y] of left) expect(FLORA_HEIGHT - y).toBeLessThanOrEqual(allowed);
    }
  });

  it.each(["ferns", "coral"] as const)("draws %s cutouts at the proportions of their image", (kind) => {
    const ratios = new Set(growStencils(kind, 21, 1600, 100).map(({ width, height }) => (width / height).toFixed(2)));
    expect([...ratios].every((ratio) => ["1.15", "1.50", "1.04"].includes(ratio))).toBe(true);
  });
});
