export type AssetPackRecord = {
  id: string;
  path: string;
  category:
    | "engraving"
    | "botanical"
    | "specimen"
    | "texture"
    | "habitat"
    | "fossil"
    | "overlay"
    | "brand"
    | "hero"
    | "feature";
  label: string;
  width: number;
  height: number;
  alpha: boolean;
  generated: boolean;
  scientific_reference: boolean;
  usage?: string;
  guidance?: string;
  tags?: string[];
  alt_text?: string;
};

export type FeaturedEditorialHero = {
  id: string;
  assetId: string;
  title: string;
  subtitle: string;
  topic: string;
  ctaLabel: string;
  route: string;
  illustrationCredit: string;
};

export type EditorialSlot =
  | "discover-taxonomy-margin"
  | "discover-featured-corner"
  | "discover-habitats-margin"
  | "catalogue-header-corner"
  | "profile-context-margin"
  | "compare-header-margin"
  | "collection-journal-margin"
  | "deeptime-mural"
  | "deeptime-fossil-corner"
  | "ai-header"
  | "ai-margin";

const PACK_BASE = "/asset-pack";
const PACK_EVENT = "biblos-asset-pack-loaded";

/** Curated daily editorial hero rotation (per slots.json & integration.md §2) */
export const FEATURED_EDITORIAL_HEROES: FeaturedEditorialHero[] = [
  {
    id: "architecture-of-life",
    assetId: "hero/iridescent_beetle",
    title: "The architecture of life",
    subtitle: "Structural color, exoskeleton geometry, and evolutionary form across Earth's living lineages.",
    topic: "Macro structures",
    ctaLabel: "Explore Tree of Life",
    route: "/tree",
    illustrationCredit: "Editorial illustration · Living Systems Hero Series",
  },
  {
    id: "life-in-the-shadows",
    assetId: "hero/nocturnal_jaguar",
    title: "Life in the shadows",
    subtitle: "Discover predators, pollinators, and sensory specialists adapted to the nocturnal world.",
    topic: "Nocturnal adaptations",
    ctaLabel: "Explore nocturnal fauna",
    route: "/explore/activity/nocturnal",
    illustrationCredit: "Editorial illustration · Nocturnal Atlas Series",
  },
  {
    id: "beneath-the-surface",
    assetId: "hero/deep_ocean",
    title: "Beneath the surface",
    subtitle: "Descend through sunlit reefs into aphotic pelagic waters and deep-sea habitats.",
    topic: "Ocean life",
    ctaLabel: "Explore Deep Sea realm",
    route: "/species?realm=DeepSea",
    illustrationCredit: "Editorial illustration · Abyssal Series",
  },
  {
    id: "life-across-time",
    assetId: "hero/prehistoric_world",
    title: "Life across time",
    subtitle: "Walk through Paleozoic seas, Mesozoic forests, and documented fossil records across Deep Time.",
    topic: "Deep time",
    ctaLabel: "Open Deep Time Explorer",
    route: "/explorer?mode=deeptime",
    illustrationCredit: "Editorial paleoart reconstruction · Non-evidentiary",
  },
  {
    id: "world-unseen",
    assetId: "hero/microcosm",
    title: "A world unseen",
    subtitle: "Trace diatoms, archaea, protists, and cellular foundations that sustain planetary ecosystems.",
    topic: "Microcosmos",
    ctaLabel: "Explore Microcosmos",
    route: "/species?realm=Microcosmos",
    illustrationCredit: "Editorial illustration · Microcosmos Series",
  },
  {
    id: "language-of-leaves",
    assetId: "hero/botanical_canopy",
    title: "The language of leaves",
    subtitle: "From ancient ferns and conifers to flowering canopies anchoring terrestrial food webs.",
    topic: "Plant life",
    ctaLabel: "Browse Plants realm",
    route: "/species?realm=Plants",
    illustrationCredit: "Editorial illustration · Botanical Canopy Series",
  },
  {
    id: "beneath-forest-floor",
    assetId: "hero/fungi",
    title: "Beneath the forest floor",
    subtitle: "Mycelial networks, fruiting bodies, and fungal decomposers connecting forest ecosystems.",
    topic: "Fungi",
    ctaLabel: "Browse Fungi realm",
    route: "/species?realm=Fungi",
    illustrationCredit: "Editorial illustration · Mycelium Series",
  },
  {
    id: "life-in-drylands",
    assetId: "hero/desert",
    title: "Life in the drylands",
    subtitle: "Thermal resilience, water conservation, and specialized desert communities across arid basins.",
    topic: "Desert adaptations",
    ctaLabel: "Explore Desert habitat",
    route: "/ecosystems/desert",
    illustrationCredit: "Editorial illustration · Drylands Series",
  },
];

/** Canonical mapping from Biblos ecosystem IDs to Asset Pack v2 habitat plates */
export const HABITAT_ASSET_MAP: Record<string, string> = {
  "tropical-rainforest": "habitat/rainforest",
  "african-savanna": "habitat/savanna",
  "temperate-forest": "habitat/temperate_forest",
  taiga: "habitat/boreal_forest",
  alpine: "habitat/alpine",
  desert: "habitat/desert",
  "mediterranean-scrub": "habitat/mediterranean_scrubland",
  "freshwater-wetland": "habitat/freshwater_wetland",
  "river-floodplain": "habitat/freshwater_wetland",
  mangrove: "habitat/mangrove",
  estuary: "habitat/rocky_intertidal",
  seagrass: "habitat/kelp_forest",
  "coral-reef": "habitat/coral_reef",
  "kelp-forest": "habitat/kelp_forest",
  "open-ocean": "habitat/open_ocean",
  "deep-ocean": "habitat/hydrothermal_vents",
  tundra: "habitat/arctic_tundra",
  "polar-sea-ice": "habitat/arctic_tundra",
};

/** Decorative isolated specimen/botanical cutouts for realm navigation tiles */
export const REALM_CUTOUT_MAP: Record<string, string> = {
  Animals: "specimen/kingfisher",
  Plants: "botanical/fern",
  Fungi: "specimen/mushroom",
  Prehistoric: "specimen/trilobite",
  DeepSea: "specimen/octopus",
  Microcosmos: "specimen/radiolarian",
};

/** Macro biological texture cards for Discover "Discover more of life" editorial strip */
export const MACRO_EDITORIAL_CARDS = [
  {
    id: "wing-design",
    assetId: "texture/moth_scales",
    title: "Wing architecture",
    kicker: "LEPIDOPTERA SCALES",
    to: "/life-class/insecta",
  },
  {
    id: "micro-worlds",
    assetId: "texture/diatom",
    title: "Micro worlds",
    kicker: "SILICA DIATOMS",
    to: "/species?realm=Microcosmos",
  },
  {
    id: "living-reefs",
    assetId: "texture/coral_polyps",
    title: "Living reefs",
    kicker: "CORAL ECOSYSTEMS",
    to: "/ecosystems/coral-reef",
  },
  {
    id: "cellular-botany",
    assetId: "texture/plant_cells",
    title: "Cellular botany",
    kicker: "CHLOROPLAST TISSUE",
    to: "/species?realm=Plants",
  },
] as const;

const SLOT_ASSET_IDS: Record<EditorialSlot, string> = {
  "discover-taxonomy-margin": "overlay/amber_skeleton_leaf",
  "discover-featured-corner": "overlay/fern_frond",
  "discover-habitats-margin": "engraving/radiolarian",
  "catalogue-header-corner": "botanical/eucalyptus",
  "profile-context-margin": "botanical/amber_skeleton_leaf",
  "compare-header-margin": "botanical/olive",
  "collection-journal-margin": "engraving/nautilus",
  "deeptime-mural": "hero/prehistoric_world",
  "deeptime-fossil-corner": "engraving/ammonite",
  "ai-header": "hero/microcosm",
  "ai-margin": "engraving/leaf_veins",
};

let manifestById = new Map<string, AssetPackRecord>();
let loadAttempted = false;

export async function loadExternalAssetPack(): Promise<Map<string, AssetPackRecord>> {
  if (loadAttempted) return manifestById;
  loadAttempted = true;
  if (typeof window === "undefined") return manifestById;

  try {
    const res = await fetch(`${PACK_BASE}/manifest.json`, { cache: "force-cache" });
    if (!res.ok) return manifestById;
    const rows = (await res.json()) as AssetPackRecord[];
    if (Array.isArray(rows)) {
      const next = new Map<string, AssetPackRecord>();
      for (const row of rows) {
        if (row?.id && row?.path) {
          next.set(row.id, row);
        }
      }
      manifestById = next;
      window.dispatchEvent(new CustomEvent(PACK_EVENT));
    }
  } catch {
    // Graceful offline / missing pack fallback
  }
  return manifestById;
}

export function subscribeAssetPack(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PACK_EVENT, listener);
  return () => window.removeEventListener(PACK_EVENT, listener);
}

export function assetUrl(assetId: string): string {
  const rec = manifestById.get(assetId);
  if (rec) {
    return `${PACK_BASE}/${rec.path}`;
  }
  const hasExt = /\.(webp|png|ico|jpg|jpeg|svg)$/i.test(assetId);
  return `${PACK_BASE}/${hasExt ? assetId : `${assetId}.webp`}`;
}

export function getBrandMarkUrl(surface: "dark" | "light"): string {
  return assetUrl(surface === "dark" ? "brand/primary_mark_ivory" : "brand/primary_mark_forest");
}

export function getHabitatAssetUrl(ecosystemId: string): string {
  const mapped = HABITAT_ASSET_MAP[ecosystemId] ?? "habitat/rainforest";
  return assetUrl(mapped);
}

export function getRealmCutoutUrl(realmId: string): string | null {
  const mapped = REALM_CUTOUT_MAP[realmId];
  return mapped ? assetUrl(mapped) : null;
}

export function getDailyEditorialHero(offset = 0): {
  hero: FeaturedEditorialHero;
  index: number;
  total: number;
  nextHero: FeaturedEditorialHero;
} {
  const total = FEATURED_EDITORIAL_HEROES.length;
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  let hash = 0;
  for (let i = 0; i < dayKey.length; i += 1) {
    hash = (hash << 5) - hash + dayKey.charCodeAt(i);
    hash |= 0;
  }
  const index = (((Math.abs(hash) + offset) % total) + total) % total;
  const nextIndex = (index + 1) % total;
  return {
    hero: FEATURED_EDITORIAL_HEROES[index],
    index,
    total,
    nextHero: FEATURED_EDITORIAL_HEROES[nextIndex],
  };
}

export function resolveContextualAssetId(context?: {
  realm?: string;
  isExtinct?: boolean;
  habitat?: string[];
}): string {
  if (!context) return "botanical/amber_skeleton_leaf";
  if (context.isExtinct) return "engraving/ammonite";
  const realm = (context.realm ?? "").toLowerCase();
  if (realm.includes("micro")) return "engraving/radiolarian";
  if (realm.includes("plant")) return "botanical/fern";
  if (realm.includes("fungi")) return "engraving/mushrooms";
  const hab = (context.habitat ?? []).join(" ").toLowerCase();
  if (hab.includes("ocean") || hab.includes("reef") || hab.includes("marine")) {
    return "engraving/coral";
  }
  if (hab.includes("rainforest")) return "botanical/monstera";
  if (hab.includes("forest") || hab.includes("woodland")) return "botanical/oak";
  if (hab.includes("desert")) return "botanical/succulent";
  return "botanical/eucalyptus";
}

export function resolveEditorialAsset(
  slot: EditorialSlot,
  context?: { realm?: string; isExtinct?: boolean; habitat?: string[] },
): {
  assetId: string;
  filepath: string;
  category: string;
  altText: string;
  isEngraving: boolean;
} {
  const assetId =
    slot === "profile-context-margin" && context
      ? resolveContextualAssetId(context)
      : SLOT_ASSET_IDS[slot];
  const rec = manifestById.get(assetId);
  return {
    assetId,
    filepath: assetUrl(assetId),
    category: rec?.category ?? assetId.split("/")[0],
    altText: rec?.alt_text ?? "",
    isEngraving: assetId.startsWith("engraving/"),
  };
}
