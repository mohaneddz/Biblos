import { useState, useEffect, useRef, useMemo } from "react";
import { ChevronDown, Loader2, Search, X } from "lucide-react";
import type { Animal } from "../types/animal";
import { animals } from "../data/animals";
import { getAllCachedSpecies } from "../services/cache";
import { searchSpeciesLocal, previewAnimalFromHit } from "../services/speciesStore";
import { SpeciesImage } from "./SpeciesImage";

type CompareSpeciesSelectProps = {
  label: string;
  selectedId: string;
  selectedAnimal: Animal | null;
  onSelect: (animalId: string, animal?: Animal) => void;
};

export function CompareSpeciesSelect({
  label,
  selectedId,
  selectedAnimal,
  onSelect,
}: CompareSpeciesSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Animal[]>([]);
  const [searching, setSearching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery("");
    }
  }, [isOpen]);

  const defaultAnimals = useMemo(() => {
    const map = new Map<string, Animal>();
    for (const a of animals) map.set(a.id, a);
    for (const a of getAllCachedSpecies()) map.set(a.id, a);
    return [...map.values()];
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setSearchResults(defaultAnimals);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const qLower = query.trim().toLowerCase();

    const localHits = defaultAnimals.filter(
      (a) =>
        a.commonName.toLowerCase().includes(qLower) ||
        a.scientificName.toLowerCase().includes(qLower) ||
        (a.classification?.className && a.classification.className.toLowerCase().includes(qLower)),
    );

    searchSpeciesLocal(query.trim(), 30)
      .then((res) => {
        if (!active) return;
        const dbHits = res.hits.map(previewAnimalFromHit);
        const map = new Map<string, Animal>();
        for (const a of localHits) map.set(a.id, a);
        for (const a of dbHits) {
          if (!map.has(a.id)) map.set(a.id, a);
        }
        setSearchResults([...map.values()]);
      })
      .catch(() => {
        if (active) setSearchResults(localHits);
      })
      .finally(() => {
        if (active) setSearching(false);
      });

    return () => {
      active = false;
    };
  }, [query, defaultAnimals]);

  const displayAnimal = selectedAnimal ?? defaultAnimals.find((a) => a.id === selectedId);

  return (
    <div className={`relative flex flex-col gap-1 min-w-0 ${isOpen ? "z-[100]" : "z-10"}`} ref={containerRef}>
      <span className="text-[0.65rem] font-extrabold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
        {label}
      </span>

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
          isOpen
            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
            : "border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:border-[var(--ink-primary)]"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-md overflow-hidden shrink-0 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
            {displayAnimal ? (
              <SpeciesImage animal={displayAnimal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
            ) : null}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--ink-primary)] truncate">
              {displayAnimal ? displayAnimal.commonName : selectedId}
            </p>
            {displayAnimal?.scientificName && (
              <p className="text-[0.7rem] scientific-name text-[var(--ink-muted)] truncate">
                {displayAnimal.scientificName}
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 text-[var(--ink-muted)] transition-transform shrink-0 ${
            isOpen ? "rotate-180 text-[var(--accent-primary)]" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-[200] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl animate-fade-in">
          <div className="p-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 focus-within:border-[var(--accent-primary)] transition">
              <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search local species index..."
                className="w-full bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none"
              />
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 text-[var(--accent-primary)] animate-spin shrink-0" />
              ) : query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
            {searchResults.length > 0 ? (
              searchResults.map((animal) => {
                const isSelected = animal.id === selectedId;
                return (
                  <button
                    key={animal.id}
                    type="button"
                    onClick={() => {
                      onSelect(animal.id, animal);
                      setIsOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-lg p-2 text-left transition cursor-pointer ${
                      isSelected
                        ? "bg-[var(--accent-primary-soft)] font-semibold"
                        : "hover:bg-[var(--bg-surface-muted)]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-7 w-7 rounded overflow-hidden shrink-0 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
                        <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--ink-primary)] truncate">
                          {animal.commonName}
                        </p>
                        <p className="text-[0.68rem] scientific-name text-[var(--ink-muted)] truncate">
                          {animal.scientificName}
                        </p>
                      </div>
                    </div>
                    <span className="text-[0.62rem] font-bold uppercase tracking-wider text-[var(--ink-muted)] shrink-0">
                      {animal.classification?.className || "Taxon"}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-[var(--ink-muted)]">
                No species found matching &ldquo;{query}&rdquo;.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
