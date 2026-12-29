import type { Animal } from "../types/animal";
import { knownList, knownText } from "./measures";

const PARTS: [string, (animal: Animal) => unknown][] = [
  ["name", (a) => [a.commonName, a.scientificName]],
  ["description", (a) => [a.shortDescription, a.detailedDescription]],
  ["field notes", (a) => a.coolFacts],
  ["classification", (a) => Object.values(a.classification).map(knownText)],
  ["habitat", (a) => knownList(a.habitat)],
  ["way of life", (a) => [knownText(a.diet), knownText(a.activityPattern)]],
  ["range", (a) => knownList(a.continents)],
  ["status", (a) => knownText(a.conservationStatus)],
  [
    "measurements",
    (a) => [a.weightKg, a.averageLifespanYears, a.topSpeedKmh, a.size.lengthCm, a.size.heightCm, a.size.wingspanCm].map((value) => value ?? null),
  ],
  ["photographs", (a) => [a.heroImage ?? null, a.images]],
];

/** The visible parts of a species record that differ between two versions of it. */
export function changedParts(before: Animal | null, after: Animal): string[] {
  if (!before) return [];
  return PARTS.filter(([, read]) => JSON.stringify(read(before)) !== JSON.stringify(read(after))).map(([label]) => label);
}
