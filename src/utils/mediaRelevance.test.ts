import { describe, expect, it } from "vitest";
import { animals } from "../data/animals";
import type { Animal } from "../types/animal";
import { isRejectedMedia, mediaScore, namesAnimal, searchTaxonOf } from "./mediaRelevance";

const platybelodon: Animal = { ...animals[0], commonName: "Platybelodon", scientificName: "Platybelodon grangeri", conservationStatus: "Extinct" };
const lion: Animal = { ...animals[0], commonName: "Lion", scientificName: "Panthera leo (Linnaeus, 1758)", conservationStatus: "Vulnerable", isExtinct: false };

describe("isRejectedMedia", () => {
  it("matches whole words, not fragments of others", () => {
    expect(isRejectedMedia({ title: "File:Lion near castle.jpg", description: "A photograph taken at Mount Kenya, mountain habitat" }, false)).toBe(false);
  });

  it("keeps skeletons only for extinct animals", () => {
    const skeleton = { title: "File:Platybelodon_skeleton.jpg", description: "In a museum" };
    expect(isRejectedMedia(skeleton, true)).toBe(false);
    expect(isRejectedMedia(skeleton, false)).toBe(true);
  });

  it("drops stamps, maps and vector files for every animal", () => {
    for (const title of ["File:Stamp of Abkhazia - Platybelodon.jpeg", "File:Lion_distribution_map.png", "File:Lion.svg"]) {
      expect(isRejectedMedia({ title }, true)).toBe(true);
    }
  });
});

it("uses the categories to spot a map or poster whose title does not say so", () => {
  expect(isRejectedMedia({ title: "File:Panthera spelaea 2.png", categories: "Maps of Pleistocene mammals" }, false)).toBe(true);
  expect(isRejectedMedia({ title: "File:Lion tamer.jpg", categories: "Circus posters in the United States" }, false)).toBe(true);
});

describe("searchTaxonOf", () => {
  it("widens to the genus only for an extinct animal known by it", () => {
    expect(searchTaxonOf(platybelodon)).toBe("Platybelodon");
    expect(searchTaxonOf(lion)).toBe("Panthera leo");
    expect(searchTaxonOf({ ...platybelodon, commonName: "Dire wolf", scientificName: "Canis dirus" })).toBe("Canis dirus");
  });
});

describe("ranking", () => {
  it("recognises a file by its categories and refuses an unrelated one", () => {
    expect(namesAnimal({ title: "File:IMG 12.jpg", categories: "Platybelodon grangeri fossils|CC-Zero" }, platybelodon)).toBe(true);
    expect(namesAnimal({ title: "File:Gomphotherium NT small.jpg", categories: "Gomphotherium" }, platybelodon)).toBe(false);
  });

  it("puts life reconstructions before skeletons and skeletons before loose teeth", () => {
    const scores = ["File:Platybelodon NT small.jpg", "File:Platybelodon skeleton.jpg", "File:Molaire de Platybelodon.jpg"].map((title) => mediaScore({ title }, platybelodon));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(scores).size).toBe(3);
  });
});
