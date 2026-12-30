import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronRight, Search, X } from "lucide-react";
import { GroupImage } from "../components/living/GroupImage";
import { LineageFrame } from "../components/living/LineageFrame";
import { FieldNotes } from "../components/tree/FieldNotes";
import { TreeCanvas } from "../components/TreeCanvas";
import { findTreeNode, type TreeNode } from "../data/treeOfLife";
import { buildView, formatAge, getRecord, loadIndex, loadPath, loadRoot, MORE_PREFIX, PAGE_SIZE, unfoldFrom, type PhyloIndexEntry } from "../services/phylogeny";
import type { TreeLayoutMode } from "../utils/treeLayout";
import { shapeOfNode } from "../utils/treeLineage";

type View = TreeLayoutMode | "outline";

const VIEWS: { id: View; label: string }[] = [
  { id: "cladogram", label: "Tree" },
  { id: "radial", label: "Rings" },
  { id: "outline", label: "Outline" },
];

const VIEW_KEY = "biblos.tree-of-life.view";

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
  depth?: number;
};

/** Levels past this share one indent. */
const INDENT_LIMIT = 6;

/** Unfolded forks without a name add nothing to a list, so their branches take their place. */
const listed = (nodes: TreeNode[], expandedIds: Set<string>): TreeNode[] =>
  nodes.flatMap((node) => (node.unnamed && expandedIds.has(node.id) && node.children ? listed(node.children, expandedIds) : [node]));

function OutlineBranch({ node, expandedIds, selectedId, onToggle, onSelect, depth = 0 }: OutlineProps) {
  const children = listed(node.children ?? [], expandedIds);
  const open = expandedIds.has(node.id) && children.length > 0;
  const expandable = (node.childCount ?? 0) > 0;
  const shape = shapeOfNode(node);

  return (
    <li>
      <div className={`flex items-center gap-4 py-2 ${selectedId === node.id ? "is-selected" : ""}`}>
        <button
          type="button"
          disabled={!expandable}
          onClick={() => onToggle(node.id)}
          aria-expanded={expandable ? open : undefined}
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
      {/* A run without forks stays at one depth, so long lineages do not walk off the page. */}
      {open && (
        <ul className={children.length === 1 || depth >= INDENT_LIMIT ? "" : "ml-2 border-l-2 border-[var(--accent-eucalyptus)] pl-2"}>
          {children.map((child) => (
            <OutlineBranch key={child.id} node={child} expandedIds={expandedIds} selectedId={selectedId} onToggle={onToggle} onSelect={onSelect} depth={depth + (children.length === 1 ? 0 : 1)} />
          ))}
        </ul>
      )}
    </li>
  );
}

const SEARCH_LIMIT = 8;

function searchIndex(entries: PhyloIndexEntry[], query: string) {
  const wanted = query.trim().toLowerCase();
  const scored: { entry: PhyloIndexEntry; score: number }[] = [];
  for (const entry of entries) {
    const name = entry[1].toLowerCase();
    const common = entry[4].toLowerCase();
    const score = name === wanted || common === wanted ? 4 : name.startsWith(wanted) ? 3 : common.startsWith(wanted) ? 2 : name.includes(wanted) || common.includes(wanted) ? 1 : 0;
    if (score) scored.push({ entry, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.entry[1].length - b.entry[1].length).slice(0, SEARCH_LIMIT).map((match) => match.entry);
}

export default function TreeOfLife() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [roots, setRoots] = useState<{ root: string; start: string } | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [limits, setLimits] = useState<Map<string, number>>(() => new Map());
  const [path, setPath] = useState<string[]>([]);
  // The starting selection is ours, not the reader's, so the tree opens with every branch lit.
  const [picked, setPicked] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{ id: string | null; nonce: number }>({ id: null, nonce: 0 });
  const [failure, setFailure] = useState("");
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<PhyloIndexEntry[] | null>(null);
  const [showImages, setShowImages] = useState(true);
  const [showRanks, setShowRanks] = useState(false);
  const [showDates, setShowDates] = useState(true);
  const [highlightLineage, setHighlightLineage] = useState(true);
  const [view, setView] = useState<View>(storedView);
  const [showNotes, setShowNotes] = useState(() => window.innerWidth >= 1100);

  const selectedId = path[path.length - 1] ?? null;
  const tree = useMemo(
    () => (roots ? buildView({ rootId: roots.root, expandedIds, limits, keep: new Set(path) }) : null),
    [roots, expandedIds, limits, path],
  );
  const selected = useMemo(() => (tree && selectedId ? findTreeNode(tree, selectedId) : null), [tree, selectedId]);
  const results = useMemo(() => (index && query.trim() ? searchIndex(index, query) : []), [index, query]);
  const ancestors = path.slice(0, -1).flatMap((id) => {
    const row = getRecord(id);
    return row && !row.u ? [{ id, name: row.n }] : [];
  });
  const descendants = useMemo(() => {
    const named: TreeNode[] = [];
    const gather = (node: TreeNode) =>
      node.children?.forEach((child) => (child.unnamed ? gather(child) : !child.id.startsWith(MORE_PREFIX) && named.push(child)));
    if (selected) gather(selected);
    return named.sort((a, b) => (b.speciesCount ?? 0) - (a.speciesCount ?? 0)).slice(0, 6);
  }, [selected]);

  const changeView = (next: View) => {
    setView(next);
    window.localStorage.setItem(VIEW_KEY, next);
  };

  const frame = useCallback((id: string | null) => setFocusRequest((last) => ({ id, nonce: last.nonce + 1 })), []);
  const report = useCallback((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)), []);

  /** Only the latest request may move the tree, however the loads finish. */
  const latest = useRef(0);

  /** Selects a node and unfolds the way to it. `tidy` folds everything that is off that way. */
  const goTo = useCallback(
    async (id: string, tidy: boolean) => {
      const ticket = ++latest.current;
      try {
        const next = await loadPath(id);
        if (next.length === 0) return;
        const opened = await unfoldFrom(id);
        if (ticket !== latest.current) return;
        setExpandedIds((current) => new Set([...(tidy ? [] : current), ...next.slice(0, -1), ...opened]));
        setPath(next);
        setQuery("");
        frame(id);
      } catch (error) {
        report(error);
      }
    },
    [frame, report],
  );

  const linked = searchParams.get("node");
  useEffect(() => {
    loadRoot().then(setRoots, report);
  }, [report]);
  useEffect(() => {
    if (!roots || (linked ?? roots.start) === selectedId) return;
    if (linked) setPicked(true);
    void goTo(linked ?? roots.start, true);
    // Only the address should move the tree here; selecting already writes the address.
  }, [roots, linked]);

  const select = useCallback(
    (id: string, tidy: boolean) => {
      setPicked(true);
      void goTo(id, tidy).then(() => setSearchParams({ node: id }, { replace: true }));
    },
    [goTo, setSearchParams],
  );

  const open = useCallback(
    (id: string) => {
      if (!id.startsWith(MORE_PREFIX)) return select(id, false);
      const parent = id.slice(MORE_PREFIX.length);
      setLimits((current) => new Map(current).set(parent, (current.get(parent) ?? PAGE_SIZE) + PAGE_SIZE));
    },
    [select],
  );

  const toggle = useCallback(
    async (id: string) => {
      if (expandedIds.has(id)) {
        setExpandedIds((current) => new Set([...current].filter((held) => held !== id)));
      } else {
        try {
          const opened = await unfoldFrom(id);
          setExpandedIds((current) => new Set([...current, ...opened]));
        } catch (error) {
          report(error);
          return;
        }
      }
      frame(id);
    },
    [expandedIds, frame, report],
  );

  const reset = () => {
    if (!roots) return;
    setPicked(false);
    setLimits(new Map());
    setQuery("");
    setSearchParams({}, { replace: true });
    void goTo(roots.start, true);
  };

  const displayOptions: [string, boolean, (next: boolean) => void][] = [
    ["Photographs", showImages, setShowImages],
    ["Rank names", showRanks, setShowRanks],
    ["Dates", showDates, setShowDates],
    ["Light up the lineage", highlightLineage, setHighlightLineage],
  ];

  return (
    <div className="tree-page relative h-full min-h-[38rem] overflow-hidden">
      {!tree ? (
        <p role="status" className="absolute inset-0 flex items-center justify-center px-8 text-center text-[var(--ink-secondary)]">
          {failure || "Growing the tree…"}
        </p>
      ) : view === "outline" ? (
        <div className="absolute inset-0 overflow-y-auto pb-16 pl-6 pr-6 pt-7 sm:pl-10 lg:pl-[27rem] lg:pr-14">
          <ul className="max-w-[56rem]">
            <OutlineBranch node={tree} expandedIds={expandedIds} selectedId={selectedId} onToggle={toggle} onSelect={open} />
          </ul>
        </div>
      ) : (
        <TreeCanvas
          root={tree}
          expandedIds={expandedIds}
          selectedId={selectedId}
          layoutMode={view}
          showImages={showImages}
          showRanks={showRanks}
          showDates={showDates}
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
                onFocus={() => void loadIndex().then(setIndex, report)}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && results[0]) select(results[0][0], true);
                  if (event.key === "Escape") setQuery("");
                }}
                placeholder="Find a clade or species"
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
                {results.map(([id, name, rank, , common]) => (
                  <li key={id}>
                    <button type="button" onClick={() => select(id, true)} className="flex w-full cursor-pointer items-baseline justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-[var(--bg-surface-muted)]">
                      <span className="min-w-0">
                        <span className="font-semibold">{name}</span>
                        {common && <span className="ml-2 text-[0.84rem] text-[var(--ink-secondary)]">{common}</span>}
                      </span>
                      <span className="text-[0.8rem] text-[var(--ink-muted)]">{rank}</span>
                    </button>
                  </li>
                ))}
                {results.length === 0 && <li className="px-3 py-2 text-[0.9rem] text-[var(--ink-muted)]">{index ? "Nothing by that name." : "Reading the index…"}</li>}
              </ul>
            )}
          </div>

          {failure && tree && <p role="alert" className="tree-label mt-2 text-[0.85rem] text-[var(--accent-primary)]">{failure}</p>}

          {selected && (
            <section key={selected.id} aria-label="Selected branch" className="reveal-in -mx-3 mt-3 max-h-[calc(100dvh-20rem)] max-w-[20.5rem] overflow-y-auto rounded-lg bg-[var(--bg-canvas)] p-3">
              {ancestors.length > 0 && (
                <nav aria-label="Ancestors" className="mb-2 flex max-h-[3.9rem] flex-col-reverse overflow-y-auto">
                  <ol className="flex flex-wrap gap-x-1 text-[0.76rem] leading-[1.3rem] text-[var(--ink-muted)]">
                    {ancestors.map(({ id, name }) => (
                      <li key={id} className="after:ml-1 after:content-['›'] last:after:content-none">
                        <button type="button" onClick={() => select(id, true)} className="cursor-pointer hover:text-[var(--accent-primary)]">{name}</button>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
              <h2 className="tree-label font-display text-[1.7rem] font-medium leading-tight">
                {selected.extinct && <span title="Extinct">† </span>}
                {selected.label}
                <span className="ml-3 text-[0.9rem] text-[var(--ink-muted)]">{selected.rank}</span>
              </h2>
              <p className="tree-label mt-2 line-clamp-4 text-[0.92rem] leading-relaxed text-[var(--ink-secondary)]">{selected.description}</p>
              {selected.age && (
                <p className="mt-2 text-[0.85rem] leading-snug">
                  Lineages inside split about <strong>{formatAge(selected.age[0])}</strong> ago.
                  <span className="block text-[0.76rem] text-[var(--ink-muted)]">
                    Median of {selected.age[3]} dated {selected.age[3] === 1 ? "study" : "studies"}
                    {selected.age[1] !== selected.age[2] && `, ranging ${formatAge(selected.age[1])} to ${formatAge(selected.age[2])}`}
                  </span>
                </p>
              )}
              {selected.fossil && (
                <p className="mt-2 text-[0.85rem] leading-snug">
                  Fossil record from <strong>{formatAge(selected.fossil[0])}</strong> ago
                  {selected.fossil[1] > 0.0117 ? ` to ${formatAge(selected.fossil[1])} ago.` : " onwards."}
                </p>
              )}
              {selected.source && (
                <p className="mt-2 text-[0.76rem] text-[var(--ink-muted)]">
                  {selected.source === "pbdb" ? "Placed from the Paleobiology Database." : "Placed by catalogue classification, as no phylogeny covers it yet."}
                </p>
              )}
              <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
                {selected.speciesId ? (
                  <Link to={`/species/${selected.speciesId}`} className="text-link tree-label">
                    Meet {selected.commonName ?? selected.label} <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  selected.curatedId && (
                    <Link to={`/life-class/${selected.curatedId}`} className="text-link tree-label">
                      Meet {selected.label} <ArrowRight className="h-4 w-4" />
                    </Link>
                  )
                )}
                {(selected.childCount ?? 0) > 0 && (
                  <button type="button" onClick={() => toggle(selected.id)} className="tree-label cursor-pointer text-[0.9rem] text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]">
                    {expandedIds.has(selected.id) ? "Fold" : "Unfold"}
                  </button>
                )}
              </p>
              {descendants.length > 0 && (
                <ul aria-label="Descendants" className="mt-3 flex flex-wrap gap-1.5">
                  {descendants.map((child) => (
                    <li key={child.id}>
                      <button type="button" onClick={() => select(child.id, false)} className="interactive-chip">{child.label}</button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[0.7rem] text-[var(--ink-muted)]">Open Tree of Life · Paleobiology Database (CC BY 4.0)</p>
            </section>
          )}
        </div>
      </div>

      {view !== "outline" && selected && (
        <div className="absolute right-1 top-1 z-30 flex max-h-[calc(100%-4.5rem)] w-[min(24rem,calc(100%-0.5rem))] flex-col items-end overflow-y-auto p-3">
          {showNotes ? (
            <FieldNotes key={selected.id} node={selected} steps={path.length - 1} onClose={() => setShowNotes(false)} />
          ) : (
            <button type="button" onClick={() => setShowNotes(true)} className="cursor-pointer rounded-full bg-[var(--bg-surface)] px-4 py-1.5 text-[0.88rem] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-strong)]">
              Field notes
            </button>
          )}
        </div>
      )}

      <div
        className={`absolute z-20 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.86rem] ${
          view === "cladogram"
            ? "bottom-3.5 right-[11.25rem] rounded-full bg-[#1D2A22]/92 px-4 py-1.5 text-[#F2F0E6] shadow-[var(--shadow-panel)] ring-1 ring-white/10 backdrop-blur-md"
            : "bottom-3.5 left-6 rounded-full bg-[var(--bg-surface)]/92 px-4 py-1.5 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-hairline)] backdrop-blur-md sm:left-10 lg:left-12"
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
            if (!selectedId) return;
            setLimits(new Map());
            void goTo(selectedId, true);
          }} className="cursor-pointer opacity-80 hover:opacity-100">
          Fold side branches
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
