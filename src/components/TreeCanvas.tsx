import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Maximize2, Minus, Plus, RotateCcw } from "lucide-react";
import { findTreeNode, flattenTree, type TreeNode } from "../data/treeOfLife";
import { assetUrl } from "../services/assetPackLoader";
import { MORE_PREFIX } from "../services/phylogeny";
import { cameraFlight } from "../utils/cameraFlight";
import { lineageByShape } from "../utils/lineage";
import { computeTreeLayout, getAncestorIdSet, type TreeLayoutMode } from "../utils/treeLayout";
import { shapeOfNode } from "../utils/treeLineage";
import { FloraBand } from "./living/FloraBand";
import { GroupImage } from "./living/GroupImage";
import { LineageFrame } from "./living/LineageFrame";

type TreeCanvasProps = {
  root: TreeNode;
  expandedIds: Set<string>;
  selectedId: string | null;
  layoutMode: TreeLayoutMode;
  showImages: boolean;
  showRanks: boolean;
  showDates: boolean;
  highlightLineage: boolean;
  /** Fade every branch that neither leads to the selection nor grows from it. */
  fadeUnrelated: boolean;
  /** The branch to frame. Null frames the whole tree. */
  focusRequest: { id: string | null; nonce: number };
  onOpen: (id: string) => void;
  onToggle: (id: string) => void;
  onReset: () => void;
  /** Width on the right that framing leaves clear, on screens wide enough to spare it. */
  reserveRight: number;
};

type Camera = { x: number; y: number; scale: number };

/** The layout engine grows left to right. These turn it upright. */
const SPREAD = 122 / 74;
const RISE = 142 / 250;
const TRUNK = 92;
const SOIL = "#1D2A22";

const MIN_SCALE = 0.14;
const MAX_SCALE = 2.2;
const DRAG_THRESHOLD = 5;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const sizeAt = (depth: number) => (depth === 0 ? { width: 96, height: 82 } : depth === 1 ? { width: 86, height: 70 } : { width: 76, height: 62 });
const branchWidth = (species: number) => Math.min(18, 1.6 + Math.log2(1 + species) * 1.15);

/** Below this zoom only the large clades are named; above the second, ranks and dates join them. */
const FAR = 0.55;
const NEAR = 0.85;
const LARGE_CLADE = 150;
/** Screen px kept mounted beyond the edges, so panning does not pop branches in. */
const OVERSCAN = 240;

/** Short enough to sit under a branch: Ga, Ma or ka for billions, millions and thousands of years ago. */
const shortAge = (millions: number) =>
  millions >= 1000 ? `${(millions / 1000).toFixed(1)} Ga` : millions >= 1 ? `${Math.round(millions)} Ma` : `${Math.round(millions * 1000)} ka`;
const ageLine = (node: TreeNode) => (node.age ? shortAge(node.age[0]) : node.fossil && node.extinct ? `from ${shortAge(node.fossil[0])}` : null);

export function TreeCanvas({
  root,
  expandedIds,
  selectedId,
  layoutMode,
  showImages,
  showRanks,
  showDates,
  highlightLineage,
  fadeUnrelated,
  focusRequest,
  onOpen,
  onToggle,
  onReset,
  reserveRight,
}: TreeCanvasProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; startX: number; startY: number; origin: Camera; moved: boolean } | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, scale: 1 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const upright = layoutMode === "cladogram";
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const flightRef = useRef(0);

  const layout = useMemo(() => {
    const computed = computeTreeLayout(root, expandedIds, layoutMode);
    const place = (x: number, y: number) => (upright ? { x: y * SPREAD, y: -x * RISE } : { x, y });
    const nodes = computed.nodes.map((node) => ({ ...node, ...place(node.x, node.y), shape: shapeOfNode(node.node) }));
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edges = computed.edges.map((edge) => {
      if (!upright) return edge;
      const from = byId.get(edge.sourceId)!;
      const to = byId.get(edge.targetId)!;
      const bend = (from.y - to.y) * 0.62;
      return { ...edge, path: `M${from.x},${from.y} C${from.x},${from.y - bend} ${to.x},${to.y + bend} ${to.x},${to.y}` };
    });
    const xs = nodes.map((node) => node.x);
    const ys = nodes.map((node) => node.y);
    return {
      nodes,
      byId,
      edges,
      bounds: { left: Math.min(...xs) - 56, right: Math.max(...xs) + 56, top: Math.min(...ys) - 44, bottom: Math.max(...ys) + (upright ? TRUNK : 70) },
    };
  }, [root, expandedIds, layoutMode, upright]);

  const stopFlight = useCallback(() => cancelAnimationFrame(flightRef.current), []);

  const flyTo = useCallback(
    (target: Camera) => {
      stopFlight();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setCamera(target);
        return;
      }
      const { width, height } = viewport;
      const viewOf = ({ x, y, scale }: Camera) => ({ cx: (width / 2 - x) / scale, cy: (height / 2 - y) / scale, width: width / scale });
      const flight = cameraFlight(viewOf(cameraRef.current), viewOf(target));
      let startedAt: number | null = null;
      const step = (now: number) => {
        startedAt ??= now;
        const progress = (now - startedAt) / flight.duration;
        const view = flight.at(progress);
        const scale = width / view.width;
        setCamera({ scale, x: width / 2 - view.cx * scale, y: height / 2 - view.cy * scale });
        if (progress < 1) flightRef.current = requestAnimationFrame(step);
      };
      flightRef.current = requestAnimationFrame(step);
    },
    [viewport, stopFlight],
  );

  /** The camera that shows one branch and everything unfolded under it, or the whole tree. */
  const frameOf = useCallback(
    (id: string | null): Camera => {
      const branch = id ? layout.byId.get(id) : undefined;
      const footer = upright ? 64 : 20;
      let { bounds } = layout;
      // A single branch is framed clear of the panel in the top left corner.
      const inset = branch && viewport.width >= 900 ? 360 : 0;
      if (branch) {
        // The next named clades, not everything ever unfolded below, so names stay readable.
        const ids = new Set([branch.id]);
        const gather = (node: TreeNode) =>
          node.children?.forEach((child) => {
            ids.add(child.id);
            if (child.unnamed || node.children!.length === 1) gather(child);
          });
        gather(branch.node);
        const shown = layout.nodes.filter((node) => ids.has(node.id));
        const xs = shown.map((node) => node.x);
        const ys = shown.map((node) => node.y);
        bounds = { left: Math.min(...xs) - 70, right: Math.max(...xs) + 70, top: Math.min(...ys) - 52, bottom: Math.max(...ys) + 76 };
      }
      const room = viewport.width - inset - (viewport.width >= 1100 ? reserveRight : 0);
      const fit = Math.min((room - 40) / (bounds.right - bounds.left), (viewport.height - 24 - footer) / (bounds.bottom - bounds.top));
      const scale = clamp(Math.min(fit, branch ? 1.2 : 1.15), branch ? FAR + 0.05 : MIN_SCALE, MAX_SCALE);
      // A branch too wide to show readably is framed on its own node, never on the space between its children.
      if (branch && fit < scale) {
        return { scale, x: inset + room / 2 - branch.x * scale, y: (viewport.height - footer) * (upright ? 0.68 : 0.5) - branch.y * scale };
      }
      const middle = (bounds.top + bounds.bottom) / 2;
      return {
        scale,
        x: inset + room / 2 - ((bounds.left + bounds.right) / 2) * scale,
        y: branch ? (viewport.height - footer + 24) / 2 - middle * scale : upright ? viewport.height - footer - bounds.bottom * scale : viewport.height / 2 - middle * scale,
      };
    },
    [layout, viewport, upright, reserveRight],
  );

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const measure = () => setViewport({ width: shell.clientWidth, height: shell.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(shell);
    return () => observer.disconnect();
  }, []);

  const previous = useRef<{ layout: typeof layout; viewport: typeof viewport; request: typeof focusRequest } | null>(null);
  useLayoutEffect(() => {
    if (viewport.width === 0) return;
    const before = previous.current;
    previous.current = { layout, viewport, request: focusRequest };
    const target = frameOf(focusRequest.id);
    if (!before || before.viewport !== viewport) {
      stopFlight();
      setCamera(target);
      return;
    }
    if (before.layout === layout && before.request === focusRequest) return;
    // Unfolding moves every branch, so first pin the one in hand where it was on screen.
    const id = focusRequest.id ?? root.id;
    const was = before.layout.byId.get(id);
    const is = layout.byId.get(id);
    if (was && is && before.layout !== layout) {
      const { x, y, scale } = cameraRef.current;
      cameraRef.current = { scale, x: x + (was.x - is.x) * scale, y: y + (was.y - is.y) * scale };
      setCamera(cameraRef.current);
    }
    flyTo(target);
  }, [layout, viewport, focusRequest, frameOf, flyTo, stopFlight, root.id]);

  useEffect(() => stopFlight, [stopFlight]);

  const zoomed = useCallback((current: Camera, factor: number, px: number, py: number): Camera => {
    const scale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
    const ratio = scale / current.scale;
    return { scale, x: px - (px - current.x) * ratio, y: py - (py - current.y) * ratio };
  }, []);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = shell.getBoundingClientRect();
      stopFlight();
      setCamera((current) => zoomed(current, event.deltaY < 0 ? 1.12 : 1 / 1.12, event.clientX - rect.left, event.clientY - rect.top));
    };
    shell.addEventListener("wheel", handleWheel, { passive: false });
    return () => shell.removeEventListener("wheel", handleWheel);
  }, [zoomed, stopFlight]);

  const activeId = highlightLineage ? (hoveredId ?? selectedId) : null;
  const lineageIds = useMemo(() => getAncestorIdSet(root, activeId), [root, activeId]);
  const relatedIds = useMemo(() => {
    const branch = fadeUnrelated && highlightLineage && selectedId ? findTreeNode(root, selectedId) : null;
    if (!branch) return null;
    return new Set([...getAncestorIdSet(root, branch.id), ...flattenTree(branch).map((node) => node.id)]);
  }, [root, selectedId, fadeUnrelated, highlightLineage]);
  const trunkRoot = layout.byId.get(root.id);

  const seen = {
    left: (-OVERSCAN - camera.x) / camera.scale,
    right: (viewport.width + OVERSCAN - camera.x) / camera.scale,
    top: (-OVERSCAN - camera.y) / camera.scale,
    bottom: (viewport.height + OVERSCAN - camera.y) / camera.scale,
  };
  const visibleNodes = layout.nodes.filter((node) => node.x >= seen.left && node.x <= seen.right && node.y >= seen.top && node.y <= seen.bottom);
  const visibleEdges = layout.edges.filter((edge) => {
    const from = layout.byId.get(edge.sourceId)!;
    const to = layout.byId.get(edge.targetId)!;
    return (
      Math.max(from.x, to.x) >= seen.left && Math.min(from.x, to.x) <= seen.right && Math.max(from.y, to.y) >= seen.top && Math.min(from.y, to.y) <= seen.bottom
    );
  });
  const far = camera.scale < FAR;
  const near = camera.scale >= NEAR;

  /** Keeps a branch reached by keyboard on screen. */
  const reveal = (id: string) => {
    const node = layout.byId.get(id);
    if (!node) return;
    const current = cameraRef.current;
    const x = current.x + node.x * current.scale;
    const y = current.y + node.y * current.scale;
    if (x > 60 && x < viewport.width - 60 && y > 60 && y < viewport.height - 80) return;
    flyTo({ ...current, x: viewport.width / 2 - node.x * current.scale, y: viewport.height / 2 - node.y * current.scale });
  };

  const zoomBy = (factor: number) => flyTo(zoomed(cameraRef.current, factor, viewport.width / 2, viewport.height / 2));

  const zoomButtons = [
    { label: "Zoom in", Icon: Plus, run: () => zoomBy(1.35) },
    { label: "Zoom out", Icon: Minus, run: () => zoomBy(1 / 1.35) },
    { label: "Fit the whole tree", Icon: Maximize2, run: () => flyTo(frameOf(null)) },
    { label: "Back to the default view", Icon: RotateCcw, run: onReset },
  ];

  return (
    <div
      ref={shellRef}
      className="absolute inset-0 cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        stopFlight();
        dragRef.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, origin: cameraRef.current, moved: false };
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
          drag.moved = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        if (drag.moved) setCamera({ ...drag.origin, x: drag.origin.x + dx, y: drag.origin.y + dy });
      }}
      onPointerUp={() => (dragRef.current = null)}
      onPointerCancel={() => (dragRef.current = null)}
    >
      {upright && trunkRoot && camera.y + TRUNK * camera.scale < viewport.height && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0"
          style={{
            top: Math.max(0, camera.y + TRUNK * camera.scale),
            backgroundColor: SOIL,
          }}
        />
      )}

      <div
        className="absolute left-0 top-0 h-0 w-0"
        style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`, transformOrigin: "0 0" }}
      >
        {upright && trunkRoot && (() => {
          const minTile = Math.floor((seen.left - trunkRoot.x + 1200) / 2400) - 1;
          const maxTile = Math.ceil((seen.right - trunkRoot.x - 1200) / 2400) + 1;
          const tiles: number[] = [];
          for (let tile = Math.max(minTile, -6); tile <= Math.min(maxTile, 6); tile += 1) {
            tiles.push(tile);
          }
          return (
            <div aria-hidden="true" className="pointer-events-none">
              {tiles.map((tile) => (
                <div key={tile} className="absolute h-40 w-[2400px]" style={{ left: trunkRoot.x - 1200 + tile * 2400, top: TRUNK - 158 }}>
                  <FloraBand kind="grass" seed={88 + tile} ground={SOIL} haze="#8AA084" rise={76} low={0.6} soil={12} />
                </div>
              ))}
              <img src={assetUrl("botanical/roots")} alt="" draggable={false} className="absolute w-52 max-w-none" style={{ left: trunkRoot.x - 104, top: TRUNK - 12 }} />
            </div>
          );
        })()}

        <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-px w-px overflow-visible" fill="none" strokeLinecap="round">
          {upright && trunkRoot && <path d={`M${trunkRoot.x},${trunkRoot.y} L${trunkRoot.x},${TRUNK}`} stroke="var(--tree-wood)" strokeWidth={20} />}
          {visibleEdges.map((edge) => {
            const lit = lineageIds.has(edge.sourceId) && lineageIds.has(edge.targetId);
            return (
              <path
                key={edge.id}
                d={edge.path}
                stroke={lit ? "var(--accent-primary)" : "var(--tree-wood)"}
                strokeOpacity={relatedIds && !lit && !relatedIds.has(edge.targetId) ? 0.16 : lineageIds.size > 0 && !lit ? 0.6 : 1}
                strokeWidth={branchWidth(layout.byId.get(edge.targetId)!.node.speciesCount ?? 0) * Math.max(1, FAR / camera.scale)}
                className="tree-branch"
              />
            );
          })}
        </svg>

        {visibleNodes.map((node) => {
          const size = sizeAt(node.depth);
          const selected = node.id === selectedId;
          const data = node.node;
          const fade = relatedIds && !relatedIds.has(node.id) ? "is-unrelated" : "";
          const place = { left: node.x - 60, top: node.y - size.height / 2 } as CSSProperties;

          if (node.id.startsWith(MORE_PREFIX)) {
            return (
              <div key={node.id} className={`tree-node absolute w-[120px] text-center ${fade}`} style={{ left: node.x - 60, top: node.y - 14 }}>
                <button type="button" onClick={() => !dragRef.current?.moved && onOpen(node.id)} className="cursor-pointer rounded-full bg-[var(--ink-primary)] px-3 py-1 text-[0.8rem] font-semibold text-[var(--bg-canvas)] hover:bg-[var(--accent-primary)]">
                  {data.label}
                </button>
              </div>
            );
          }

          // Forks without a name, and stretches that do not fork, are drawn on the branch itself.
          const onStem = node.isExpanded && !selected && node.depth > 0 && (data.unnamed || data.children?.length === 1);
          if (onStem) {
            return (
              <div key={node.id} className={`tree-node absolute ${fade}`} style={{ left: node.x, top: node.y }}>
                <button
                  type="button"
                  aria-label={`${data.label}, ${data.rank}`}
                  title={data.unnamed ? "Unnamed fork" : `${data.label}, ${data.rank}`}
                  onClick={() => !dragRef.current?.moved && onOpen(node.id)}
                  onFocus={(event) => event.currentTarget.matches(":focus-visible") && reveal(node.id)}
                  className="group flex -translate-x-[0.4rem] -translate-y-1/2 cursor-pointer items-center gap-2 whitespace-nowrap"
                >
                  <span className={`block rounded-full border-2 border-[var(--bg-canvas)] ${data.unnamed ? "h-2.5 w-2.5" : "h-3.5 w-3.5"}`} style={{ backgroundColor: lineageIds.has(node.id) ? "var(--accent-primary)" : "var(--tree-wood)" }} />
                  {!data.unnamed && !far && (
                    <span className="tree-label text-left font-display text-[0.86rem] font-semibold leading-tight group-hover:text-[var(--accent-primary)]">
                      {data.label}
                      {showDates && near && data.age && <span className="ml-2 font-sans text-[0.68rem] font-normal text-[var(--ink-muted)]">{ageLine(data)}</span>}
                    </span>
                  )}
                </button>
              </div>
            );
          }

          const named = !far || selected || lineageIds.has(node.id) || (data.speciesCount ?? 0) >= LARGE_CLADE;
          const dated = showDates && near ? ageLine(data) : null;
          return (
            <div
              key={node.id}
              className={`tree-node absolute ${fade}`}
              style={place}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`${node.node.label}, ${node.node.rank}`}
                onClick={() => !dragRef.current?.moved && onOpen(node.id)}
                onFocus={(event) => event.currentTarget.matches(":focus-visible") && reveal(node.id)}
                className={`group flex w-[120px] cursor-pointer flex-col items-center ${selected ? "is-selected" : ""}`}
              >
                {showImages ? (
                  <span className="block" style={size}>
                    <LineageFrame shape={node.shape} className="h-full w-full">
                      <GroupImage node={node.node} shape={node.shape} size="thumbnailUrl" />
                    </LineageFrame>
                  </span>
                ) : (
                  <span className="flex items-center justify-center" style={size}>
                    <span className="h-7 w-9" style={{ clipPath: `var(--shape-${node.shape})`, backgroundColor: selected ? "var(--accent-primary)" : lineageByShape(node.shape).tint }} />
                  </span>
                )}
                {named && (
                  <span className={`tree-label mt-1 line-clamp-2 font-display text-[0.94rem] font-semibold leading-tight ${selected ? "text-[var(--accent-primary)]" : ""} ${data.rank === "species" || data.rank === "genus" ? "italic" : ""}`}>
                    {data.extinct && <span title="Extinct">† </span>}
                    {data.label}
                  </span>
                )}
                {named && !far && data.commonName && data.commonName.toLowerCase() !== data.label.toLowerCase() && <span className="tree-label line-clamp-1 text-[0.74rem] leading-tight text-[var(--ink-secondary)]">{data.commonName}</span>}
                {named && !far && showRanks && <span className="tree-label text-[0.72rem] leading-tight text-[var(--ink-muted)]">{data.rank}</span>}
                {named && dated && <span className="tree-label text-[0.68rem] leading-tight text-[var(--ink-muted)]">{dated}</span>}
              </button>
              {node.hasChildren && (
                <button
                  type="button"
                  onClick={() => onToggle(node.id)}
                  aria-expanded={node.isExpanded}
                  aria-label={`${node.isExpanded ? "Fold" : "Unfold"} ${node.node.label}`}
                  title={node.isExpanded ? "Fold this branch" : `Unfold ${node.hiddenChildCount} branches, ${(data.speciesCount ?? 0).toLocaleString()} species`}
                  className={`absolute right-1 top-0 flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-full px-1.5 text-[0.76rem] font-bold leading-none transition ${
                    node.isExpanded ? "bg-[var(--bg-canvas)] text-[var(--ink-secondary)] opacity-0 hover:!opacity-100 focus-visible:opacity-100" : "bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:bg-[var(--accent-primary)]"
                  } tree-fold`}
                >
                  {node.isExpanded ? "−" : `+${node.hiddenChildCount}`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div
        className={`absolute bottom-3.5 right-5 z-20 flex items-center gap-0.5 rounded-full px-1 py-1 ${
          upright
            ? "bg-[#1D2A22]/92 text-[#F2F0E6] shadow-[var(--shadow-panel)] ring-1 ring-white/10 backdrop-blur-md"
            : "bg-[var(--bg-surface)]/92 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-hairline)] backdrop-blur-md"
        }`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {zoomButtons.map(({ label, Icon, run }) => (
          <button key={label} type="button" onClick={run} aria-label={label} title={label} className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full ${upright ? "hover:bg-white/15" : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-hover)]"}`}>
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
    </div>
  );
}
