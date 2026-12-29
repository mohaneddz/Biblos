import type { Animal } from "../types/animal";
import type { FloraKind } from "./flora";
import { isLatinText } from "../services/gbifService";

export type LineageShape =
  | "mammal"
  | "bird"
  | "reptile"
  | "amphibian"
  | "fish"
  | "insect"
  | "crustacean"
  | "shell"
  | "star"
  | "leaf"
  | "fungus"
  | "microbe"
  | "fossil";

export type Lineage = {
  shape: LineageShape;
  /** Plural, reader-facing name of the group. */
  label: string;
  /** Backing colour that peeks out from behind the photograph. */
  tint: string;
  engraving: string;
  /** Cutout that slides out from behind the frame. */
  sprig: string;
  /** What grows along the foot of a page about this group. */
  flora: FloraKind;
};

const LINEAGES: Record<LineageShape, Omit<Lineage, "shape">> = {
  mammal: { label: "Mammals", tint: "#C98B5E", engraving: "engraving/feline_skull", sprig: "botanical/wildflowers", flora: "grass" },
  bird: { label: "Birds", tint: "#6E94A8", engraving: "engraving/feather", sprig: "botanical/olive", flora: "reeds" },
  reptile: { label: "Reptiles", tint: "#8C9A4E", engraving: "engraving/lizard", sprig: "botanical/succulent", flora: "dunes" },
  amphibian: { label: "Amphibians", tint: "#5F9C77", engraving: "engraving/fern", sprig: "botanical/monstera", flora: "ferns" },
  fish: { label: "Swimmers", tint: "#4F8596", engraving: "engraving/fish_skeleton", sprig: "specimen/sea_star", flora: "kelp" },
  insect: { label: "Insects", tint: "#C7A04A", engraving: "engraving/beetle", sprig: "specimen/flowering_sprig", flora: "grass" },
  crustacean: { label: "Armoured arthropods", tint: "#B9624B", engraving: "engraving/dragonfly", sprig: "specimen/sea_urchin", flora: "seagrass" },
  shell: { label: "Molluscs", tint: "#B98C76", engraving: "engraving/spiral_shell", sprig: "specimen/nautilus", flora: "seagrass" },
  star: { label: "Reef builders", tint: "#C77362", engraving: "engraving/coral", sprig: "specimen/sea_star", flora: "coral" },
  leaf: { label: "Plants", tint: "#7F9F62", engraving: "engraving/leaf_veins", sprig: "botanical/fern", flora: "ferns" },
  fungus: { label: "Fungi", tint: "#B77B52", engraving: "engraving/mushrooms", sprig: "botanical/moss", flora: "ferns" },
  microbe: { label: "Microscopic life", tint: "#7FA3A0", engraving: "engraving/radiolarian", sprig: "specimen/radiolarian", flora: "swell" },
  fossil: { label: "Extinct life", tint: "#A48B66", engraving: "engraving/ammonite", sprig: "fossil/fern_imprint", flora: "crags" },
};

const CLASS_SHAPES: Record<string, LineageShape> = {
  mammalia: "mammal",
  aves: "bird",
  reptilia: "reptile",
  squamata: "reptile",
  testudines: "reptile",
  crocodylia: "reptile",
  crocodilia: "reptile",
  sphenodontia: "reptile",
  amphibia: "amphibian",
  actinopterygii: "fish",
  actinopteri: "fish",
  teleostei: "fish",
  elasmobranchii: "fish",
  chondrichthyes: "fish",
  holocephali: "fish",
  sarcopterygii: "fish",
  coelacanthi: "fish",
  dipneusti: "fish",
  myxini: "fish",
  petromyzontida: "fish",
  petromyzonti: "fish",
  insecta: "insect",
  arachnida: "crustacean",
  merostomata: "crustacean",
  malacostraca: "crustacean",
  branchiopoda: "crustacean",
  copepoda: "crustacean",
  cephalopoda: "shell",
  gastropoda: "shell",
  bivalvia: "shell",
};

const PHYLUM_SHAPES: Record<string, LineageShape> = {
  chordata: "fish",
  mollusca: "shell",
  arthropoda: "crustacean",
  cnidaria: "star",
  echinodermata: "star",
  porifera: "star",
  ctenophora: "star",
};

const KINGDOM_SHAPES: Record<string, LineageShape> = {
  plantae: "leaf",
  fungi: "fungus",
  bacteria: "microbe",
  archaea: "microbe",
  chromista: "microbe",
  protozoa: "microbe",
  protista: "microbe",
};

/** Mammals that live as swimmers read better in the fish silhouette than one with ears. */
const SWIMMING_MAMMALS =
  /cetacea|sirenia|delphinidae|balaenopteridae|balaenidae|phocoenidae|physeteridae|monodontidae|ziphiidae|eschrichtiidae|trichechidae|dugongidae/i;

type LineageSource = Pick<Animal, "classification" | "isExtinct" | "realm" | "geologicalEra">;

export function lineageShapeOf(
  animal: LineageSource,
): LineageShape {
  const { kingdom, phylum, className, order, family } = animal.classification ?? {};
  const key = (value?: string) => (value ?? "").trim().toLowerCase();

  if (key(animal.realm ?? "") === "prehistoric" || (animal.isExtinct && key(animal.geologicalEra ?? ""))) return "fossil";

  // Kingdom first: a few plants are indexed with an animal class.
  const kingdomShape = KINGDOM_SHAPES[key(kingdom)];
  if (kingdomShape) return kingdomShape;

  const classShape = CLASS_SHAPES[key(className)];
  if (classShape === "mammal" && SWIMMING_MAMMALS.test(`${order} ${family}`)) return "fish";
  if (classShape) return classShape;

  return PHYLUM_SHAPES[key(phylum)] ?? (animal.isExtinct ? "fossil" : "mammal");
}

export function lineageOf(animal: LineageSource): Lineage {
  const shape = lineageShapeOf(animal);
  return { shape, ...LINEAGES[shape] };
}

export function lineageByShape(shape: LineageShape): Lineage {
  return { shape, ...LINEAGES[shape] };
}

/** Silhouette for a taxon page, where only the clade name is known. */
export function lineageShapeForTaxon(name: string): LineageShape | null {
  const key = name.trim().toLowerCase();
  return (
    CLASS_SHAPES[key] ??
    PHYLUM_SHAPES[key] ??
    KINGDOM_SHAPES[key] ??
    null
  );
}

/** Two-part Latin name without the author citation. Bundled records keep only the epithet in `species`. */
export function binomialOf(animal: Pick<Animal, "classification" | "scientificName">): string {
  const species = animal.classification?.species?.trim();
  return species && species.includes(" ") ? species : animal.scientificName;
}

/** Reader-facing name, falling back to Latin when the common name is in another script. */
export function displayNameOf(animal: Animal): string {
  return isLatinText(animal.commonName) ? animal.commonName : binomialOf(animal);
}
