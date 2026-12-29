import type { ReactNode } from "react";
import { Globe, Leaf, Ruler, Shield, Sparkles } from "lucide-react";
import type { Animal } from "../types/animal";
import { isLatinText } from "../services/gbifService";

type CompareRow = {
  label: string;
  icon: ReactNode;
  left: (animal: Animal) => string;
  right: (animal: Animal) => string;
  isScientific?: boolean;
  isStatus?: boolean;
};

function numericValue(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function compareNumbers(left: number | null, right: number | null): "left" | "right" | null {
  if (left === null || right === null || left === right) return null;
  return left > right ? "left" : "right";
}

function nameOf(a: Animal) {
  return isLatinText(a.commonName) ? a.commonName : a.classification?.species || a.scientificName;
}

const ROWS: CompareRow[] = [
  {
    label: "Scientific name",
    icon: <Sparkles className="h-4 w-4" />,
    left: (a) => a.scientificName,
    right: (a) => a.scientificName,
    isScientific: true,
  },
  {
    label: "Taxonomy",
    icon: <Leaf className="h-4 w-4" />,
    left: (a) => [a.classification.className, a.classification.order, a.classification.family].filter((x) => x && x !== "Unknown").join(" · ") || "Unknown",
    right: (a) => [a.classification.className, a.classification.order, a.classification.family].filter((x) => x && x !== "Unknown").join(" · ") || "Unknown",
  },
  {
    label: "Body size",
    icon: <Ruler className="h-4 w-4" />,
    left: (a) => {
      const parts = [
        a.size.lengthCm ? `${a.size.lengthCm} cm length` : null,
        a.size.heightCm ? `${a.size.heightCm} cm height` : null,
        a.size.wingspanCm ? `${a.size.wingspanCm} cm wingspan` : null,
      ].filter(Boolean);
      return parts.length ? parts.join(" · ") : "Unknown";
    },
    right: (a) => {
      const parts = [
        a.size.lengthCm ? `${a.size.lengthCm} cm length` : null,
        a.size.heightCm ? `${a.size.heightCm} cm height` : null,
        a.size.wingspanCm ? `${a.size.wingspanCm} cm wingspan` : null,
      ].filter(Boolean);
      return parts.length ? parts.join(" · ") : "Unknown";
    },
  },
  {
    label: "Weight",
    icon: <Ruler className="h-4 w-4" />,
    left: (a) => (a.weightKg ? `${a.weightKg} kg` : "Unknown"),
    right: (a) => (a.weightKg ? `${a.weightKg} kg` : "Unknown"),
  },
  {
    label: "Average lifespan",
    icon: <Sparkles className="h-4 w-4" />,
    left: (a) => (a.averageLifespanYears ? `${a.averageLifespanYears} years` : "Unknown"),
    right: (a) => (a.averageLifespanYears ? `${a.averageLifespanYears} years` : "Unknown"),
  },
  {
    label: "Diet",
    icon: <Leaf className="h-4 w-4" />,
    left: (a) => a.diet || "Unknown",
    right: (a) => a.diet || "Unknown",
  },
  {
    label: "Activity pattern",
    icon: <Globe className="h-4 w-4" />,
    left: (a) => a.activityPattern || "Unknown",
    right: (a) => a.activityPattern || "Unknown",
  },
  {
    label: "Habitats",
    icon: <Globe className="h-4 w-4" />,
    left: (a) => (a.habitat.length > 0 ? a.habitat.join(", ") : "Unknown"),
    right: (a) => (a.habitat.length > 0 ? a.habitat.join(", ") : "Unknown"),
  },
  {
    label: "Geographic range",
    icon: <Globe className="h-4 w-4" />,
    left: (a) => (a.continents.length > 0 ? a.continents.join(", ") : "Unknown"),
    right: (a) => (a.continents.length > 0 ? a.continents.join(", ") : "Unknown"),
  },
  {
    label: "Conservation",
    icon: <Shield className="h-4 w-4" />,
    left: (a) => a.conservationStatus || "Unknown",
    right: (a) => a.conservationStatus || "Unknown",
    isStatus: true,
  },
];

export function CompareTable({ left, right }: { left: Animal; right: Animal }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      {/* Header Band (Eucalyptus Living Systems ledger header) */}
      <div className="grid grid-cols-1 md:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)] border-b border-[var(--border-strong)] bg-[var(--accent-eucalyptus-soft)] px-4 py-2.5 text-[0.7rem] font-extrabold uppercase tracking-[0.14em] text-[var(--ink-primary)]">
        <div>Comparative Trait</div>
        <div>
          {nameOf(left)}{" "}
          <span className="scientific-name font-normal normal-case tracking-normal text-[var(--ink-secondary)]">
            ({left.scientificName})
          </span>
        </div>
        <div>
          {nameOf(right)}{" "}
          <span className="scientific-name font-normal normal-case tracking-normal text-[var(--ink-secondary)]">
            ({right.scientificName})
          </span>
        </div>
      </div>

      {/* Rows */}
      <div className="divide-y divide-[var(--border-hairline)]">
        {ROWS.map((row) => {
          const winner =
            row.label === "Weight"
              ? compareNumbers(numericValue(left.weightKg), numericValue(right.weightKg))
              : row.label === "Average lifespan"
                ? compareNumbers(
                    numericValue(left.averageLifespanYears),
                    numericValue(right.averageLifespanYears),
                  )
                : row.label === "Body size"
                  ? compareNumbers(numericValue(left.size.lengthCm), numericValue(right.size.lengthCm))
                  : null;

          return (
            <div
              key={row.label}
              className="grid grid-cols-1 md:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)] items-start gap-2 px-4 py-3 text-sm"
            >
              <div className="flex items-center gap-2 font-bold text-xs text-[var(--ink-primary)]">
                <span className="text-[var(--accent-primary)]">{row.icon}</span>
                <span>{row.label}</span>
              </div>

              <div
                className={`text-xs leading-6 ${
                  row.isScientific ? "scientific-name text-sm" : ""
                } ${
                  row.isStatus ? "font-bold text-[var(--accent-primary)]" : "text-[var(--ink-secondary)]"
                }`}
              >
                <span>{row.left(left)}</span>
                {winner === "left" && (
                  <span className="ml-2 compare-winner-pill">greater</span>
                )}
              </div>

              <div
                className={`text-xs leading-6 md:border-l md:border-[var(--border-hairline)] md:pl-4 ${
                  row.isScientific ? "scientific-name text-sm" : ""
                } ${
                  row.isStatus ? "font-bold text-[var(--accent-primary)]" : "text-[var(--ink-secondary)]"
                }`}
              >
                <span>{row.right(right)}</span>
                {winner === "right" && (
                  <span className="ml-2 compare-winner-pill">greater</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
