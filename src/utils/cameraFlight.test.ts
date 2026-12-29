import { describe, expect, it } from "vitest";
import { cameraFlight } from "./cameraFlight";

describe("cameraFlight", () => {
  const from = { cx: 0, cy: 0, width: 400 };

  it("starts and ends exactly on the two framings", () => {
    const to = { cx: 900, cy: -300, width: 600 };
    const flight = cameraFlight(from, to);
    const start = flight.at(0);

    expect(start.cx).toBeCloseTo(0);
    expect(start.width).toBeCloseTo(400);
    expect(flight.at(0.999999).cx).toBeCloseTo(900, 0);
    expect(flight.at(0.999999).width).toBeCloseTo(600, 0);
    expect(flight.at(1)).toEqual(to);
  });

  it("pulls back in the middle of a long journey", () => {
    const flight = cameraFlight(from, { cx: 3000, cy: 0, width: 400 });
    expect(flight.at(0.5).width).toBeGreaterThan(1000);
  });

  it("zooms straight in when the centre does not move", () => {
    const flight = cameraFlight(from, { cx: 0, cy: 0, width: 100 });
    const middle = flight.at(0.5);

    expect(middle.cx).toBe(0);
    expect(middle.width).toBeCloseTo(200);
  });

  it("stays finite when there is nowhere to go", () => {
    const middle = cameraFlight(from, from).at(0.5);
    expect(Object.values(middle).every(Number.isFinite)).toBe(true);
  });
});
