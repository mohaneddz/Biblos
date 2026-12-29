import type { Animal } from "../types/animal";
import { Hourglass, Ruler, Scale, Shield, Gauge, Layers } from "lucide-react";

export function FactGrid({ animal }: { animal: Animal }) {
  const facts = [
    {
      label: "Average Lifespan",
      value: animal.averageLifespanYears ? `${animal.averageLifespanYears} years` : "Unknown",
      icon: Hourglass,
    },
    {
      label: "Weight",
      value: animal.weightKg ? `${animal.weightKg} kg` : "Unknown",
      icon: Scale,
    },
    {
      label: "Length",
      value: animal.size.lengthCm ? `${animal.size.lengthCm} cm` : "Unknown",
      icon: Ruler,
    },
    {
      label: "Height",
      value: animal.size.heightCm ? `${animal.size.heightCm} cm` : "Unknown",
      icon: Ruler,
    },
    {
      label: "Wingspan",
      value: animal.size.wingspanCm ? `${animal.size.wingspanCm} cm` : "Not applicable",
      icon: Ruler,
    },
    {
      label: "Top Speed",
      value: animal.topSpeedKmh ? `${animal.topSpeedKmh} km/h` : "Unknown",
      icon: Gauge,
    },
    {
      label: "Conservation",
      value: animal.conservationStatus || "Unknown",
      icon: Shield,
    },
    ...(animal.geologicalEra
      ? [{ label: "Geological Era", value: animal.geologicalEra, icon: Layers }]
      : []),
    ...(animal.depthZone
      ? [{ label: "Marine Depth Zone", value: animal.depthZone, icon: Layers }]
      : []),
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {facts.map(({ label, value, icon: Icon }) => (
        <div key={label} className="stat-tile relative">
          <div className="flex items-center justify-between gap-2">
            <span className="stat-label">{label}</span>
            <Icon className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
          </div>
          {animal.partial && value === "Unknown" ? (
            <div className="h-5 w-24 rounded bg-[var(--bg-surface-muted)] animate-pulse mt-1" />
          ) : (
            <strong className="mt-1 text-base font-bold text-[var(--ink-primary)]">{value}</strong>
          )}
        </div>
      ))}
    </div>
  );
}
