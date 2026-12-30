import { describe, expect, it } from "vitest";
import { splatBounds } from "./splatBounds";

describe("splatBounds", () => {
  it("measures the animal and ignores haze and strays", () => {
    const bounds = splatBounds(10_100);
    for (let i = 0; i < 10_000; i += 1) bounds.add((i % 100) / 100, i / 10_000, 0.5, 0.9);
    for (let i = 0; i < 5; i += 1) bounds.add(0, -40, 0, 1);
    for (let i = 0; i < 95; i += 1) bounds.add(30, 30, 30, 0.05);
    const { min, max } = bounds.measure()!;
    expect(min[0]).toBeCloseTo(0);
    expect(max[0]).toBeCloseTo(0.99);
    expect(min[1]).toBeGreaterThanOrEqual(0);
    expect(min[1]).toBeLessThan(0.01);
    expect(max[1]).toBeGreaterThan(0.98);
    expect(max[2]).toBeCloseTo(0.5);
  });

  it("has nothing to say about pure haze", () => {
    const bounds = splatBounds(1);
    bounds.add(1, 2, 3, 0.01);
    expect(bounds.measure()).toBeNull();
  });
});
