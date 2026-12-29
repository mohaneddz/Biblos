import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Compass,
  GitFork,
  Layers,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { ecosystems } from "../data/ecosystems";
import { treeOfLife } from "../data/treeOfLife";
import { searchTreeNodes } from "../utils/treeLayout";
import { previewAnimalFromHit, searchSpeciesLocal } from "../services/speciesStore";
import type { Animal } from "../types/animal";

type SearchResultItem = {
  id: string;
  kind: "species" | "clade" | "habitat" | "action";
  title: string;
  subtitle: string;
  to: string;
  image?: string;
};

type GlobalSearchModalProps = {
  open: boolean;
  onClose: () => void;
};

const QUICK_ROUTES: SearchResultItem[] = [
  { id: "route-species", kind: "action", title: "Species Catalogue", subtitle: "Browse & filter 20,000+ local records", to: "/species" },
  { id: "route-tree", kind: "action", title: "Tree of Life", subtitle: "Interactive phylogenetic & taxonomic explorer", to: "/tree" },
  { id: "route-deeptime", kind: "action", title: "Deep Time Explorer", subtitle: "Geological eras & prehistoric fossil records", to: "/explorer?mode=deeptime" },
  { id: "route-habitats", kind: "action", title: "Habitats & Biomes", subtitle: "Explore 18 global terrestrial and marine ecosystems", to: "/ecosystems" },
  { id: "route-compare", kind: "action", title: "Comparative Laboratory", subtitle: "Side-by-side traits, scale, and ancestry", to: "/compare" },
  { id: "route-ai", kind: "action", title: "AI Naturalist", subtitle: "Ask biology & taxonomy questions grounded in local data", to: "/ai" },
];

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [speciesHits, setSpeciesHits] = useState<Animal[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setSpeciesHits([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void searchSpeciesLocal(trimmed, 8, 0)
        .then((res) => {
          if (cancelled) return;
          setSpeciesHits(res.hits.map(previewAnimalFromHit));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 110);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const items = useMemo<SearchResultItem[]>(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return QUICK_ROUTES;
    }

    const out: SearchResultItem[] = [];

    for (const animal of speciesHits.slice(0, 6)) {
      out.push({
        id: `sp-${animal.id}`,
        kind: "species",
        title: animal.commonName || animal.scientificName,
        subtitle: `${animal.scientificName}${animal.classification.className ? ` · ${animal.classification.className}` : ""}`,
        to: `/species/${animal.id}`,
        image: animal.heroImage || animal.images[0],
      });
    }

    const clades = searchTreeNodes(treeOfLife, trimmed).slice(0, 3);
    for (const clade of clades) {
      out.push({
        id: `clade-${clade.id}`,
        kind: "clade",
        title: clade.label,
        subtitle: `${clade.rank} · Tree of Life`,
        to: `/life-class/${clade.id}`,
      });
    }

    const matchedHabitats = ecosystems
      .filter(
        (eco) =>
          eco.title.toLowerCase().includes(trimmed) ||
          eco.region.toLowerCase().includes(trimmed) ||
          eco.subtitle.toLowerCase().includes(trimmed),
      )
      .slice(0, 3);
    for (const eco of matchedHabitats) {
      out.push({
        id: `hab-${eco.id}`,
        kind: "habitat",
        title: eco.title,
        subtitle: `Habitat · ${eco.region}`,
        to: `/ecosystems/${eco.id}`,
      });
    }

    out.push({
      id: "search-all-species",
      kind: "action",
      title: `Search all species for "${query.trim()}"`,
      subtitle: "Open full Species Catalogue with filters",
      to: `/species?q=${encodeURIComponent(query.trim())}`,
    });

    return out;
  }, [query, speciesHits]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length, query]);

  if (!open) return null;

  const selectItem = (item: SearchResultItem) => {
    onClose();
    navigate(item.to);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/55 px-4 pt-[11vh] backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global Encyclopedia Search"
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl animate-zoom-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-[var(--accent-primary)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
              } else if (e.key === "Enter" && items[activeIndex]) {
                e.preventDefault();
                selectItem(items[activeIndex]);
              }
            }}
            placeholder="Search species, scientific names, clades, habitats, or eras..."
            className="w-full bg-transparent text-[0.95rem] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
          />
          {loading && (
            <span className="text-xs text-[var(--ink-muted)] shrink-0">Searching...</span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2">
          {!query.trim() && (
            <p className="px-3 pb-1.5 pt-1 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[var(--ink-muted)]">
              Quick Navigation
            </p>
          )}

          {items.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectItem(item)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
                  isActive
                    ? "bg-[var(--accent-primary-soft)] text-[var(--ink-primary)]"
                    : "hover:bg-[var(--bg-surface-muted)]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt=""
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="h-9 w-9 shrink-0 rounded-lg object-cover border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--accent-primary)]">
                      {item.kind === "clade" ? (
                        <GitFork className="h-4 w-4" />
                      ) : item.kind === "habitat" ? (
                        <Layers className="h-4 w-4" />
                      ) : item.kind === "species" ? (
                        <Sparkles className="h-4 w-4" />
                      ) : (
                        <Compass className="h-4 w-4" />
                      )}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {item.title}
                    </p>
                    <p
                      className={`truncate text-xs text-[var(--ink-muted)] ${
                        item.kind === "species" ? "scientific-name" : ""
                      }`}
                    >
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                    {item.kind}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-4 py-2 text-[0.72rem] text-[var(--ink-muted)]">
          <span>↑↓ navigate · Enter open · Esc close</span>
          <span>Local FTS5 Catalog + Taxonomy + Habitats</span>
        </div>
      </div>
    </div>
  );
}
