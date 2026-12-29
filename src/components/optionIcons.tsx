import {
  ArrowDownAZ,
  Bug,
  CircleDashed,
  Droplet,
  Droplets,
  Drumstick,
  Earth,
  Fish,
  Funnel,
  Gauge,
  Hourglass,
  Leaf,
  Moon,
  Mountain,
  Recycle,
  Ruler,
  Sailboat,
  Shapes,
  Shell,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  SunMoon,
  Sunset,
  TreeDeciduous,
  TreePalm,
  Trees,
  Utensils,
  Waves,
  Weight,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { STATUS_LADDER } from "../data/conservationStatus";
import { CactusIcon, ContinentIcon, MushroomIcon, isContinentShape } from "./icons";
import type { SelectOption } from "./Select";

const ICONS: Record<string, LucideIcon | typeof CactusIcon> = {
  // Diet
  Carnivore: Drumstick,
  Herbivore: Leaf,
  Omnivore: Utensils,
  Insectivore: Bug,
  Piscivore: Fish,
  "Filter Feeder": Funnel,
  Photosynthetic: Sun,
  Saprotrophic: MushroomIcon,
  Detritivore: Recycle,
  // Habitat
  Rainforest: TreePalm,
  Forest: Trees,
  Savannah: TreeDeciduous,
  Grassland: Wheat,
  Desert: CactusIcon,
  Mountain,
  Wetland: Droplets,
  Freshwater: Droplet,
  Ocean: Waves,
  "Coral Reef": Shell,
  Coast: Sailboat,
  Tundra: Snowflake,
  Arctic: Snowflake,
  // Activity
  Diurnal: Sun,
  Nocturnal: Moon,
  Crepuscular: Sunset,
  Cathemeral: SunMoon,
  // Order
  relevance: Star,
  "name-asc": ArrowDownAZ,
  class: Shapes,
  largest: Ruler,
  heaviest: Weight,
  "longest-lived": Hourglass,
  fastest: Gauge,
  // Measurement ranges
  tiny: Ruler,
  small: Ruler,
  medium: Ruler,
  large: Ruler,
  giant: Ruler,
  featherlight: Weight,
  light: Weight,
  heavy: Weight,
  massive: Weight,
  short: Hourglass,
  moderate: Hourglass,
  long: Hourglass,
  ancient: Hourglass,
  fast: Gauge,
  veryfast: Gauge,
};

export function optionIcon(value: string): ReactNode {
  const status = STATUS_LADDER.find((tier) => tier.label === value);
  if (status) return <span className="h-3 w-3 [border-radius:0_70%_0_70%]" style={{ backgroundColor: status.color }} />;
  if (value === "Anywhere" || value === "") return <CircleDashed className="h-4 w-4" />;
  if (value === "Oceans") return <Waves className="h-4 w-4" />;
  if (isContinentShape(value)) return <ContinentIcon continent={value} className="h-4 w-4" />;
  const Icon = ICONS[value] ?? Earth;
  return <Icon className="h-4 w-4" />;
}

export const modelIcon = <Sparkles className="h-4 w-4" />;

/** Plain string choices, led by the "any" entry that clears the filter. */
export function filterOptions(any: string, values: readonly string[]): SelectOption[] {
  return [
    { value: "", label: any, icon: optionIcon("") },
    ...values.filter((value) => value !== "Unknown").map((value) => ({ value, label: value, icon: optionIcon(value) })),
  ];
}
