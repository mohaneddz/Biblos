import type { FloraKind } from "../utils/flora";

export type Realm = {
  id: string;
  label: string;
  /** Cutout that stands for the realm on the shelf. */
  specimen: string;
  height: number;
  /** Bit of habitat the cutout stands in front of. */
  backdrop: { asset: string; position: string; shape: string };
  ground: string;
  haze: string;
  accent: string;
  flora: FloraKind;
  floraSeed: number;
  description: string;
};

export const REALMS: Realm[] = [
  {
    id: "Animals",
    label: "Animals",
    specimen: "specimen/red_fox",
    height: 7.2,
    backdrop: { asset: "habitat/boreal_forest", position: "40% 70%", shape: "54% 46% 0 0 / 82% 70% 0 0" },
    ground: "#2B3022",
    haze: "#8E9366",
    accent: "#D9B45B",
    flora: "grass",
    floraSeed: 61,
    description: "Everything that hunts, grazes, swims, stings or sings.",
  },
  {
    id: "Plants",
    label: "Plants",
    specimen: "botanical/monstera",
    height: 8,
    backdrop: { asset: "habitat/rainforest", position: "60% 40%", shape: "42% 58% 0 0 / 66% 88% 0 0" },
    ground: "#15291C",
    haze: "#5D8A5E",
    accent: "#8FC078",
    flora: "ferns",
    floraSeed: 8,
    description: "Mosses to giants, all of them living on light.",
  },
  {
    id: "Fungi",
    label: "Fungi",
    specimen: "specimen/mushroom",
    height: 7.8,
    backdrop: { asset: "hero/fungi", position: "50% 60%", shape: "50% 50% 0 0 / 92% 92% 0 0" },
    ground: "#2F1D16",
    haze: "#A06A4A",
    accent: "#E08A5C",
    flora: "ferns",
    floraSeed: 77,
    description: "The hidden recyclers, seen only when they fruit.",
  },
  {
    id: "Prehistoric",
    label: "Prehistoric",
    specimen: "specimen/ammonite",
    height: 7,
    backdrop: { asset: "hero/prehistoric_world", position: "50% 55%", shape: "62% 38% 0 0 / 74% 62% 0 0" },
    ground: "#302719",
    haze: "#A08A5F",
    accent: "#D8B878",
    flora: "crags",
    floraSeed: 14,
    description: "Lineages that ended, known from what the rock kept.",
  },
  {
    id: "DeepSea",
    label: "Deep sea",
    specimen: "specimen/octopus",
    height: 6.6,
    backdrop: { asset: "hero/deep_ocean", position: "50% 50%", shape: "46% 54% 0 0 / 70% 86% 0 0" },
    ground: "#0A1C2B",
    haze: "#2F5C78",
    accent: "#6FB6D8",
    flora: "vents",
    floraSeed: 15,
    description: "Life under pressure, far below the last daylight.",
  },
  {
    id: "Microcosmos",
    label: "Microcosmos",
    specimen: "specimen/radiolarian",
    height: 7.2,
    backdrop: { asset: "hero/microcosm", position: "50% 50%", shape: "50% 50% 0 0 / 96% 96% 0 0" },
    ground: "#1B2A33",
    haze: "#6C93A0",
    accent: "#A9D2D6",
    flora: "swell",
    floraSeed: 5,
    description: "Most of life, and none of it visible without a lens.",
  },
  {
    id: "All",
    label: "All life",
    specimen: "botanical/oak",
    height: 7.6,
    backdrop: { asset: "habitat/alpine", position: "50% 40%", shape: "38% 62% 0 0 / 80% 72% 0 0" },
    ground: "#1D2A24",
    haze: "#6F8F72",
    accent: "#C9BE7A",
    flora: "ferns",
    floraSeed: 21,
    description: "Every record in the catalogue, in one place.",
  },
];

export const realmById = (id: string): Realm => REALMS.find((realm) => realm.id === id) ?? REALMS[0];
