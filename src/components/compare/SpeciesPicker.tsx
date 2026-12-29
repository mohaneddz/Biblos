import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Loader2, Search } from "lucide-react";
import { animals } from "../../data/animals";
import { getAllCachedSpecies } from "../../services/cache";
import { previewAnimalFromHit, searchSpeciesLocal } from "../../services/speciesStore";
import type { Animal } from "../../types/animal";
import { binomialOf, displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { LineageFrame } from "../living/LineageFrame";
import { SpeciesImage } from "../SpeciesImage";

type SpeciesPickerProps = {
  label: string;
  animal: Animal;
  align: "left" | "right";
  onSelect: (animal: Animal) => void;
};

/** The specimen's name doubles as the control that swaps it for another one. */
export function SpeciesPicker({ label, animal, align, onSelect }: SpeciesPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Animal[]>([]);
  const [searching, setSearching] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const bundled = useMemo(
    () => [...new Map([...animals, ...getAllCachedSpecies()].map((entry) => [entry.id, entry])).values()],
    [],
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    inputRef.current?.focus();
    const handlePointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handlePointer);
    return () => document.removeEventListener("mousedown", handlePointer);
  }, [open]);

  useEffect(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      setResults(bundled);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const local = bundled.filter((entry) =>
      `${entry.commonName} ${entry.scientificName} ${entry.classification.className}`.toLowerCase().includes(term),
    );
    searchSpeciesLocal(term, 30)
      .then((response) => {
        if (!active) return;
        const merged = new Map(local.map((entry) => [entry.id, entry]));
        for (const hit of response.hits) {
          if (!merged.has(hit.id)) merged.set(hit.id, previewAnimalFromHit(hit));
        }
        setResults([...merged.values()]);
      })
      .catch(() => active && setResults(local))
      .finally(() => active && setSearching(false));
    return () => {
      active = false;
    };
  }, [query, bundled]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const options = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const index = options.indexOf(document.activeElement as HTMLButtonElement) + step;
    if (index < 0) inputRef.current?.focus();
    else options[Math.min(index, options.length - 1)]?.focus();
  };

  return (
    <div ref={rootRef} className={`relative ${open ? "z-50" : "z-10"}`} onKeyDown={open ? handleKeyDown : undefined}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-label={`${label}: ${displayNameOf(animal)}. Choose another species`}
        onClick={() => setOpen((previous) => !previous)}
        className={`group/name flex w-full cursor-pointer items-baseline gap-2 ${align === "right" ? "justify-end text-right" : "text-left"}`}
      >
        <span className="font-display text-[clamp(1.9rem,3.1vw,3.1rem)] font-medium leading-[1.02] tracking-[-0.025em] text-balance group-hover/name:text-[var(--accent-primary)]">
          {displayNameOf(animal)}
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-[var(--accent-primary)] transition-transform ${open ? "rotate-180" : "group-hover/name:translate-y-0.5"}`} />
      </button>
      <p className={`scientific-name mt-1 text-[1.02rem] text-[var(--ink-muted)] ${align === "right" ? "pr-7 text-right" : ""}`}>{binomialOf(animal)}</p>

      {open && (
        <div
          className={`reveal-in absolute top-full mt-3 w-[23rem] rounded-lg bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-strong)] ${align === "right" ? "right-0" : "left-0"}`}
        >
          <label className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3">
            {searching ? <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" /> : <Search className="h-4 w-4 text-[var(--ink-muted)]" />}
            <span className="sr-only">Find a species</span>
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Common or Latin name"
              className="w-full bg-transparent text-[0.9rem] placeholder:text-[var(--ink-muted)]"
            />
          </label>
          <ul ref={listRef} className="max-h-72 overflow-y-auto p-2">
            {results.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(entry);
                    close();
                  }}
                  className={`group flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-[var(--bg-surface-muted)] ${entry.id === animal.id ? "text-[var(--accent-primary)]" : ""}`}
                >
                  <LineageFrame shape={lineageShapeOf(entry)} plain className="h-10 w-12 shrink-0">
                    <SpeciesImage animal={entry} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                  </LineageFrame>
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9rem] font-semibold">{displayNameOf(entry)}</span>
                    <span className="scientific-name block truncate text-[0.82rem] text-[var(--ink-muted)]">{binomialOf(entry)}</span>
                  </span>
                </button>
              </li>
            ))}
            {results.length === 0 && !searching && (
              <li className="px-3 py-5 text-[0.88rem] text-[var(--ink-muted)]">Nothing by that name. Try the genus, or part of the common name.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
