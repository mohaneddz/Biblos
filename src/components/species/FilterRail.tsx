import { continents, activityPatterns } from "../../data/discovery";
import type { SpeciesFilterCounts } from "../../services/speciesStore";
import { lineageByShape, type LineageShape } from "../../utils/lineage";
import { filterOptions, optionIcon } from "../optionIcons";
import { Select, type SelectOption } from "../Select";

const ANIMAL_CLASSES: { name: string; label: string; shape: LineageShape }[] = [
  { name: "Mammalia", label: "Mammals", shape: "mammal" },
  { name: "Aves", label: "Birds", shape: "bird" },
  { name: "Reptilia", label: "Reptiles", shape: "reptile" },
  { name: "Amphibia", label: "Amphibians", shape: "amphibian" },
  { name: "Actinopterygii", label: "Bony fish", shape: "fish" },
  { name: "Chondrichthyes", label: "Sharks, rays", shape: "fish" },
  { name: "Insecta", label: "Insects", shape: "insect" },
  { name: "Arachnida", label: "Arachnids", shape: "crustacean" },
  { name: "Cephalopoda", label: "Octopuses", shape: "shell" },
];

export const STATUS_LADDER = [
  { label: "Least Concern", color: "#5E7F58" },
  { label: "Near Threatened", color: "#B99A45" },
  { label: "Vulnerable", color: "#CC8438" },
  { label: "Endangered", color: "#CB5A42" },
  { label: "Critically Endangered", color: "#A32F2A" },
  { label: "Extinct", color: "#7D7263" },
] as const;

export const SIZE_BUCKETS = {
  tiny: { label: "Tiny (< 10 cm)", maxLengthCm: 10 },
  small: { label: "Small (10–50 cm)", minLengthCm: 10, maxLengthCm: 50 },
  medium: { label: "Medium (50 cm–2 m)", minLengthCm: 50, maxLengthCm: 200 },
  large: { label: "Large (2–5 m)", minLengthCm: 200, maxLengthCm: 500 },
  giant: { label: "Giant (> 5 m)", minLengthCm: 500 },
} as const;

export const WEIGHT_BUCKETS = {
  featherlight: { label: "Under 1 kg", maxWeightKg: 1 },
  light: { label: "1–20 kg", minWeightKg: 1, maxWeightKg: 20 },
  heavy: { label: "20–200 kg", minWeightKg: 20, maxWeightKg: 200 },
  massive: { label: "Over 200 kg", minWeightKg: 200 },
} as const;

export const LIFESPAN_BUCKETS = {
  short: { label: "Under 5 yrs", maxLifespanYears: 5 },
  moderate: { label: "5–20 yrs", minLifespanYears: 5, maxLifespanYears: 20 },
  long: { label: "20–50 yrs", minLifespanYears: 20, maxLifespanYears: 50 },
  ancient: { label: "Over 50 yrs", minLifespanYears: 50 },
} as const;

export const SPEED_BUCKETS = {
  fast: { label: "Fast (40+ km/h)", minSpeedKmh: 40 },
  veryfast: { label: "Apex (80+ km/h)", minSpeedKmh: 80 },
} as const;

function bucketOptions(any: string, buckets: Record<string, { label: string }>): SelectOption[] {
  return [
    { value: "", label: any, icon: optionIcon("") },
    ...Object.entries(buckets).map(([value, { label }]) => ({
      value,
      label,
      icon: optionIcon(value),
    })),
  ];
}

const SELECTS = [
  { key: "continent", label: "Region", any: "Anywhere", options: continents as readonly string[] },
  {
    key: "habitat",
    label: "Habitat",
    any: "Any habitat",
    options: ["Rainforest", "Forest", "Savannah", "Grassland", "Desert", "Mountain", "Wetland", "Ocean", "Coast", "Tundra"],
  },
  {
    key: "diet",
    label: "Diet",
    any: "Any diet",
    options: ["Carnivore", "Herbivore", "Omnivore", "Insectivore", "Piscivore", "Filter Feeder", "Photosynthetic", "Saprotrophic"],
  },
  { key: "activity", label: "Active", any: "Day or night", options: activityPatterns as readonly string[] },
] as const;

const MEASURE_SELECTS = [
  { key: "size", label: "Size", options: bucketOptions("Any size", SIZE_BUCKETS) },
  { key: "weight", label: "Weight", options: bucketOptions("Any weight", WEIGHT_BUCKETS) },
  { key: "lifespan", label: "Lifespan", options: bucketOptions("Any lifespan", LIFESPAN_BUCKETS) },
  { key: "speed", label: "Speed", options: bucketOptions("Any speed", SPEED_BUCKETS) },
] as const;

const compact = (count: number | undefined) =>
  typeof count !== "number" ? "" : count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);

type FilterRailProps = {
  values: Record<
    "class" | "status" | "continent" | "habitat" | "diet" | "activity" | "size" | "weight" | "lifespan" | "speed",
    string
  >;
  showClasses: boolean;
  counts: SpeciesFilterCounts | null;
  onChange: (key: string, value: string) => void;
};

export function FilterRail({ values, showClasses, counts, onChange }: FilterRailProps) {
  return (
    <div className="grid gap-8">
      {showClasses && (
        <section>
          <h2 className="rail-heading">Class</h2>
          <div className="grid grid-cols-3 gap-x-2 gap-y-4">
            {ANIMAL_CLASSES.map(({ name, label, shape }) => {
              const active = values.class === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={active}
                  title={`${name}${counts?.classes[name] ? `, ${counts.classes[name].toLocaleString()} species` : ""}`}
                  onClick={() => onChange("class", active ? "" : name)}
                  className={`shape-toggle group flex cursor-pointer flex-col items-center gap-1.5 ${active ? "is-active" : ""} ${values.class && !active ? "is-dimmed" : ""}`}
                >
                  <span
                    aria-hidden="true"
                    className="shape-token h-10 w-12"
                    style={{ clipPath: `var(--shape-${shape})`, backgroundColor: lineageByShape(shape).tint }}
                  />
                  <span className="text-center text-[0.74rem] font-medium leading-tight">{label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h2 className="rail-heading">Conservation</h2>
        <ul>
          {STATUS_LADDER.map(({ label, color }) => {
            const active = values.status === label;
            return (
              <li key={label}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange("status", active ? "" : label)}
                  className={`flex w-full cursor-pointer items-center gap-2.5 py-[0.3rem] text-left text-[0.86rem] hover:text-[var(--accent-primary)] ${active ? "font-bold" : values.status ? "text-[var(--ink-muted)]" : ""}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-3 w-3 shrink-0 transition-transform [border-radius:0_70%_0_70%] ${active ? "scale-[1.45] rotate-12" : ""}`}
                    style={{ backgroundColor: color }}
                  />
                  <span className="flex-1">{label}</span>
                  <span className="text-[0.76rem] text-[var(--ink-muted)] tabular-nums">{compact(counts?.statuses[label])}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="grid gap-3.5">
        <h2 className="rail-heading mb-0">Ecology</h2>
        {SELECTS.map(({ key, label, any, options }) => (
          <label key={key} className="grid grid-cols-[4.4rem_1fr] items-center text-[0.86rem]">
            <span className="text-[var(--ink-muted)]">{label}</span>
            <Select aria-label={label} value={values[key]} options={filterOptions(any, options)} onChange={(value) => onChange(key, value)} className={values[key] ? "font-bold" : ""} />
          </label>
        ))}
      </section>

      <section className="grid gap-3.5">
        <h2 className="rail-heading mb-0">Measurements</h2>
        {MEASURE_SELECTS.map(({ key, label, options }) => (
          <label key={key} className="grid grid-cols-[4.4rem_1fr] items-center text-[0.86rem]">
            <span className="text-[var(--ink-muted)]">{label}</span>
            <Select aria-label={label} value={values[key]} options={options} onChange={(value) => onChange(key, value)} className={values[key] ? "font-bold" : ""} />
          </label>
        ))}
      </section>
    </div>
  );
}
