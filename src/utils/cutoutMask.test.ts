import { describe, expect, it } from "vitest";
import { judgeMask, measureSilhouetteMetrics } from "./cutoutMask";

const SIZE = 100;

function drawn(...boxes: [left: number, top: number, width: number, height: number, value?: number][]) {
  const mask = new Float32Array(SIZE * SIZE);
  for (const [left, top, width, height, value = 1] of boxes) {
    for (let y = top; y < top + height; y += 1) mask.fill(value, y * SIZE + left, y * SIZE + left + width);
  }
  return mask;
}

describe("judgeMask", () => {
  it("accepts one animal standing clear of the edges", () => {
    expect(judgeMask(drawn([20, 30, 50, 30]), SIZE)).toMatchObject({ found: true, issues: [] });
  });

  it("finds nothing in an empty or a full frame", () => {
    expect(judgeMask(drawn(), SIZE).found).toBe(false);
    expect(judgeMask(drawn([0, 0, 100, 100]), SIZE).found).toBe(false);
  });

  it("notices an animal that runs out of the photo, but not one that brushes the edge", () => {
    expect(judgeMask(drawn([0, 30, 60, 30]), SIZE).issues).toEqual(["cropped"]);
    expect(judgeMask(drawn([20, 30, 50, 30], [40, 0, 3, 30]), SIZE).issues).toEqual([]);
  });

  it("notices a second animal and drops specks and distant background haze", () => {
    expect(judgeMask(drawn([5, 30, 30, 30], [60, 30, 30, 25]), SIZE).issues).toEqual(["several"]);
    const specked = judgeMask(drawn([20, 30, 50, 30], [90, 90, 3, 3], [5, 5, 10, 10, 0.3]), SIZE);
    expect(specked.issues).toEqual([]);
    expect(specked.mask[91 * SIZE + 91]).toBe(0);
    expect(specked.mask[8 * SIZE + 8]).toBe(0);
  });

  it("notices uncertain edges", () => {
    expect(judgeMask(drawn([20, 20, 60, 60, 0.6], [35, 35, 20, 20]), SIZE).issues).toEqual(["soft"]);
  });
});

describe("measureSilhouetteMetrics", () => {
  it("strips transparent padding and measures true diagonal body span", () => {
    const width = 200;
    const height = 200;
    const rgba = new Uint8ClampedArray(width * height * 4);
    // Draw a 10px-thick diagonal bar from (40, 40) to (140, 140) inside transparent padding.
    for (let y = 40; y <= 140; y += 1) {
      for (let x = 40; x <= 140; x += 1) {
        if (Math.abs(x - y) <= 5) {
          rgba[(y * width + x) * 4 + 3] = 255;
        }
      }
    }
    const metrics = measureSilhouetteMetrics(rgba, width, height);
    expect(metrics.contentLeft).toBe(40);
    expect(metrics.contentTop).toBe(40);
    expect(metrics.contentWidth).toBe(101);
    expect(metrics.contentHeight).toBe(101);
    // Diagonal length of a 100x100 bar is ~141px, much longer than its 101px box side.
    expect(metrics.majorSpanPx).toBeGreaterThan(135);
    expect(metrics.majorSpanPx).toBeLessThan(150);
  });
});
