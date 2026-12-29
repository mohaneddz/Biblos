import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  ListTree,
  Orbit,
  Search,
  X,
} from "lucide-react";
import { InteractiveTreeCanvas, renderTreeNodeIcon } from "../components/InteractiveTreeCanvas";
import { PageHeader } from "../components/PageHeader";
import {
  collectExpandableNodeIds,
  findNodePath,
  speciesForTreeNode,
  treeOfLife,
  type TreeNode,
} from "../data/treeOfLife";
import { searchTreeNodes, type TreeLayoutMode } from "../utils/treeLayout";

type ViewMode = "tree" | "list";

const QUICK_CLADES = [
  { id: "metazoa", label: "Animalia (Metazoa)" },
  { id: "plantae", label: "Plantae" },
  { id: "fungi", label: "Fungi" },
  { id: "protists", label: "Protist-grade" },
  { id: "bacteria", label: "Bacteria" },
  { id: "archaea", label: "Archaea" },
] as const;

function TreeRow({
  node,
  expandedIds,
  highlightedIds,
  selectedId,
  onExpand,
  onSelect,
}: {
  node: TreeNode;
  expandedIds: Set<string>;
  highlightedIds: Set<string>;
  selectedId: string | null;
  onExpand: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const hasChildren = (node.children?.length ?? 0) > 0;
  const isExpanded = expandedIds.has(node.id);
  const isHighlighted = highlightedIds.has(node.id);
  const isSelected = selectedId === node.id;
  const matches = speciesForTreeNode(node).length;

  return (
    <div className="grid gap-2.5">
      <div
        onClick={() => {
          onSelect(node.id);
          if (hasChildren) onExpand(node.id);
        }}
        className={`tree-card grid gap-3 rounded-xl border px-3.5 py-3 transition lg:grid-cols-[minmax(0,1fr)_auto] ${
          isHighlighted || isSelected
            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
            : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--accent-primary)]">
            {renderTreeNodeIcon(node, "h-4 w-4")}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-bold text-[var(--ink-primary)]">{node.label}</p>
              <span className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-[var(--ink-muted)]">
                {node.rank}
              </span>
              {matches > 0 && <span className="tag-chip">{matches} curated</span>}
            </div>
            <p className="mt-0.5 text-xs leading-5 text-[var(--ink-secondary)]">
              {node.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasChildren && (
            <button
              type="button"
              className="ghost-button !rounded-lg !min-h-8 !px-3 text-xs"
              onClick={(e) => {
                e.stopPropagation();
                onExpand(node.id);
              }}
            >
              {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              {isExpanded ? "Collapse" : "Expand"}
            </button>
          )}
          <Link
            to={`/life-class/${node.id}`}
            onClick={(e) => e.stopPropagation()}
            className="primary-button !rounded-lg !min-h-8 !px-3 text-xs"
          >
            Explore
          </Link>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div className="grid gap-2.5 pl-4 border-l border-[var(--border-strong)] ml-4">
          {node.children?.map((child) => (
            <TreeRow
              key={child.id}
              node={child}
              expandedIds={expandedIds}
              highlightedIds={highlightedIds}
              selectedId={selectedId}
              onExpand={onExpand}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function TreeOfLife() {
  const initialExpanded = useMemo(() => new Set(["life", "eukaryota", "metazoa", "chordata"]), []);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(initialExpanded);
  const [selectedId, setSelectedId] = useState<string | null>("metazoa");
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showImages, setShowImages] = useState(true);
  const [showRanks, setShowRanks] = useState(true);
  const [highlightLineage, setHighlightLineage] = useState(true);

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("biblos.tree-of-life.view");
      if (saved === "tree" || saved === "list") return saved;
    }
    return "tree";
  });

  const [layoutMode, setLayoutMode] = useState<TreeLayoutMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("biblos.tree-of-life.layout");
      if (saved === "cladogram" || saved === "radial") return saved;
    }
    return "cladogram";
  });

  const expandableIds = useMemo(() => collectExpandableNodeIds(treeOfLife), []);
  const searchResults = useMemo(() => searchTreeNodes(treeOfLife, searchQuery), [searchQuery]);
  const highlightedIds = useMemo(() => new Set(searchResults.map((n) => n.id)), [searchResults]);

  const switchViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("biblos.tree-of-life.view", mode);
    }
  };

  const switchLayoutMode = (mode: TreeLayoutMode) => {
    setLayoutMode(mode);
    switchViewMode("tree");
    if (typeof window !== "undefined") {
      window.localStorage.setItem("biblos.tree-of-life.layout", mode);
    }
  };

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const focusClade = useCallback((id: string) => {
    const path = findNodePath(treeOfLife, id);
    if (path) {
      setExpandedIds((current) => {
        const next = new Set(current);
        for (let i = 0; i < path.length - 1; i += 1) {
          next.add(path[i].id);
        }
        return next;
      });
    }
    setSelectedId(id);
    setFocusRequest({ id, nonce: Date.now() });
  }, []);

  return (
    <div className="page-frame">
      <PageHeader
        eyebrow="PHYLOGENETIC & TAXONOMIC EXPLORER"
        title="Tree of Life"
        description="Navigate domains, kingdoms, and major clades interactively. Toggle between Cladogram, Radial Canopy, and structured Taxonomic Outline."
        storageKey="tree-of-life"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="ghost-button !rounded-lg !min-h-8 !px-3 text-xs"
              onClick={() => setExpandedIds(new Set(expandableIds))}
            >
              Expand all
            </button>
            <button
              type="button"
              className="ghost-button !rounded-lg !min-h-8 !px-3 text-xs"
              onClick={() => {
                setExpandedIds(new Set(["life"]));
                setSelectedId("life");
              }}
            >
              Collapse all
            </button>
          </div>
        }
      />

      {/* 2-Column Layout: Left Controls Rail + Right Interactive Tree/List Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[14.5rem_minmax(0,1fr)] items-start">
        {/* ── LEFT CONTROL RAIL (matches 04_Tree_of_Life.png) ─────────────────── */}
        <aside className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-5">
          {/* Tree View Mode Selector */}
          <div>
            <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-2">
              Tree View
            </p>
            <div className="grid gap-1">
              <button
                type="button"
                aria-pressed={viewMode === "tree" && layoutMode === "cladogram"}
                onClick={() => switchLayoutMode("cladogram")}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  viewMode === "tree" && layoutMode === "cladogram"
                    ? "bg-[var(--accent-primary)] text-white"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" /> Cladogram
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "tree" && layoutMode === "radial"}
                onClick={() => switchLayoutMode("radial")}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  viewMode === "tree" && layoutMode === "radial"
                    ? "bg-[var(--accent-primary)] text-white"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                }`}
              >
                <Orbit className="h-3.5 w-3.5" /> Radial Canopy
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => switchViewMode("list")}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  viewMode === "list"
                    ? "bg-[var(--accent-primary)] text-white"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                }`}
              >
                <ListTree className="h-3.5 w-3.5" /> Taxonomic Outline
              </button>
            </div>
          </div>

          {/* Display Options */}
          {viewMode === "tree" && (
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-2">
                Display
              </p>
              <div className="space-y-2 text-xs text-[var(--ink-secondary)]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showImages}
                    onChange={(e) => setShowImages(e.target.checked)}
                    className="accent-[var(--accent-primary)] rounded"
                  />
                  <span>Show specimen thumbnails</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRanks}
                    onChange={(e) => setShowRanks(e.target.checked)}
                    className="accent-[var(--accent-primary)] rounded"
                  />
                  <span>Show taxonomy ranks</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={highlightLineage}
                    onChange={(e) => setHighlightLineage(e.target.checked)}
                    className="accent-[var(--accent-primary)] rounded"
                  />
                  <span>Highlight selected lineage</span>
                </label>
              </div>
            </div>
          )}

          {/* Jump to Major Clades */}
          <div className="border-t border-[var(--border-hairline)] pt-4">
            <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-2">
              Major Lineages
            </p>
            <div className="grid gap-1">
              {QUICK_CLADES.map((clade) => (
                <button
                  key={clade.id}
                  type="button"
                  onClick={() => focusClade(clade.id)}
                  className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                    selectedId === clade.id
                      ? "bg-[var(--accent-primary-soft)] font-bold text-[var(--accent-primary)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                  }`}
                >
                  <span>{clade.label}</span>
                  <ChevronRight className="h-3 w-3 opacity-60" />
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* ── MAIN WORKSPACE: SEARCH BAR + TREE CANVAS OR OUTLINE LIST ─────────── */}
        <div className="flex flex-col gap-3 min-w-0">
          {/* Search Clades Input */}
          <div className="relative max-w-lg">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && searchResults.length > 0) {
                  focusClade(searchResults[0].id);
                  setSearchQuery("");
                } else if (e.key === "Escape") {
                  setSearchQuery("");
                }
              }}
              placeholder="Search the tree (e.g. Saurischia, Fungi, Felidae, Archaea)..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-2 pl-10 pr-8 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-30 max-h-60 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl">
                {searchResults.length > 0 ? (
                  searchResults.slice(0, 8).map((match) => (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => {
                        focusClade(match.id);
                        setSearchQuery("");
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-[var(--bg-surface-muted)] transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                        <span className="text-[var(--accent-primary)]">
                          {renderTreeNodeIcon(match, "h-3.5 w-3.5")}
                        </span>
                        {match.label}
                      </span>
                      <span className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                        {match.rank}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-2 text-xs text-[var(--ink-muted)]">No matching clade found.</p>
                )}
              </div>
            )}
          </div>

          {viewMode === "tree" ? (
            <InteractiveTreeCanvas
              root={treeOfLife}
              expandedIds={expandedIds}
              selectedId={selectedId}
              layoutMode={layoutMode}
              showImages={showImages}
              showRanks={showRanks}
              highlightLineage={highlightLineage}
              focusRequest={focusRequest}
              onSelectNode={setSelectedId}
              onToggleExpand={toggleExpand}
              onFocusClade={focusClade}
            />
          ) : (
            <div className="grid gap-2.5">
              <TreeRow
                node={treeOfLife}
                expandedIds={expandedIds}
                highlightedIds={highlightedIds}
                selectedId={selectedId}
                onExpand={toggleExpand}
                onSelect={setSelectedId}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
