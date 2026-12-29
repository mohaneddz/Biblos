import type { FloraKind } from "../utils/flora";

export type HabitatWindow =
  | "canopy"
  | "dune"
  | "peak"
  | "conifer"
  | "delta"
  | "wave"
  | "reef"
  | "abyss"
  | "floe";

export type ParticleKind = "pollen" | "rain" | "snow" | "bubbles" | "marineSnow" | "sand" | "fireflies" | "leaves";

export type SceneSprite = {
  asset: string;
  /** Horizontal position of the stem, as a percentage of the stage. */
  x: number;
  /** Rendered width in rem. */
  width: number;
  rotate?: number;
  flip?: boolean;
  /** How far the base is sunk below the anchor edge, in rem. */
  sink?: number;
  /** Out-of-focus foreground, in px. */
  blur?: number;
  from?: "ground" | "canopy";
};

export type BiomeScene = {
  window: HabitatWindow;
  /** Colour of the soil, sea floor or ice. Always dark enough for light text. */
  ground: string;
  /** Second, hazier row of plants. */
  haze: string;
  accent: string;
  flora: FloraKind;
  floraSeed: number;
  particles: ParticleKind;
  sprites: SceneSprite[];
  /** Only set when the pack has an animal that really lives in this habitat. */
  resident?: {
    asset: string;
    name: string;
    width: number;
    /** Rem above the ground. Swimmers and perched birds float higher than walkers. */
    lift?: number;
  };
  /** Some habitats share a plate. This reframes and regrades it so the two never look alike. */
  photo?: { mirror?: boolean; position?: string; zoom?: number; filter?: string };
  /** Position on the schematic cross-section, in percent. */
  transect: { x: number; y: number };
  callToAction: string;
};

export const biomeScenes: Record<string, BiomeScene> = {
  tundra: {
    window: "floe",
    ground: "#2A3138",
    haze: "#7C8790",
    accent: "#C79AA0",
    flora: "grass",
    floraSeed: 11,
    particles: "snow",
    sprites: [
      { asset: "botanical/lichen", x: 88, width: 12, sink: 3 },
      { asset: "botanical/moss", x: 29.1, width: 9.5, sink: 2.6 },
      { asset: "botanical/wildflowers", x: 95, width: 11, sink: 1.5, flip: true },
    ],
    resident: { asset: "specimen/red_fox", name: "Red fox", width: 15 },
    transect: { x: 4, y: 40 },
    callToAction: "Cross the tundra",
  },
  alpine: {
    window: "peak",
    ground: "#26302F",
    haze: "#6E8073",
    accent: "#B98FC0",
    flora: "crags",
    floraSeed: 7,
    particles: "snow",
    sprites: [
      { asset: "botanical/pine", x: 92, width: 17, rotate: -24, sink: 3 },
      { asset: "botanical/dandelion", x: 29.6, width: 7.2, rotate: 6, sink: 1 },
      { asset: "botanical/lichen", x: 80, width: 9, sink: 2.6 },
    ],
    resident: { asset: "specimen/red_fox", name: "Red fox", width: 14 },
    transect: { x: 10.4, y: 14 },
    callToAction: "Climb to the highlands",
  },
  taiga: {
    window: "conifer",
    ground: "#1B2A24",
    haze: "#54705F",
    accent: "#8FAE88",
    flora: "conifers",
    floraSeed: 23,
    particles: "snow",
    sprites: [
      { asset: "botanical/pine", x: 90, width: 19, rotate: -30, sink: 3.4 },
      { asset: "specimen/pine_cone", x: 81, width: 6, rotate: 14, sink: 1 },
      { asset: "botanical/moss", x: 28.6, width: 9.5, sink: 2.8 },
    ],
    resident: { asset: "specimen/red_fox", name: "Red fox", width: 15 },
    transect: { x: 16.4, y: 28 },
    callToAction: "Enter the taiga",
  },
  "temperate-forest": {
    window: "canopy",
    ground: "#2E1F18",
    haze: "#8A5638",
    accent: "#D98B4A",
    flora: "ferns",
    floraSeed: 5,
    particles: "leaves",
    sprites: [
      { asset: "botanical/oak", x: 91, width: 18, rotate: -34, sink: 3 },
      { asset: "botanical/maple", x: 80, width: 8, rotate: -22, sink: 1.2 },
      { asset: "specimen/mushrooms", x: 29.1, width: 8.8, sink: 1.6 },
      { asset: "botanical/ivy", x: 90, width: 15, from: "canopy", rotate: -12, sink: 2 },
    ],
    resident: { asset: "specimen/fire_salamander", name: "Fire salamander", width: 14 },
    transect: { x: 22.2, y: 36 },
    callToAction: "Walk the forest",
  },
  "mediterranean-scrub": {
    window: "dune",
    ground: "#2C2B1C",
    haze: "#7F7C4C",
    accent: "#CDB04F",
    flora: "grass",
    floraSeed: 31,
    particles: "pollen",
    sprites: [
      { asset: "botanical/olive", x: 90, width: 17, rotate: -26, sink: 2.4 },
      { asset: "botanical/eucalyptus", x: 28.6, width: 9.5, rotate: -22, sink: 2 },
      { asset: "botanical/wildflowers", x: 80, width: 10, sink: 1 },
    ],
    resident: { asset: "specimen/mantis", name: "Praying mantis", width: 11 },
    transect: { x: 28, y: 40 },
    callToAction: "Explore the scrub",
  },
  desert: {
    window: "dune",
    ground: "#4A2114",
    haze: "#B3603A",
    accent: "#E58A52",
    flora: "dunes",
    floraSeed: 3,
    particles: "sand",
    sprites: [
      { asset: "botanical/succulent", x: 90, width: 12, sink: 2.4 },
      { asset: "botanical/succulent", x: 82, width: 6, sink: 0.8, rotate: 30 },
      { asset: "botanical/wildflowers", x: 29.1, width: 8.8, sink: 1 },
    ],
    transect: { x: 33.8, y: 33 },
    callToAction: "Cross the dunes",
  },
  "african-savanna": {
    window: "dune",
    ground: "#33260F",
    haze: "#A98436",
    accent: "#DDAA45",
    flora: "grass",
    floraSeed: 19,
    particles: "pollen",
    sprites: [
      { asset: "botanical/wildflowers", x: 91, width: 14, sink: 1 },
      { asset: "botanical/wildflowers", x: 28.6, width: 8.8, flip: true, sink: 1 },
      { asset: "botanical/dandelion", x: 83, width: 7, rotate: -8, sink: 0.6 },
    ],
    resident: { asset: "specimen/mantis", name: "Praying mantis", width: 11 },
    transect: { x: 39.6, y: 38 },
    callToAction: "Follow the herds",
  },
  "tropical-rainforest": {
    window: "canopy",
    ground: "#0F2418",
    haze: "#3D6B45",
    accent: "#7FBF6A",
    flora: "ferns",
    floraSeed: 42,
    particles: "rain",
    sprites: [
      { asset: "botanical/palm", x: 88, width: 22, rotate: -30, sink: 3 },
      { asset: "botanical/heliconia", x: 80, width: 13, rotate: -6, sink: 1.5 },
      { asset: "botanical/monstera", x: 28.6, width: 9.5, rotate: -26, sink: 3.2 },
      { asset: "botanical/fern", x: 33.5, width: 9.5, rotate: -18, sink: 1.6 },
      { asset: "botanical/ivy", x: 91, width: 15, from: "canopy", rotate: -12, sink: 1.6 },
      { asset: "botanical/monstera", x: 97, width: 17, rotate: 18, sink: 4, blur: 3 },
    ],
    resident: { asset: "specimen/tree_frog", name: "Red-eyed tree frog", width: 11 },
    transect: { x: 45.4, y: 44 },
    callToAction: "Enter the rainforest",
  },
  "river-floodplain": {
    window: "delta",
    ground: "#1D2C24",
    haze: "#5C7F63",
    accent: "#82B0A0",
    flora: "reeds",
    floraSeed: 13,
    particles: "fireflies",
    sprites: [
      { asset: "botanical/bamboo", x: 90, width: 17, rotate: -14, sink: 2 },
      { asset: "botanical/fern", x: 28.6, width: 9.5, rotate: -20, sink: 1.8 },
      { asset: "specimen/flowering_sprig", x: 81, width: 11, rotate: -10, sink: 1.6 },
    ],
    resident: { asset: "specimen/kingfisher", name: "Kingfisher", width: 11, lift: 5 },
    transect: { x: 51, y: 48 },
    photo: { mirror: true, zoom: 1.35, position: "72% 60%", filter: "saturate(0.85) hue-rotate(-14deg) brightness(1.06)" },
    callToAction: "Follow the river",
  },
  "freshwater-wetland": {
    window: "delta",
    ground: "#16302C",
    haze: "#4F8069",
    accent: "#9CC26B",
    flora: "reeds",
    floraSeed: 29,
    particles: "fireflies",
    sprites: [
      { asset: "botanical/bamboo", x: 91, width: 15, rotate: -10, sink: 2 },
      { asset: "botanical/orchid", x: 82, width: 8, rotate: -8, sink: 0.6 },
      { asset: "botanical/moss", x: 28.6, width: 9.5, sink: 2.6 },
    ],
    resident: { asset: "specimen/kingfisher", name: "Kingfisher", width: 11, lift: 5 },
    transect: { x: 56.4, y: 51 },
    callToAction: "Wade into the wetland",
  },
  estuary: {
    window: "delta",
    ground: "#232E33",
    haze: "#66808A",
    accent: "#A9B98A",
    flora: "reeds",
    floraSeed: 37,
    particles: "bubbles",
    sprites: [
      { asset: "specimen/sea_star", x: 89, width: 8, rotate: 18, sink: 1.4 },
      { asset: "specimen/sea_urchin", x: 29.6, width: 6.4, sink: 2 },
      { asset: "botanical/wildflowers", x: 95, width: 11, flip: true, sink: 1 },
    ],
    resident: { asset: "specimen/crab", name: "Crab", width: 12 },
    transect: { x: 61.8, y: 54 },
    callToAction: "See where waters meet",
  },
  mangrove: {
    window: "delta",
    ground: "#1C2B22",
    haze: "#5D7A54",
    accent: "#93B76E",
    flora: "mangroves",
    floraSeed: 9,
    particles: "bubbles",
    sprites: [
      { asset: "botanical/roots", x: 90, width: 17, sink: 1.5 },
      { asset: "botanical/ivy", x: 91, width: 15, from: "canopy", rotate: -10, sink: 1.6 },
      { asset: "botanical/moss", x: 28.6, width: 9.5, sink: 2.6 },
    ],
    resident: { asset: "specimen/crab", name: "Crab", width: 12 },
    transect: { x: 67, y: 57 },
    callToAction: "Thread the mangroves",
  },
  seagrass: {
    window: "wave",
    ground: "#0F3233",
    haze: "#3F8272",
    accent: "#79C0A0",
    flora: "seagrass",
    floraSeed: 17,
    particles: "bubbles",
    sprites: [
      { asset: "specimen/sea_star", x: 90, width: 9, rotate: -14, sink: 1.8 },
      { asset: "specimen/sea_urchin", x: 29.6, width: 6.4, sink: 2.2 },
    ],
    resident: { asset: "specimen/crab", name: "Crab", width: 11 },
    transect: { x: 72.2, y: 63 },
    photo: { mirror: true, zoom: 1.25, position: "30% 20%", filter: "hue-rotate(14deg) saturate(0.8) brightness(1.12)" },
    callToAction: "Drift over the meadow",
  },
  "kelp-forest": {
    window: "wave",
    ground: "#0E2B22",
    haze: "#4F7A3A",
    accent: "#B7B84A",
    flora: "kelp",
    floraSeed: 21,
    particles: "bubbles",
    sprites: [
      { asset: "specimen/sea_star", x: 87, width: 9, rotate: 16, sink: 1.8 },
      { asset: "specimen/sea_urchin", x: 95, width: 9, sink: 2.4 },
      { asset: "specimen/sea_urchin", x: 29.1, width: 5.6, sink: 2 },
    ],
    resident: { asset: "specimen/octopus", name: "Octopus", width: 13 },
    transect: { x: 77.4, y: 71 },
    callToAction: "Dive into the kelp",
  },
  "coral-reef": {
    window: "reef",
    ground: "#0D3040",
    haze: "#C2647A",
    accent: "#F0927E",
    flora: "coral",
    floraSeed: 27,
    particles: "bubbles",
    sprites: [
      { asset: "specimen/sea_star", x: 88, width: 9, rotate: -10, sink: 1.8 },
      { asset: "specimen/sea_urchin", x: 95, width: 10, sink: 2.6 },
      { asset: "specimen/nautilus", x: 29.6, width: 7.2, rotate: -14, sink: 2 },
    ],
    resident: { asset: "specimen/octopus", name: "Octopus", width: 13 },
    transect: { x: 82.8, y: 66 },
    callToAction: "Swim the reef",
  },
  "open-ocean": {
    window: "wave",
    ground: "#08223F",
    haze: "#245C8C",
    accent: "#66B0DE",
    flora: "swell",
    floraSeed: 33,
    particles: "marineSnow",
    sprites: [],
    resident: { asset: "specimen/manta_ray", name: "Manta ray", width: 18, lift: 12 },
    transect: { x: 87.4, y: 48 },
    callToAction: "Head out to open water",
  },
  "deep-ocean": {
    window: "abyss",
    ground: "#050F18",
    haze: "#1E3A4C",
    accent: "#E0A052",
    flora: "vents",
    floraSeed: 15,
    particles: "marineSnow",
    sprites: [],
    resident: { asset: "specimen/coelacanth", name: "Coelacanth", width: 15, lift: 10 },
    transect: { x: 91.8, y: 76 },
    callToAction: "Descend to the vents",
  },
  "polar-sea-ice": {
    window: "floe",
    ground: "#1D3444",
    haze: "#93B2C2",
    accent: "#9CD0E4",
    flora: "crags",
    floraSeed: 25,
    particles: "snow",
    sprites: [],
    transect: { x: 96.4, y: 48 },
    photo: { mirror: true, zoom: 1.5, position: "50% 34%", filter: "grayscale(0.72) sepia(0.24) hue-rotate(168deg) saturate(1.5) brightness(1.12)" },
    callToAction: "Step onto the ice",
  },
};

export function sceneFor(ecosystemId: string): BiomeScene {
  return biomeScenes[ecosystemId] ?? biomeScenes["tropical-rainforest"];
}
