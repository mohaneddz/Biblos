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
    sourceLabel: "Goegap · Poly Haven (CC0)",
  },
  {
    id: "rainforest",
    label: "Rainforest",
    hdrUrl: "/hdris/rainforest.hdr",
    swatch: "linear-gradient(135deg, #5e8f54 0%, #2d5a34 65%, #1d3820 100%)",
    sunColor: 0xe6f2d5,
    sunIntensity: 0.95,
    envIntensity: 0.95,
    bgBlur: 0.07,
    bgIntensity: 0.85,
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
    sourceLabel: "Delta 2 · Poly Haven (CC0)",
  },
];

export function getModelEnvironment(id: ModelEnvironmentId): ModelEnvironment {
  return MODEL_ENVIRONMENTS.find((env) => env.id === id) ?? MODEL_ENVIRONMENTS[0];
}

/** Picks the closest 360° HDR biome backdrop for a species' recorded habitats. */
export function defaultEnvironmentForHabitats(habitats: string[] | undefined): ModelEnvironmentId {
  if (!habitats || habitats.length === 0) return "studio";
  const text = habitats.join(" ").toLowerCase();
  if (/(ocean|marine|sea|reef|pelagic|abyss|coast|beach|kelp|estuar)/.test(text)) return "ocean";
  if (/(savanna|savannah|grassland|steppe|prairie|plain|bushveld|veldt)/.test(text)) return "savannah";
  if (/(desert|arid|dune|canyon|scrub|semi-arid|xeric)/.test(text)) return "desert";
  if (/(tundra|arctic|antarctic|polar|glacier|ice|snow|taiga|boreal)/.test(text)) return "tundra";
  if (/(wetland|marsh|swamp|bog|fen|mangrove|river|lake|pond|freshwater|riparian|stream)/.test(text)) return "wetland";
  if (/(mountain|alpine|montane|highland|cliff|peak|crag|rocky)/.test(text)) return "mountain";
  if (/(rainforest|jungle|forest|woodland|canopy|tropical|temperate)/.test(text)) return "rainforest";
  return "studio";
}
