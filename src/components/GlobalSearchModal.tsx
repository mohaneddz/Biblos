import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import { ecosystems } from "../data/ecosystems";
import { treeOfLife, type TreeNode } from "../data/treeOfLife";
import { sceneFor } from "../data/biomeScenes";
import { assetUrl, getHabitatAssetUrl } from "../services/assetPackLoader";
import { binomialOf, displayNameOf, lineageShapeOf } from "../utils/lineage";
import { shapeOfNode } from "../utils/treeLineage";
import { GroupImage } from "./living/GroupImage";
import { LineageFrame } from "./living/LineageFrame";
import { SpeciesImage } from "./SpeciesImage";
import { searchTreeNodes } from "../utils/treeLayout";
import { previewAnimalFromHit, searchSpeciesLocal } from "../services/speciesStore";
import type { Animal } from "../types/animal";

type SearchResultItem = {
  id: string;
  title: string;
  subtitle: string;
  to: string;
} & (
  | { kind: "species"; animal: Animal }
  | { kind: "clade"; node: TreeNode }
  | { kind: "habitat"; ecosystemId: string }
  | { kind: "page"; asset: string }
);

type GlobalSearchModalProps = {
  open: boolean;
  onClose: () => void;
};

const PAGES: SearchResultItem[] = [
  { id: "page-species", kind: "page", title: "Species", subtitle: "The whole catalogue", to: "/species?realm=All", asset: "specimen/red_fox" },
  { id: "page-tree", kind: "page", title: "Tree of Life", subtitle: "How everything is related", to: "/tree", asset: "botanical/oak" },
  { id: "page-habitats", kind: "page", title: "Habitats", subtitle: "From mountain peaks to ocean trenches", to: "/ecosystems", asset: "botanical/palm" },
  { id: "page-deeptime", kind: "page", title: "Deep time", subtitle: "Dig down through the rock", to: "/explorer?mode=deeptime", asset: "specimen/ammonite" },
  { id: "page-compare", kind: "page", title: "Compare", subtitle: "Two species, side by side", to: "/compare", asset: "specimen/chameleon" },
  { id: "page-ai", kind: "page", title: "Naturalist", subtitle: "Ask a question", to: "/ai", asset: "botanical/orchid" },
];

function ResultThumb({ item }: { item: SearchResultItem }) {
  if (item.kind === "page") return <img src={assetUrl(item.asset)} alt="" className="h-12 w-[3.75rem] shrink-0 object-contain" />;
  if (item.kind === "habitat") {
    return <img src={getHabitatAssetUrl(item.ecosystemId)} alt="" className="h-12 w-[3.75rem] shrink-0 object-cover" style={{ clipPath: `var(--window-${sceneFor(item.ecosystemId).window})` }} />;
  }
  const shape = item.kind === "species" ? lineageShapeOf(item.animal) : shapeOfNode(item.node);
  return (
    <LineageFrame shape={shape} className="h-12 w-[3.75rem] shrink-0">
      {item.kind === "species" ? <SpeciesImage animal={item.animal} className="h-full w-full" fitClassName="h-full w-full object-cover" /> : <GroupImage node={item.node} shape={shape} size="thumbnailUrl" />}
    </LineageFrame>
  );
}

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
      return PAGES;
    }

    const out: SearchResultItem[] = [];

    for (const animal of speciesHits.slice(0, 6)) {
      out.push({
        id: `sp-${animal.id}`,
        kind: "species",
        title: displayNameOf(animal),
        subtitle: binomialOf(animal),
        to: `/species/${animal.id}`,
        animal,
      });
    }

    const clades = searchTreeNodes(treeOfLife, trimmed).slice(0, 3);
    for (const clade of clades) {
      out.push({
        id: `clade-${clade.id}`,
        kind: "clade",
        title: clade.label,
        subtitle: `${clade.rank} on the Tree of Life`,
        to: `/life-class/${clade.id}`,
        node: clade,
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
        subtitle: eco.region,
        to: `/ecosystems/${eco.id}`,
        ecosystemId: eco.id,
      });
    }

    out.push({
      id: "search-all-species",
      kind: "page",
      title: `All species matching “${query.trim()}”`,
      subtitle: "Open in the catalogue",
      to: `/species?realm=All&q=${encodeURIComponent(query.trim())}`,
      asset: "engraving/seed_pod",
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
  const move = (step: number) => {
    const next = (activeIndex + step + items.length) % items.length;
    setActiveIndex(next);
    document.getElementById(`search-option-${next}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="animate-fade-in fixed inset-0 z-[100] flex items-start justify-center bg-[#0b110e]/60 px-4 pt-[10vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Search Biblos" onMouseDown={(event) => event.stopPropagation()} className="reveal-in w-full max-w-[42rem] overflow-hidden rounded-lg bg-[var(--bg-surface)] shadow-[var(--shadow-panel)]">
        <div className="flex items-center gap-4 border-b border-[var(--border-hairline)] px-6 py-4">
          <Search className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls="search-options"
            aria-activedescendant={`search-option-${activeIndex}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") onClose();
              else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                move(event.key === "ArrowDown" ? 1 : -1);
              } else if (event.key === "Enter" && items[activeIndex]) {
                event.preventDefault();
                selectItem(items[activeIndex]);
              } else if (event.key === "Tab") event.preventDefault();
            }}
            placeholder="Search life"
            className="w-full bg-transparent font-display text-[1.5rem] placeholder:text-[var(--ink-muted)]"
          />
          {loading && (
            <span className="spinner-dots text-[var(--ink-muted)]" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          )}
        </div>
        <ul id="search-options" role="listbox" aria-label="Results" className="max-h-[58vh] overflow-y-auto p-3">
          {items.map((item, index) => (
            <li key={item.id} id={`search-option-${index}`} role="option" aria-selected={index === activeIndex}>
              <button
                type="button"
                tabIndex={-1}
                onMouseMove={() => setActiveIndex(index)}
                onClick={() => selectItem(item)}
                className={`flex w-full cursor-pointer items-center gap-5 rounded-md px-3 py-2 text-left ${index === activeIndex ? "is-selected bg-[var(--bg-surface-muted)]" : ""}`}
              >
                <ResultThumb item={item} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[1.14rem] font-medium">{item.title}</span>
                  <span className={`block truncate text-[0.88rem] text-[var(--ink-muted)] ${item.kind === "species" ? "scientific-name" : ""}`}>{item.subtitle}</span>
                </span>
                <ArrowRight className={`h-4 w-4 shrink-0 text-[var(--accent-primary)] ${index === activeIndex ? "" : "opacity-0"}`} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
