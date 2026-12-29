import type { Animal } from "../types/animal";
import {
  Feather,
  Gauge,
  Hourglass,
  Layers,
  MoveVertical,
  Ruler,
  Scale,
  Shield,
  Waves,
} from "lucide-react";

function formatLength(cm: number): string {
  if (cm >= 100) {
    const meters = cm / 100;
    return `${meters >= 10 ? meters.toFixed(1) : meters.toFixed(2)} m`;
  }
  return `${Math.round(cm * 10) / 10} cm`;
}

function formatWeight(kg: number): string {
  if (kg >= 1000) {
    return `${(kg / 1000).toFixed(2)} t`;
  }
  if (kg < 1) {
    return `${Math.round(kg * 1000)} g`;
  }
  return `${kg >= 100 ? Math.round(kg).toLocaleString() : Math.round(kg * 10) / 10} kg`;
}

export function FactGrid({ animal }: { animal: Animal }) {
  const facts = [
    {
      label: "Average Lifespan",
      value: animal.averageLifespanYears ? `${animal.averageLifespanYears} yrs` : null,
      sub: "Typical longevity",
      icon: Hourglass,
    },
    {
      label: "Adult Mass",
      value: animal.weightKg ? formatWeight(animal.weightKg) : null,
      sub: "Recorded body weight",
      icon: Scale,
    },
    {
      label: "Body Length",
      value: animal.size.lengthCm ? formatLength(animal.size.lengthCm) : null,
      sub: "Head-to-body / total",
      icon: Ruler,
    },
    {
      label: "Height",
      value: animal.size.heightCm ? formatLength(animal.size.heightCm) : null,
      sub: "Standing / shoulder",
      icon: MoveVertical,
    },
    {
      label: "Wingspan",
      value: animal.size.wingspanCm ? formatLength(animal.size.wingspanCm) : null,
      sub: "Wingtip to wingtip",
      icon: Feather,
    },
    {
      label: "Top Speed",
      value: animal.topSpeedKmh ? `${animal.topSpeedKmh} km/h` : null,
      sub: "Burst locomotion",
      icon: Gauge,
    },
    {
      label: "Conservation",
      value: animal.conservationStatus || null,
      sub: "IUCN Red List tier",
      icon: Shield,
    },
    ...(animal.geologicalEra
      ? [
          {
            label: "Geological Era",
            value: animal.geologicalEra,
            sub: "Fossil horizon",
            icon: Layers,
          },
        ]
      : []),
    ...(animal.depthZone
      ? [
          {
            label: "Ocean Depth Zone",
            value: animal.depthZone,
            sub: "Pelagic / abyssal band",
            icon: Waves,
          },
        ]
      : []),
  ];

  // Visual human scale reference (175 cm human)
  const primaryDimCm = animal.size.lengthCm || animal.size.heightCm || animal.size.wingspanCm || null;
  const primaryDimLabel = animal.size.lengthCm
    ? "Body length"
    : animal.size.heightCm
      ? "Height"
      : animal.size.wingspanCm
        ? "Wingspan"
        : null;
  const humanCm = 175;
  const maxBarCm = primaryDimCm ? Math.max(primaryDimCm, humanCm) : humanCm;
  const animalPct = primaryDimCm ? Math.max(4, Math.min(100, (primaryDimCm / maxBarCm) * 100)) : 0;
  const humanPct = Math.max(4, Math.min(100, (humanCm / maxBarCm) * 100));
  const ratio = primaryDimCm ? primaryDimCm / humanCm : null;

  return (
    <div className="space-y-5">
      {primaryDimCm && primaryDimLabel && (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                <Ruler className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">
                  Human Scale Comparison
                </h3>
                <p className="text-[0.72rem] text-[var(--ink-muted)]">
                  {primaryDimLabel} relative to an average adult human (1.75 m)
                </p>
              </div>
            </div>
            {ratio !== null && (
              <span className="rounded-full bg-[var(--accent-primary-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent-primary)]">
                {ratio >= 1 ? `${ratio.toFixed(1)}× human` : `${Math.round(ratio * 100)}% of human`}
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-bold text-[var(--ink-primary)]">{animal.commonName}</span>
                <span className="font-mono font-bold text-[var(--accent-primary)]">
                  {formatLength(primaryDimCm)}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500"
                  style={{ width: `${animalPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-[var(--ink-secondary)]">Adult Human</span>
                <span className="font-mono text-[var(--ink-muted)]">1.75 m</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--ink-muted)]/45 transition-all duration-500"
                  style={{ width: `${humanPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(({ label, value, sub, icon: Icon }) => (
          <div
            key={label}
            className="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--accent-primary)]/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  {label}
                </span>
                <div className="mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] tabular-nums">
                  {value ?? <span className="text-[var(--ink-muted)]/50 font-semibold">—</span>}
                </div>
                <p className="mt-1 text-[0.72rem] text-[var(--ink-muted)]">{sub}</p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                <Icon className="h-4 w-4" />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
