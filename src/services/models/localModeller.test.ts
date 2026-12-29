import { describe, expect, it } from "vitest";
import { DEFAULT_LOCAL_CHOICES, DETAIL_LEVELS, frontFromYaw, splatFileBytes } from "./localModeller";

describe("DETAIL_LEVELS", () => {
  it("stays within what Idol can build, in whole anchors of 32 splats", () => {
    expect(DETAIL_LEVELS[0]).toBe(32_768);
    expect(DETAIL_LEVELS[DETAIL_LEVELS.length - 1]).toBe(1_048_576);
    expect(DETAIL_LEVELS.every((splats) => splats % 32 === 0)).toBe(true);
    expect(DETAIL_LEVELS).toContain(DEFAULT_LOCAL_CHOICES.splats);
  });

  it("sizes a file by its splats", () => {
    expect(splatFileBytes(1_048_576)).toBe(71_303_168);
  });
});

describe("frontFromYaw", () => {
  it("turns Idol's yaw into the viewer's, always within one turn", () => {
    expect(frontFromYaw(0)).toBe(180);
    expect(frontFromYaw(180)).toBe(0);
    expect(frontFromYaw(-90)).toBe(270);
    expect(frontFromYaw(90)).toBe(90);
  });
});
