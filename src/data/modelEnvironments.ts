import type { Animal } from "../types/animal";

export type ModelEnvironmentId =
  | "studio"
  | "savannah"
  | "desert"
  | "rainforest"
  | "ocean"
  | "mountain"
  | "tundra"
  | "wetland";

export type ModelEnvironment = {
  id: ModelEnvironmentId;
  label: string;
  hdrUrl: string | null;
  swatch: string;
  sunColor: number;
  sunIntensity: number;
  envIntensity: number;
  bgBlur: number;
  bgIntensity: number;
  /** Top surface colour of the grounded diorama base. */
  groundColor: string;
  /** Outer/edge colour of the grounded diorama base for natural gradient depth. */
  groundEdgeColor: string;
  /** Subtle speck/grain colour blended onto the ground disc. */
  groundGrainColor: string;
  /** Aquatic scenes use a soft submerged depth shadow instead of solid earth. */
  isAquatic?: boolean;
  sourceLabel?: string;
};

export const MODEL_ENVIRONMENTS: ModelEnvironment[] = [
  {
    id: "studio",
    label: "Studio",
    hdrUrl: null,
    swatch: "linear-gradient(135deg, #e7e2d5 0%, #c8c0ad 100%)",
    sunColor: 0xfff3dd,
    sunIntensity: 1.1,
    envIntensity: 0.7,
    bgBlur: 0,
    bgIntensity: 1,
    groundColor: "#ddd7c8",
    groundEdgeColor: "#c9c1ae",
    groundGrainColor: "#b8ae99",
  },
  {
    id: "savannah",
    label: "Savannah",
    hdrUrl: "/hdris/savannah.hdr",
    swatch: "linear-gradient(135deg, #8db7d8 0%, #d4a762 65%, #7c5c34 100%)",
    sunColor: 0xffe2b0,
    sunIntensity: 1.35,
    envIntensity: 0.9,
    bgBlur: 0.06,
    bgIntensity: 0.9,
    groundColor: "#b48d57",
    groundEdgeColor: "#7e5e36",
    groundGrainColor: "#6e512c",
    sourceLabel: "Rustig Koppie · Poly Haven (CC0)",
  },
  {
    id: "desert",
    label: "Desert",
    hdrUrl: "/hdris/desert.hdr",
    swatch: "linear-gradient(135deg, #79b1dc 0%, #dca46e 60%, #9b643b 100%)",
    sunColor: 0xffddb0,
    sunIntensity: 1.45,
    envIntensity: 0.9,
    bgBlur: 0.06,
    bgIntensity: 0.9,
    groundColor: "#cfa06c",
    groundEdgeColor: "#9c6c42",
    groundGrainColor: "#855732",
    sourceLabel: "Goegap · Poly Haven (CC0)",
  },
  {
    id: "rainforest",
    label: "Forest",
    hdrUrl: "/hdris/rainforest.hdr",
    swatch: "linear-gradient(135deg, #5e8f54 0%, #2d5a34 65%, #1d3820 100%)",
    sunColor: 0xe6f2d5,
    sunIntensity: 0.95,
    envIntensity: 0.95,
    bgBlur: 0.07,
    bgIntensity: 0.85,
    groundColor: "#4f633e",
    groundEdgeColor: "#334227",
    groundGrainColor: "#2b361f",
    sourceLabel: "Rainforest Trail · Poly Haven (CC0)",
  },
  {
    id: "ocean",
    label: "Ocean",
    hdrUrl: "/hdris/ocean.hdr",
    swatch: "linear-gradient(135deg, #7bc4e8 0%, #257ea8 60%, #134463 100%)",
    sunColor: 0xeef7ff,
    sunIntensity: 1.25,
    envIntensity: 0.95,
    bgBlur: 0.06,
    bgIntensity: 0.92,
    groundColor: "#2b6c88",
    groundEdgeColor: "#143d52",
    groundGrainColor: "#63b2d1",
    isAquatic: true,
    sourceLabel: "Spiaggia di Mondello · Poly Haven (CC0)",
  },
  {
    id: "mountain",
    label: "Mountain",
    hdrUrl: "/hdris/mountain.hdr",
    swatch: "linear-gradient(135deg, #88b5d9 0%, #7d8f99 55%, #4d6245 100%)",
    sunColor: 0xf4f7ff,
    sunIntensity: 1.2,
    envIntensity: 0.85,
    bgBlur: 0.05,
    bgIntensity: 0.9,
    groundColor: "#7c807c",
    groundEdgeColor: "#525855",
    groundGrainColor: "#3e4442",
    sourceLabel: "Alps Field · Poly Haven (CC0)",
  },
  {
    id: "tundra",
    label: "Tundra",
    hdrUrl: "/hdris/tundra.hdr",
    swatch: "linear-gradient(135deg, #b8d3e8 0%, #e4eef5 65%, #9cb2c4 100%)",
    sunColor: 0xebf4ff,
    sunIntensity: 1.15,
    envIntensity: 0.9,
    bgBlur: 0.06,
    bgIntensity: 0.92,
    groundColor: "#dce6ee",
    groundEdgeColor: "#aebfd0",
    groundGrainColor: "#93a9bd",
    sourceLabel: "Snowy Field · Poly Haven (CC0)",
  },
  {
    id: "wetland",
    label: "Wetland",
    hdrUrl: "/hdris/wetland.hdr",
    swatch: "linear-gradient(135deg, #98bdd0 0%, #5c8068 60%, #374f3e 100%)",
    sunColor: 0xf5f0de,
    sunIntensity: 1.05,
    envIntensity: 0.85,
    bgBlur: 0.06,
    bgIntensity: 0.88,
    groundColor: "#566a50",
    groundEdgeColor: "#384936",
    groundGrainColor: "#2d3b2b",
    sourceLabel: "Delta 2 · Poly Haven (CC0)",
  },
];

export function getModelEnvironment(id: ModelEnvironmentId): ModelEnvironment {
  return MODEL_ENVIRONMENTS.find((env) => env.id === id) ?? MODEL_ENVIRONMENTS[0];
}

const BIOME_PATTERNS: Record<Exclude<ModelEnvironmentId, "studio">, RegExp> = {
  ocean: /\b(ocean|marine|sea|reef|coral|pelagic|abyss|abyssal|deep sea|coast|coastal|beach|kelp|estuar|intertidal|open water)\b/i,
  savannah: /\b(savanna|savannah|grassland|steppe|prairie|plain|plains|bushveld|veldt|meadow|meadows|pampas)\b/i,
  desert: /\b(desert|arid|dune|dunes|canyon|scrub|scrubland|semi-arid|xeric|badlands|oasis)\b/i,
  tundra: /\b(tundra|arctic|antarctic|polar|glacier|ice|snow|taiga|boreal|subarctic)\b/i,
  wetland: /\b(wetland|wetlands|marsh|swamp|bog|fen|mangrove|river|rivers|lake|lakes|pond|ponds|freshwater|riparian|stream|bayou)\b/i,
  mountain: /\b(mountain|mountains|alpine|montane|highland|highlands|cliff|cliffs|peak|crag|rocky|scree)\b/i,
  rainforest: /\b(rainforest|jungle|forest|forests|woodland|woodlands|canopy|tropical|temperate forest|deciduous|coniferous|grove|orchard|park|parks|garden|gardens)\b/i,
};

/**
 * Automatically detects the best 360° HDR biome for an animal using its realm, primary habitats,
 * descriptions, continents, and taxonomy (so woodland birds pick Forest, not Wetland!).
 */
export function defaultEnvironmentForAnimal(animal: Animal): ModelEnvironmentId {
  if (animal.realm === "Deep Sea" || Boolean(animal.depthZone)) return "ocean";

  const scores: Record<Exclude<ModelEnvironmentId, "studio">, number> = {
    ocean: 0,
    savannah: 0,
    desert: 0,
    tundra: 0,
    wetland: 0,
    mountain: 0,
    rainforest: 0,
  };

  const habitats = (animal.habitat ?? []).filter((h) => h && h.toLowerCase() !== "unknown");
  habitats.forEach((entry, index) => {
    // Primary (first-listed) habitat carries the highest weight so secondary habitats don't hijack the scene.
    const weight = index === 0 ? 6 : 3;
    for (const [id, pattern] of Object.entries(BIOME_PATTERNS) as [Exclude<ModelEnvironmentId, "studio">, RegExp][]) {
      if (pattern.test(entry)) scores[id] += weight;
    }
  });

  const desc = `${animal.shortDescription ?? ""} ${animal.detailedDescription ?? ""}`;
  if (desc.trim()) {
    for (const [id, pattern] of Object.entries(BIOME_PATTERNS) as [Exclude<ModelEnvironmentId, "studio">, RegExp][]) {
      if (pattern.test(desc)) scores[id] += 2;
    }
  }

  const continents = animal.continents ?? [];
  if (continents.includes("Oceans") && continents.length === 1) scores.ocean += 5;
  if (continents.includes("Antarctica")) scores.tundra += 4;

  // Taxonomic cues when habitats are sparse or unrecorded.
  const cls = (animal.classification?.className ?? "").toLowerCase();
  const order = (animal.classification?.order ?? "").toLowerCase();
  const family = (animal.classification?.family ?? "").toLowerCase();
  if (
    /(chondrichthyes|cephalopoda|anthozoa|scyphozoa|hydrozoa|actinopterygii|elasmobranchii|echinoidea|asteroidea)/.test(cls) ||
    /(cetacea|sirenia|teuthida|octopoda)/.test(order) ||
    /(delphinidae|balaenopteridae|cheloniidae|carcharhinidae)/.test(family)
  ) {
    scores.ocean += 5;
  } else if (cls === "amphibia") {
    scores.wetland += 2;
  }

  let best: Exclude<ModelEnvironmentId, "studio"> | null = null;
  let bestScore = 0;
  for (const [id, score] of Object.entries(scores) as [Exclude<ModelEnvironmentId, "studio">, number][]) {
    if (score > bestScore) {
      best = id;
      bestScore = score;
    }
  }

  return best ?? "rainforest";
}
