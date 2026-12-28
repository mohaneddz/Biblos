import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { GitFork, ListTree, Search, X } from "lucide-react";
import {
  BinocularsIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from "../components/icons";
import { InteractiveTreeCanvas, renderTreeNodeIcon } from "../components/InteractiveTreeCanvas";
import {
  collectExpandableNodeIds,
  findNodePath,
  speciesForTreeNode,
  treeOfLife,
  type TreeNode,
} from "../data/treeOfLife";
import { PageHeader } from "../components/PageHeader";
import { searchTreeNodes } from "../utils/treeLayout";

type ViewMode = "tree" | "list";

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
    <div className="grid gap-3">
      <div
        onClick={() => {
          onSelect(node.id);
          if (hasChildren) {
            onExpand(node.id);
          }
        }}
        className={`tree-card grid gap-3 rounded-[1.15rem] border px-3 py-3 transition lg:grid-cols-[minmax(0,1fr)_auto] ${
          isHighlighted || isSelected
            ? "border-app-accent/45 bg-app-accent/[0.08] shadow-[0_0_24px_rgba(221,191,135,0.08)]"
            : "border-white/8 bg-white/[0.02] hover:border-app-accent/20 hover:bg-white/[0.03]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/20 text-app-accent">
            {renderTreeNodeIcon(node, "h-4 w-4")}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-app-text">{node.label}</p>
              <span className="text-[0.68rem] uppercase tracking-[0.18em] text-app-soft">{node.rank}</span>
              {matches > 0 ? <span className="tag-chip">{matches} species</span> : null}
            </div>
            <p className="mt-1 text-sm leading-6 text-app-muted">{node.description}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasChildren ? (
            <button
              type="button"
              className="ghost-button min-h-10 px-4 text-sm cursor-pointer select-none"
              onClick={(e) => {
                e.stopPropagation();
                onExpand(node.id);
              }}
            >
              {isExpanded ? <ChevronDownIcon className="h-4 w-4" /> : <ChevronRightIcon className="h-4 w-4" />}
              {isExpanded ? "Collapse" : "Expand"}
            </button>
          ) : null}
          <Link
            to={`/life-class/${node.id}`}
            onClick={(e) => e.stopPropagation()}
            className="primary-button min-h-10 px-4 text-sm cursor-pointer select-none"
          >
            <BinocularsIcon className="h-4 w-4" />
            Explore
          </Link>
        </div>
      </div>

      {hasChildren && isExpanded ? (
        <div className="grid gap-3 pl-4 border-l border-white/10 ml-[1.125rem] relative">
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
      ) : null}
    </div>
  );
}

export default function TreeOfLife() {
  const initialExpanded = useMemo(() => new Set(["life", "eukaryota", "metazoa", "chordata"]), []);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(initialExpanded);
  const [selectedId, setSelectedId] = useState<string | null>("chordata");
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("biblos.tree-of-life.view");
      if (saved === "tree" || saved === "list") {
        return saved;
      }
    }
    return "tree";
  });

  const expandableIds = useMemo(() => collectExpandableNodeIds(treeOfLife), []);
  const searchResults = useMemo(() => searchTreeNodes(treeOfLife, searchQuery), [searchQuery]);
  const highlightedIds = useMemo(
    () => new Set(searchResults.map((node) => node.id)),
    [searchResults],
  );

  const switchViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("biblos.tree-of-life.view", mode);
    }
  };

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const focusClade = useCallback((id: string) => {
    const path = findNodePath(treeOfLife, id);
    if (path) {
      setExpandedIds((current) => {
        const next = new Set(current);
        // Expand every ancestor so the target node is guaranteed visible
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
        title="Tree of Life"
        description={
          <>
            Explore the evolutionary canopy interactively or switch to the structured taxonomy list. Click any clade to trace its lineage, expand branches, or jump into its dedicated Life Class page.
          </>
        }
        storageKey="tree-of-life"
      />

      <section className="grid gap-4">
        <div className="page-card rounded-[1.7rem] p-4 md:p-5">
          {/* Unified Toolbar: Search + Expand/Collapse + View Toggle */}
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-app-soft" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchResults.length > 0) {
                    focusClade(searchResults[0].id);
                  } else if (e.key === "Escape") {
                    setSearchQuery("");
                  }
                }}
                placeholder="Jump to a clade, class, or order (e.g. Saurischia, Felidae)..."
                className="w-full rounded-full border border-white/10 bg-black/30 py-2.5 pl-10 pr-9 text-sm text-app-text placeholder:text-app-soft focus:border-app-accent/45 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-app-soft hover:bg-white/10 hover:text-white transition cursor-pointer"
                  title="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Quick Jump Dropdown */}
              {searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-[calc(100%+0.45rem)] z-30 max-h-64 overflow-y-auto rounded-2xl border border-white/12 bg-[#0c120e]/96 p-1.5 backdrop-blur-xl shadow-2xl">
                  {searchResults.length > 0 ? (
                    searchResults.slice(0, 8).map((match) => (
                      <button
                        key={match.id}
                        type="button"
                        onClick={() => {
                          focusClade(match.id);
                          setSearchQuery("");
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm text-app-text hover:bg-white/8 transition cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="text-app-accent shrink-0">
                            {renderTreeNodeIcon(match, "h-4 w-4")}
                          </span>
                          <span className="truncate font-medium">{match.label}</span>
                        </span>
                        <span className="shrink-0 text-[0.68rem] uppercase tracking-[0.16em] text-app-soft">
                          {match.rank}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="px-3 py-2.5 text-xs text-app-soft">
                      No matching branch in the Tree of Life.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="ghost-button !min-h-10 !px-3.5 !py-2 text-xs cursor-pointer select-none"
                onClick={() => setExpandedIds(new Set(expandableIds))}
              >
                Expand all
              </button>
              <button
                type="button"
                className="ghost-button !min-h-10 !px-3.5 !py-2 text-xs cursor-pointer select-none"
                onClick={() => {
                  setExpandedIds(new Set(["life"]));
                  setSelectedId("life");
                }}
              >
                Collapse all
              </button>

              <div
                role="group"
                aria-label="Tree of Life view mode"
                className="inline-flex items-center rounded-full border border-white/12 bg-black/35 p-1"
              >
                <button
                  type="button"
                  onClick={() => switchViewMode("tree")}
                  aria-pressed={viewMode === "tree"}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer select-none ${
                    viewMode === "tree"
                      ? "bg-gradient-to-r from-[#c9a45c]/90 to-[#6f8f57]/90 text-[#fff8ec] shadow-sm"
                      : "text-app-muted hover:text-white"
                  }`}
                >
                  <GitFork className="h-3.5 w-3.5" />
                  Tree View
                </button>
                <button
                  type="button"
                  onClick={() => switchViewMode("list")}
                  aria-pressed={viewMode === "list"}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer select-none ${
                    viewMode === "list"
                      ? "bg-gradient-to-r from-[#c9a45c]/90 to-[#6f8f57]/90 text-[#fff8ec] shadow-sm"
                      : "text-app-muted hover:text-white"
                  }`}
                >
                  <ListTree className="h-3.5 w-3.5" />
                  List View
                </button>
              </div>
            </div>
          </div>

          {viewMode === "tree" ? (
            <InteractiveTreeCanvas
              root={treeOfLife}
              expandedIds={expandedIds}
              selectedId={selectedId}
              focusRequest={focusRequest}
              onSelectNode={setSelectedId}
              onToggleExpand={toggleExpand}
              onFocusClade={focusClade}
            />
          ) : (
            <div className="grid gap-3">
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
      </section>
    </div>
  );
}
