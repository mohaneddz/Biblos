import type { ComponentType } from "react";
import { Bone, Earth, Gauge, HeartPulse, Hourglass, Ruler, SunMoon, Trees, Utensils, Waves, Weight } from "lucide-react";
import { HeightIcon, WingspanIcon } from "../components/icons";
import type { Animal } from "../types/animal";

export type TraitIcon = ComponentType<{ className?: string }>;

/** One icon per recorded trait, the same wherever the trait is shown. */
export const TRAIT_ICONS: Record<"diet" | "active" | "habitat" | "range" | "status" | "era" | "depth", TraitIcon> = {
  diet: Utensils,
  active: SunMoon,
  habitat: Trees,
  range: Earth,
  status: HeartPulse,
  era: Bone,
  depth: Waves,
};

const round = (value: number) => (value >= 100 ? Math.round(value) : Number(value.toPrecision(2)));

export const formatLength = (cm: number) =>
  cm >= 100 ? `${Number((cm / 100).toFixed(2))} m` : cm >= 1 ? `${round(cm)} cm` : `${round(cm * 10)} mm`;

export const formatMass = (kg: number) =>
  kg >= 1000 ? `${Number((kg / 1000).toFixed(1))} t` : kg >= 1 ? `${round(kg)} kg` : `${round(kg * 1000)} g`;

export type Measure = {
  label: string;
  icon: TraitIcon;
  value: (animal: Animal) => number | null | undefined;
  format: (value: number) => string;
  /** Completes "20% ...". */
  more: string;
};

export const MEASURES: Measure[] = [
  { label: "Weight", icon: Weight, value: (a) => a.weightKg, format: formatMass, more: "heavier" },
  { label: "Length", icon: Ruler, value: (a) => a.size.lengthCm, format: formatLength, more: "longer" },
  { label: "Height", icon: HeightIcon, value: (a) => a.size.heightCm, format: formatLength, more: "taller" },
  { label: "Wingspan", icon: WingspanIcon, value: (a) => a.size.wingspanCm, format: formatLength, more: "wider" },
  { label: "Lifespan", icon: Hourglass, value: (a) => a.averageLifespanYears, format: (years) => `${round(years)} years`, more: "longer lived" },
  { label: "Top speed", icon: Gauge, value: (a) => a.topSpeedKmh, format: (speed) => `${Math.round(speed)} km/h`, more: "faster" },
];

export const knownNumber = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

export function measuresOf(animal: Animal) {
  const all = MEASURES.map((measure) => ({ measure, value: knownNumber(measure.value(animal)) }));
  return {
    known: all.flatMap(({ measure, value }) => (value ? [{ label: measure.label, icon: measure.icon, text: measure.format(value) }] : [])),
    missing: all.filter(({ value }) => !value).map(({ measure }) => measure.label.toLowerCase()),
  };
}

/** "weight, height or top speed" */
export const listOut = (items: string[], joiner = "or") => items.join(", ").replace(/, ([^,]*)$/, ` ${joiner} $1`);

export const knownText = (value?: string | null) => (value && value.trim() && value !== "Unknown" ? value : null);
export const knownList = (values: string[]) => values.filter((value) => knownText(value));
