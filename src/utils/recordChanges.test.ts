import { describe, expect, it } from "vitest";
import { animals } from "../data/animals";
import { changedParts } from "./recordChanges";

const lion = animals[0];

describe("changedParts", () => {
  it("reports nothing for an identical record or when there was no earlier one", () => {
    expect(changedParts(lion, structuredClone(lion))).toEqual([]);
    expect(changedParts(null, lion)).toEqual([]);
  });

  it("names each part that differs", () => {
    const next = { ...lion, detailedDescription: "Rewritten.", weightKg: 1, habitat: ["Somewhere new"] };
    expect(changedParts(lion, next)).toEqual(["description", "habitat", "measurements"]);
  });

  it("treats a missing value and Unknown as the same gap", () => {
    const missing = { ...lion, diet: "", habitat: [], weightKg: undefined };
    const unknown = { ...lion, diet: "Unknown", habitat: ["Unknown"], weightKg: null };
    expect(changedParts(missing, unknown)).toEqual([]);
  });
});
