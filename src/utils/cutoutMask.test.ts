import { describe, expect, it } from "vitest";
import { judgeMask } from "./cutoutMask";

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

  it("notices a second animal and drops specks", () => {
    expect(judgeMask(drawn([5, 30, 30, 30], [60, 30, 30, 25]), SIZE).issues).toEqual(["several"]);
    const specked = judgeMask(drawn([20, 30, 50, 30], [90, 90, 3, 3]), SIZE);
    expect(specked.issues).toEqual([]);
    expect(specked.mask[91 * SIZE + 91]).toBe(0);
  });

  it("notices uncertain edges", () => {
    expect(judgeMask(drawn([20, 20, 60, 60, 0.6], [35, 35, 20, 20]), SIZE).issues).toEqual(["soft"]);
  });
});
