import type { Animal } from "../types/animal";
import { GitFork, RefreshCw } from "lucide-react";

const RANKS: Array<[string, keyof Animal["classification"]]> = [
  ["Kingdom", "kingdom"],
  ["Phylum", "phylum"],
  ["Class", "className"],
  ["Order", "order"],
  ["Family", "family"],
  ["Genus", "genus"],
  ["Species", "species"],
];

type ClassificationTreeProps = {
  animal: Animal;
  onRefresh?: () => void;
  isRefreshing?: boolean;
};

export function ClassificationTree({ animal, onRefresh, isRefreshing }: ClassificationTreeProps) {
  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3 mb-4">
        <h2 className="page-section-title flex items-center gap-2">
          <GitFork className="h-4 w-4 text-[var(--accent-primary)]" />
          <span>Taxonomic Classification</span>
        </h2>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh taxonomy data"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? "animate-spin text-[var(--accent-primary)]" : ""}`} />
            <span>Update</span>
          </button>
        )}
      </div>

      <dl className="divide-y divide-[var(--border-hairline)]">
        {RANKS.map(([label, key], index) => {
          const val = animal.classification[key];
          const isScientific = key === "genus" || key === "species";
          return (
            <div key={label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <dt className="flex items-center gap-2.5 text-[var(--ink-muted)]">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-surface-muted)] text-[0.65rem] font-bold text-[var(--ink-secondary)]">
                  {index + 1}
                </span>
                <span className="text-xs font-semibold uppercase tracking-[0.12em]">{label}</span>
              </dt>
              <dd
                className={`font-semibold text-[var(--ink-primary)] ${
                  isScientific ? "scientific-name" : ""
                }`}
              >
                {val || "Unknown"}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
