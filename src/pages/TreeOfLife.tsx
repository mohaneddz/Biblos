import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight, Search, X } from "lucide-react";
import { GroupImage } from "../components/living/GroupImage";
import { LineageFrame } from "../components/living/LineageFrame";
import { FieldNotes } from "../components/tree/FieldNotes";
import { TreeCanvas } from "../components/TreeCanvas";
import { collectExpandableNodeIds, findNodePath, findTreeNode, treeOfLife, type TreeNode } from "../data/treeOfLife";
import { searchTreeNodes, type TreeLayoutMode } from "../utils/treeLayout";
import { shapeOfNode } from "../utils/treeLineage";

type View = TreeLayoutMode | "outline";

const VIEWS: { id: View; label: string }[] = [
  { id: "cladogram", label: "Tree" },
  { id: "radial", label: "Rings" },
  { id: "outline", label: "Outline" },
];

const VIEW_KEY = "biblos.tree-of-life.view";
const START_OPEN = ["life", "eukaryota", "metazoa", "chordata"];
const START_SELECTED = "metazoa";

function storedView(): View {
  const saved = window.localStorage.getItem(VIEW_KEY);
  return VIEWS.some((view) => view.id === saved) ? (saved as View) : "cladogram";
}

type OutlineProps = {
  node: TreeNode;
  expandedIds: Set<string>;
  selectedId: string | null;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
};

function OutlineBranch({ node, expandedIds, selectedId, onToggle, onSelect }: OutlineProps) {
  const children = node.children ?? [];
  const open = expandedIds.has(node.id);
  const shape = shapeOfNode(node);

  return (
    <li>
      <div className={`flex items-center gap-4 py-2 ${selectedId === node.id ? "is-selected" : ""}`}>
        <button
          type="button"
          disabled={children.length === 0}
          onClick={() => onToggle(node.id)}
          aria-expanded={children.length > 0 ? open : undefined}
          aria-label={`${open ? "Fold" : "Unfold"} ${node.label}`}
          className="quiet-button shrink-0 disabled:invisible"
        >
          <ChevronRight className={`h-4 w-4 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        <button type="button" onClick={() => onSelect(node.id)} className="group flex min-w-0 flex-1 cursor-pointer items-center gap-4 text-left">
          <LineageFrame shape={shape} className="h-12 w-[3.75rem] shrink-0">
            <GroupImage node={node} shape={shape} size="thumbnailUrl" />
          </LineageFrame>
          <span className="min-w-0">
            <span className={`font-display text-[1.14rem] font-medium group-hover:text-[var(--accent-primary)] ${selectedId === node.id ? "text-[var(--accent-primary)]" : ""}`}>{node.label}</span>
            <span className="ml-3 text-[0.82rem] text-[var(--ink-muted)]">{node.rank}</span>
            <span className="line-clamp-1 text-[0.88rem] text-[var(--ink-secondary)]">{node.description}</span>
          </span>
        </button>
      </div>
      {open && children.length > 0 && (
        <ul className="ml-[1.05rem] border-l-2 border-[var(--accent-eucalyptus)] pl-5">
          {children.map((child) => (
            <OutlineBranch key={child.id} node={child} expandedIds={expandedIds} selectedId={selectedId} onToggle={onToggle} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function TreeOfLife() {
  const [expandedIds, setExpandedIds] = useState(() => new Set(START_OPEN));
  const [selectedId, setSelectedId] = useState<string | null>(START_SELECTED);
  // The starting selection is ours, not the reader's, so the tree opens with every branch lit.
  const [picked, setPicked] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{ id: string | null; nonce: number }>({ id: null, nonce: 0 });
  const [query, setQuery] = useState("");
  const [showImages, setShowImages] = useState(true);
  const [showRanks, setShowRanks] = useState(false);
  const [highlightLineage, setHighlightLineage] = useState(true);
  const [view, setView] = useState<View>(storedView);
  const [showNotes, setShowNotes] = useState(() => window.innerWidth >= 1100);

  const expandableIds = useMemo(() => collectExpandableNodeIds(treeOfLife), []);
  const results = useMemo(() => searchTreeNodes(treeOfLife, query).slice(0, 7), [query]);
  const selected = selectedId ? findTreeNode(treeOfLife, selectedId) : null;
  const allOpen = expandedIds.size >= expandableIds.length;

  const changeView = (next: View) => {
    setView(next);
    window.localStorage.setItem(VIEW_KEY, next);
  };

  const frame = useCallback((id: string | null) => setFocusRequest((last) => ({ id, nonce: last.nonce + 1 })), []);

  const toggle = useCallback(
    (id: string) => {
      setExpandedIds((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      });
      frame(id);
    },
    [frame],
  );

  /** Selects a branch, unfolds it along with the path to it, and brings it into frame. */
  const open = useCallback(
    (id: string) => {
      const path = findNodePath(treeOfLife, id) ?? [];
      setExpandedIds((current) => new Set([...current, ...path.filter((step) => step.children?.length).map((step) => step.id)]));
      setSelectedId(id);
      setPicked(true);
      setQuery("");
      frame(id);
    },
    [frame],
  );

  const reset = () => {
    setExpandedIds(new Set(START_OPEN));
    setSelectedId(START_SELECTED);
    setPicked(false);
    setQuery("");
    frame(null);
  };

  const displayOptions: [string, boolean, (next: boolean) => void][] = [
    ["Photographs", showImages, setShowImages],
    ["Rank names", showRanks, setShowRanks],
    ["Light up the lineage", highlightLineage, setHighlightLineage],
  ];

  return (
    <div className="tree-page relative h-full min-h-[38rem] overflow-hidden">
      {view === "outline" ? (
        <div className="absolute inset-0 overflow-y-auto pb-16 pl-6 pr-6 pt-7 sm:pl-10 lg:pl-[27rem] lg:pr-14">
          <ul className="max-w-[56rem]">
            <OutlineBranch node={treeOfLife} expandedIds={expandedIds} selectedId={selectedId} onToggle={toggle} onSelect={open} />
          </ul>
        </div>
      ) : (
        <TreeCanvas
          root={treeOfLife}
          expandedIds={expandedIds}
          selectedId={selectedId}
          layoutMode={view}
          showImages={showImages}
          showRanks={showRanks}
          highlightLineage={highlightLineage}
          fadeUnrelated={picked}
          focusRequest={focusRequest}
          onOpen={open}
          onToggle={toggle}
          onReset={reset}
          reserveRight={showNotes ? 370 : 0}
        />
      )}

      <div className={`pointer-events-none absolute left-0 top-0 z-20 w-full max-w-[24rem] px-6 pt-6 sm:px-10 lg:pl-14 lg:pr-0 ${view === "outline" ? "max-lg:hidden" : ""}`}>
        <div className="pointer-events-auto">
          <h1 className="tree-label font-display text-[clamp(2.4rem,4vw,3.8rem)] font-medium leading-[0.96] tracking-[-0.028em]">Tree of Life</h1>

          <div className="relative mt-4">
            <label className="flex items-center gap-2.5 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] pb-1.5 focus-within:border-[var(--accent-primary)]">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
              <span className="sr-only">Find a branch</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && results[0]) open(results[0].id);
                  if (event.key === "Escape") setQuery("");
                }}
                placeholder="Find a branch, like Felidae"
                className="w-full bg-transparent text-[0.94rem] placeholder:text-[var(--ink-muted)]"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="cursor-pointer text-[var(--ink-muted)]">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
            {query.trim() && (
              <ul className="absolute inset-x-0 top-full z-30 mt-2 rounded-lg bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-strong)]">
                {results.map((match) => (
                  <li key={match.id}>
                    <button type="button" onClick={() => open(match.id)} className="flex w-full cursor-pointer items-baseline justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-[var(--bg-surface-muted)]">
                      <span className="font-semibold">{match.label}</span>
                      <span className="text-[0.8rem] text-[var(--ink-muted)]">{match.rank}</span>
                    </button>
                  </li>
                ))}
                {results.length === 0 && <li className="px-3 py-2 text-[0.9rem] text-[var(--ink-muted)]">No branch by that name.</li>}
              </ul>
            )}
          </div>

          {selected && (
            <section key={selected.id} aria-label="Selected branch" className="reveal-in -mx-3 mt-3 max-w-[20.5rem] rounded-lg bg-[var(--bg-canvas)] p-3">
              <h2 className="tree-label font-display text-[1.7rem] font-medium leading-tight">
                {selected.label}
                <span className="ml-3 text-[0.9rem] text-[var(--ink-muted)]">{selected.rank}</span>
              </h2>
              <p className="tree-label mt-2 line-clamp-4 text-[0.92rem] leading-relaxed text-[var(--ink-secondary)]">{selected.description}</p>
              <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
                <Link to={`/life-class/${selected.id}`} className="text-link tree-label">
                  Meet {selected.label} <ArrowRight className="h-4 w-4" />
                </Link>
                {(selected.children?.length ?? 0) > 0 && (
                  <button type="button" onClick={() => toggle(selected.id)} className="tree-label cursor-pointer text-[0.9rem] text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]">
                    {expandedIds.has(selected.id) ? "Fold" : "Unfold"}
                  </button>
                )}
              </p>
            </section>
          )}
        </div>
      </div>

      {view !== "outline" && selected && (
        <div className="absolute right-1 top-1 z-30 flex max-h-[calc(100%-4.5rem)] w-[min(24rem,calc(100%-0.5rem))] flex-col items-end overflow-y-auto p-3">
          {showNotes ? (
            <FieldNotes key={selected.id} node={selected} onClose={() => setShowNotes(false)} />
          ) : (
            <button type="button" onClick={() => setShowNotes(true)} className="cursor-pointer rounded-full bg-[var(--bg-surface)] px-4 py-1.5 text-[0.88rem] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-strong)]">
              Field notes
            </button>
          )}
        </div>
      )}

      <div
        className={`absolute z-20 flex flex-wrap items-center gap-x-6 gap-y-1 text-[0.88rem] ${
          view === "cladogram" ? "bottom-[1.35rem] right-48 text-[#F2F0E6]" : "bottom-4 left-6 rounded-md bg-[var(--bg-canvas)] px-2 py-1 sm:left-10 lg:left-12"
        }`}
      >
        <div role="group" aria-label="View" className="flex gap-x-4">
          {VIEWS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => changeView(id)} className={`cursor-pointer border-b-2 pb-0.5 ${view === id ? "border-[var(--accent-primary)] font-bold" : "border-transparent opacity-70 hover:opacity-100"}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => {
            setExpandedIds(new Set(allOpen ? START_OPEN : expandableIds));
            frame(null);
          }} className="cursor-pointer opacity-80 hover:opacity-100">
          {allOpen ? "Fold back" : "Unfold everything"}
        </button>
        {view === "outline" && (
          <button type="button" onClick={reset} className="cursor-pointer opacity-80 hover:opacity-100">
            Back to default
          </button>
        )}
        {view !== "outline" &&
          displayOptions.map(([label, checked, set]) => (
            <label key={label} className="flex cursor-pointer items-center gap-1.5 opacity-80 hover:opacity-100">
              <input type="checkbox" checked={checked} onChange={(event) => set(event.target.checked)} className="accent-[var(--accent-primary)]" />
              {label}
            </label>
          ))}
      </div>
    </div>
  );
}
