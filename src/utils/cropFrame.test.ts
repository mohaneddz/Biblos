import { describe, expect, it } from "vitest";
import { FULL_FRAME, framePixels, moveFrame, resizeFrame, SMALLEST_SIDE } from "./cropFrame";

const frame = { x: 0.2, y: 0.3, width: 0.4, height: 0.4 };

describe("moveFrame", () => {
  it("stops at the edges of the photo without changing size", () => {
    expect(moveFrame(frame, -1, 1)).toEqual({ x: 0, y: 0.6, width: 0.4, height: 0.4 });
  });
});

describe("resizeFrame", () => {
  it("moves only the dragged edges and keeps the opposite ones still", () => {
    const next = resizeFrame(frame, { horizontal: -1, vertical: 1 }, 0.1, 0.1);
    expect(next.x).toBeCloseTo(0.3);
    expect(next.x + next.width).toBeCloseTo(0.6);
    expect(next.y).toBe(0.3);
    expect(next.height).toBeCloseTo(0.5);
  });

  it("neither leaves the photo nor folds over itself", () => {
    const outward = resizeFrame(frame, { horizontal: 1, vertical: -1 }, 5, -5);
    expect(outward.x + outward.width).toBeCloseTo(1);
    expect(outward.y).toBe(0);
    const inward = resizeFrame(frame, { horizontal: -1, vertical: -1 }, 5, 5);
    expect(inward.width).toBeCloseTo(SMALLEST_SIDE);
    expect(inward.y + inward.height).toBeCloseTo(0.7);
  });
});

describe("framePixels", () => {
  it("covers the whole photo by default and stays inside it when rounding", () => {
    expect(framePixels(FULL_FRAME, 501, 333)).toEqual({ left: 0, top: 0, width: 501, height: 333 });
    const edge = framePixels({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 }, 501, 333);
    expect(edge.left + edge.width).toBeLessThanOrEqual(501);
    expect(edge.top + edge.height).toBeLessThanOrEqual(333);
  });
});
