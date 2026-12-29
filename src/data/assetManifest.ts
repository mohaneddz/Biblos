export type AssetCategory =
  | "botanical-ornament"
  | "fossil-ornament"
  | "microscopic-ornament"
  | "paleoart-scene"
  | "editorial-photograph";

export type AssetRole =
  | "margin-accent"
  | "hero-backdrop"
  | "section-illustration"
  | "species-cover"
  | "habitat-cover";

export type AssetManifestEntry = {
  assetId: string;
  speciesId?: string;
  taxonId?: string;
  category: AssetCategory;
  role: AssetRole;
  filepath: string;
  license: string;
  attribution: string;
  isEvidentiary: boolean;
  alphaAvailable: boolean;
  supportedPlacement: Array<"left-margin" | "right-margin" | "corner" | "full-bleed" | "card">;
  themeCompatibility: "both" | "light" | "dark";
  qualityStatus: "verified" | "pilot";
  fallback: string;
  altText: string;
};

export const ASSET_MANIFEST_VERSION = "1.0.0";

export const EDITORIAL_ASSETS: Record<string, AssetManifestEntry> = {
  leafSkeleton: {
    assetId: "ed-leaf-skeleton",
    category: "botanical-ornament",
    role: "margin-accent",
    filepath: "/images/editorial/leaf-skeleton.webp",
    license: "Original project artwork (CC0 / project-owned)",
    attribution: "Biblos Zoes Living Systems Editorial Pilot",
    isEvidentiary: false,
    alphaAvailable: true,
    supportedPlacement: ["left-margin", "right-margin", "corner"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "none",
    altText: "",
  },
  fernFrond: {
    assetId: "ed-fern-frond",
    category: "botanical-ornament",
    role: "margin-accent",
    filepath: "/images/editorial/fern-frond.webp",
    license: "Original project artwork (CC0 / project-owned)",
    attribution: "Biblos Zoes Living Systems Editorial Pilot",
    isEvidentiary: false,
    alphaAvailable: true,
    supportedPlacement: ["left-margin", "right-margin", "corner"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "none",
    altText: "",
  },
  ammoniteEtching: {
    assetId: "ed-ammonite-etching",
    category: "fossil-ornament",
    role: "margin-accent",
    filepath: "/images/editorial/ammonite-etching.webp",
    license: "Original project artwork (CC0 / project-owned)",
    attribution: "Biblos Zoes Field Atlas Engraving Pilot",
    isEvidentiary: false,
    alphaAvailable: true,
    supportedPlacement: ["right-margin", "corner"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "none",
    altText: "",
  },
  diatomCells: {
    assetId: "ed-diatom-cells",
    category: "microscopic-ornament",
    role: "margin-accent",
    filepath: "/images/editorial/diatom-cells.webp",
    license: "Original project artwork (CC0 / project-owned)",
    attribution: "Biblos Zoes Living Systems Editorial Pilot",
    isEvidentiary: false,
    alphaAvailable: true,
    supportedPlacement: ["left-margin", "corner"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "none",
    altText: "",
  },
  botanicalBranch: {
    assetId: "ed-botanical-branch",
    category: "botanical-ornament",
    role: "margin-accent",
    filepath: "/images/editorial/botanical-branch.webp",
    license: "Original project artwork (CC0 / project-owned)",
    attribution: "Biblos Zoes Field Atlas Editorial Pilot",
    isEvidentiary: false,
    alphaAvailable: true,
    supportedPlacement: ["left-margin", "corner"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "none",
    altText: "",
  },
  deepTimeMesozoic: {
    assetId: "ed-deeptime-mesozoic",
    category: "paleoart-scene",
    role: "section-illustration",
    filepath: "/images/editorial/deeptime-mesozoic.webp",
    license: "Original artistic reconstruction (non-evidentiary)",
    attribution: "Biblos Zoes — Artistic Late Jurassic paleoart reconstruction",
    isEvidentiary: false,
    alphaAvailable: false,
    supportedPlacement: ["full-bleed", "card"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "/images/home/explore-tree-of-life.jpg",
    altText: "Artistic reconstruction of a Late Jurassic conifer forest and coastal lagoon",
  },
};

export const LOCAL_PHOTO_MANIFEST: AssetManifestEntry[] = [
  {
    assetId: "photo-african-lion",
    speciesId: "african-lion",
    category: "editorial-photograph",
    role: "hero-backdrop",
    filepath: "/images/home/hero-african-lion.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated wildlife photography",
    isEvidentiary: true,
    alphaAvailable: false,
    supportedPlacement: ["full-bleed", "card"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "/images/home/species-snow-leopard.jpg",
    altText: "African lion (Panthera leo) in profile amidst greenery",
  },
  {
    assetId: "photo-giant-pacific-octopus",
    speciesId: "giant-pacific-octopus",
    category: "editorial-photograph",
    role: "species-cover",
    filepath: "/images/home/species-giant-pacific-octopus.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated marine photography",
    isEvidentiary: true,
    alphaAvailable: false,
    supportedPlacement: ["full-bleed", "card"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "/images/home/ecosystem-coral-reef.jpg",
    altText: "Giant Pacific octopus (Enteroctopus dofleini) underwater",
  },
  {
    assetId: "photo-snow-leopard",
    speciesId: "snow-leopard",
    category: "editorial-photograph",
    role: "species-cover",
    filepath: "/images/home/species-snow-leopard.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated wildlife photography",
    isEvidentiary: true,
    alphaAvailable: false,
    supportedPlacement: ["full-bleed", "card"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "/images/home/hero-african-lion.jpg",
    altText: "Snow leopard (Panthera uncia) portrait",
  },
  {
    assetId: "photo-bald-eagle",
    speciesId: "bald-eagle",
    category: "editorial-photograph",
    role: "species-cover",
    filepath: "/images/home/species-bald-eagle.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated avian photography",
    isEvidentiary: true,
    alphaAvailable: false,
    supportedPlacement: ["full-bleed", "card"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "/images/home/hero-african-lion.jpg",
    altText: "Bald eagle (Haliaeetus leucocephalus) close-up",
  },
  {
    assetId: "photo-blue-whale",
    speciesId: "blue-whale",
    category: "editorial-photograph",
    role: "species-cover",
    filepath: "/images/home/species-blue-whale.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated marine photography",
    isEvidentiary: true,
    alphaAvailable: false,
    supportedPlacement: ["full-bleed", "card"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "/images/home/ecosystem-coral-reef.jpg",
    altText: "Blue whale (Balaenoptera musculus) fluke diving in open ocean",
  },
  {
    assetId: "photo-red-panda",
    speciesId: "red-panda",
    category: "editorial-photograph",
    role: "species-cover",
    filepath: "/images/home/animal-red-panda.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated wildlife photography",
    isEvidentiary: true,
    alphaAvailable: false,
    supportedPlacement: ["full-bleed", "card"],
    themeCompatibility: "both",
    qualityStatus: "verified",
    fallback: "/images/home/hero-african-lion.jpg",
    altText: "Red panda (Ailurus fulgens) perched on a bamboo branch",
  },
];

/**
 * Context-aware decorative ornament selector by biological realm or habitat.
 * Strictly non-evidentiary editorial framing; never implies scientific association.
 */
export function selectContextualOrnament(context: {
  realm?: string;
  isExtinct?: boolean;
  habitat?: string[];
}): AssetManifestEntry {
  if (context.isExtinct) {
    return EDITORIAL_ASSETS.ammoniteEtching;
  }
  const realm = (context.realm ?? "").toLowerCase();
  if (realm.includes("micro")) {
    return EDITORIAL_ASSETS.diatomCells;
  }
  if (realm.includes("plant")) {
    return EDITORIAL_ASSETS.fernFrond;
  }
  if (realm.includes("fungi")) {
    return EDITORIAL_ASSETS.leafSkeleton;
  }
  const habitats = (context.habitat ?? []).join(" ").toLowerCase();
  if (habitats.includes("rainforest") || habitats.includes("forest") || habitats.includes("woodland")) {
    return EDITORIAL_ASSETS.botanicalBranch;
  }
  return EDITORIAL_ASSETS.leafSkeleton;
}
