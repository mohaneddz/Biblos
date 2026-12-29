import type { Animal } from "../types/animal";

export type MediaDescription = { title: string; description?: string; categories?: string };

/** Pictures about an animal that do not show it. */
const NOT_THE_ANIMAL = [
  "diagram", "cladogram", "phylogeny", "chart", "graph", "distribution", "map", "maps", "rangemap", "range map", "scale bar",
  "size comparison", "silhouette", "stamp", "stamps", "coin", "coins", "logo", "icon", "flag", "coat of arms", "book", "page",
  "finite element", "signature", "sculpture", "statue", "toy", "toys",
];

/** Words Commons files such pictures under, for those whose title does not say so. */
const NOT_THE_ANIMAL_CATEGORIES = ["map", "maps", "poster", "posters", "circus", "circuses", "stamps", "in art", "in heraldry", "logos", "diagrams"];

/** Dead or prepared animals. For an extinct species these are often the only photographs that exist. */
const REMAINS = [
  "skeleton", "skeletons", "skeletal", "skull", "skulls", "cranium", "fossil", "fossils", "bone", "bones", "vertebra", "tooth", "teeth",
  "molar", "molaire", "mandible", "jawbone", "footprint", "trackway", "mounted", "museum", "specimen", "holotype", "paratype", "lectotype", "syntype", "slab",
  "x ray", "xray", "ct scan", "preserved", "ethanol", "pinned", "taxidermy", "stuffed", "roadkill", "carcass", "dissection", "anatomy",
];

const WHOLE_REMAINS = ["skeleton", "skeletons", "skull", "skulls", "cranium", "mounted"];
const FRAGMENTS = ["tooth", "teeth", "molar", "molaire", "bone", "vertebra", "slab", "footprint", "egg", "eggs"];

const LIFE_RECONSTRUCTIONS = [
  "restoration", "restorations", "reconstruction", "reconstructions", "life restoration", "paleoart", "palaeoart", "model", "modell",
  "nobu tamura", "dmitry bogdanov", "fred wierum", "funkmonk", "durbed", "nt", "db", "bw",
];

/** Lowercase words separated and surrounded by single spaces, so " cast " never matches "castle". */
function wordsOf(text: string): string {
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    // A bare percent sign in a caption is not an escape.
  }
  return ` ${decoded.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
}

const mentions = (words: string, terms: string[]) => terms.some((term) => words.includes(` ${term} `));

/** "Equus quagga Boddaert, 1785" → "Equus quagga". */
export function canonicalBinomial(scientificName: string): string {
  const match = scientificName.match(/^([A-Z][a-z]+(?:\s+[a-z][a-z-]+)?)/);
  return match ? match[1] : scientificName;
}

export const isExtinctAnimal = (animal: Animal) => Boolean(animal.isExtinct) || animal.conservationStatus === "Extinct";

/**
 * The name whose pictures all belong to this record. Fossil animals are mostly known, and filed, by genus,
 * so a record called "Platybelodon" searches the genus. "Lion" must not widen to every Panthera.
 */
export function searchTaxonOf(animal: Animal): string {
  const binomial = canonicalBinomial(animal.scientificName);
  const [genus] = binomial.split(" ");
  return isExtinctAnimal(animal) && wordsOf(animal.commonName).includes(` ${genus.toLowerCase()} `) ? genus : binomial;
}

export function isRejectedMedia({ title, description = "", categories = "" }: MediaDescription, extinct: boolean): boolean {
  if (/\.(svg|pdf|djvu|tiff?|og[gv]|webm|gif)$/i.test(title.split("?")[0])) return true;
  const words = wordsOf(title);
  if (mentions(words, NOT_THE_ANIMAL) || mentions(wordsOf(categories), NOT_THE_ANIMAL_CATEGORIES)) return true;
  return !extinct && mentions(words + wordsOf(description), REMAINS);
}

export function showsLifeReconstruction({ title, description = "", categories = "" }: MediaDescription): boolean {
  return mentions(wordsOf(title) + wordsOf(description) + wordsOf(categories), LIFE_RECONSTRUCTIONS);
}

/** Whether the file itself names the animal. A category search also returns files that merely share a parent category. */
export function namesAnimal(media: MediaDescription, animal: Animal): boolean {
  const names = [canonicalBinomial(animal.scientificName), searchTaxonOf(animal), animal.commonName].map((name) => wordsOf(name).trim()).filter(Boolean);
  return mentions(wordsOf(media.title) + wordsOf(media.description ?? "") + wordsOf(media.categories ?? ""), names);
}

/** Higher first: the animal as it looked in life, then whole skeletons, then loose pieces. */
export function mediaScore(media: MediaDescription, animal: Animal): number {
  const title = wordsOf(media.title);
  let score = namesAnimal({ title: media.title }, animal) ? 2 : 0;
  if (!isExtinctAnimal(animal)) return score;
  if (showsLifeReconstruction(media)) score += namesAnimal({ ...media, categories: "" }, animal) ? 4 : 0;
  if (mentions(title, FRAGMENTS)) score -= 3;
  else if (mentions(title, WHOLE_REMAINS)) score += 1;
  return score;
}
