import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { TreeNode } from "../data/treeOfLife";
import { assetUrl } from "../services/assetPackLoader";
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
  highlightLineage: boolean;
  focusRequest: { id: string; nonce: number } | null;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
};

type Camera = { x: number; y: number; scale: number };

/** The layout engine grows left to right. These turn it upright. */
const SPREAD = 122 / 74;
const RISE = 142 / 250;
const TRUNK = 92;
const SOIL = "#1D2A22";

const MIN_SCALE = 0.3;
const MAX_SCALE = 2.2;
const DRAG_THRESHOLD = 5;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const sizeAt = (depth: number) => (depth === 0 ? { width: 96, height: 82 } : depth === 1 ? { width: 86, height: 70 } : { width: 76, height: 62 });
const branchWidth = (descendants: number) => Math.min(18, 2.4 + Math.sqrt(descendants) * 2.9);

export function TreeCanvas({
  root,
  expandedIds,
  selectedId,
  layoutMode,
  showImages,
  showRanks,
  highlightLineage,
  focusRequest,
  onSelect,
  onToggle,
}: TreeCanvasProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; startX: number; startY: number; origin: Camera; moved: boolean } | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, scale: 1 });
  const [glide, setGlide] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const upright = layoutMode === "cladogram";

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

  const fit = useCallback(
    (animate: boolean) => {
      const { bounds } = layout;
      const footer = upright ? 64 : 20;
      const scale = clamp(
        Math.min((viewport.width - 40) / (bounds.right - bounds.left), (viewport.height - 24 - footer) / (bounds.bottom - bounds.top), 1.15),
        MIN_SCALE,
        MAX_SCALE,
      );
      setGlide(animate);
      setCamera({
        scale,
        x: viewport.width / 2 - ((bounds.left + bounds.right) / 2) * scale,
        y: upright ? viewport.height - footer - bounds.bottom * scale : viewport.height / 2 - ((bounds.top + bounds.bottom) / 2) * scale,
      });
    },
    [layout, viewport, upright],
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

  const fitted = useRef(false);
  useEffect(() => {
    if (viewport.width === 0) return;
    fit(fitted.current);
    fitted.current = true;
  }, [fit, viewport.width]);

  useEffect(() => {
    const target = focusRequest && layout.byId.get(focusRequest.id);
    if (!target || viewport.width === 0) return;
    setGlide(true);
    setCamera({ scale: 1.15, x: viewport.width * 0.56 - target.x * 1.15, y: viewport.height * 0.5 - target.y * 1.15 });
    // Only a new request should move the camera, not every relayout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  const zoomAround = useCallback((factor: number, px: number, py: number) => {
    setCamera((current) => {
      const scale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
      const ratio = scale / current.scale;
      return { scale, x: px - (px - current.x) * ratio, y: py - (py - current.y) * ratio };
    });
  }, []);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = shell.getBoundingClientRect();
      setGlide(false);
      zoomAround(event.deltaY < 0 ? 1.12 : 1 / 1.12, event.clientX - rect.left, event.clientY - rect.top);
    };
    shell.addEventListener("wheel", handleWheel, { passive: false });
    return () => shell.removeEventListener("wheel", handleWheel);
  }, [zoomAround]);

  const activeId = highlightLineage ? (hoveredId ?? selectedId) : null;
  const lineageIds = useMemo(() => getAncestorIdSet(root, activeId), [root, activeId]);
  const trunkRoot = layout.byId.get(root.id);

  /** Keeps a branch reached by keyboard on screen. */
  const reveal = (id: string) => {
    const node = layout.byId.get(id);
    if (!node) return;
    const x = camera.x + node.x * camera.scale;
    const y = camera.y + node.y * camera.scale;
    if (x > 60 && x < viewport.width - 60 && y > 60 && y < viewport.height - 80) return;
    setGlide(true);
    setCamera((current) => ({ ...current, x: viewport.width / 2 - node.x * current.scale, y: viewport.height / 2 - node.y * current.scale }));
  };

  const zoomButtons = [
    { label: "Zoom in", Icon: Plus, run: () => { setGlide(true); zoomAround(1.25, viewport.width / 2, viewport.height / 2); } },
    { label: "Zoom out", Icon: Minus, run: () => { setGlide(true); zoomAround(0.8, viewport.width / 2, viewport.height / 2); } },
    { label: "Fit the whole tree", Icon: Maximize2, run: () => fit(true) },
  ];

  return (
    <div
      ref={shellRef}
      className="absolute inset-0 cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        dragRef.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, origin: camera, moved: false };
        setGlide(false);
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
      <div
        className="absolute left-0 top-0 h-0 w-0"
        style={{
          transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`,
          transformOrigin: "0 0",
          transition: glide ? "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
        }}
      >
        {upright && trunkRoot && (
          <div aria-hidden="true" className="pointer-events-none">
            <div className="absolute w-[10000px]" style={{ left: trunkRoot.x - 5000, top: TRUNK, height: 3000, backgroundColor: SOIL }} />
            {[-1, 0, 1].map((tile) => (
              <div key={tile} className="absolute h-40 w-[2400px]" style={{ left: trunkRoot.x - 1200 + tile * 2400, top: TRUNK - 158 }}>
                <FloraBand kind="grass" seed={88 + tile} ground={SOIL} haze="#8AA084" className="h-40" stature={0.36} soil={14} />
              </div>
            ))}
            <img src={assetUrl("botanical/roots")} alt="" draggable={false} className="absolute w-52 max-w-none" style={{ left: trunkRoot.x - 104, top: TRUNK - 12 }} />
          </div>
        )}

        <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-px w-px overflow-visible" fill="none" strokeLinecap="round">
          {upright && trunkRoot && <path d={`M${trunkRoot.x},${trunkRoot.y} L${trunkRoot.x},${TRUNK}`} stroke="var(--tree-wood)" strokeWidth={20} />}
          {layout.edges.map((edge) => {
            const lit = lineageIds.has(edge.sourceId) && lineageIds.has(edge.targetId);
            return (
              <path
                key={edge.id}
                d={edge.path}
                stroke={lit ? "var(--accent-primary)" : "var(--tree-wood)"}
                strokeOpacity={lineageIds.size > 0 && !lit ? 0.6 : 1}
                strokeWidth={branchWidth(layout.byId.get(edge.targetId)!.totalDescendants)}
                className="tree-branch"
              />
            );
          })}
        </svg>

        {layout.nodes.map((node) => {
          const size = sizeAt(node.depth);
          const selected = node.id === selectedId;
          return (
            <div
              key={node.id}
              className="tree-node absolute"
              style={{ left: node.x - 60, top: node.y - size.height / 2, "--grow-delay": `${node.depth * 70}ms` } as CSSProperties}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`${node.node.label}, ${node.node.rank}`}
                onClick={() => !dragRef.current?.moved && onSelect(node.id)}
                onDoubleClick={() => node.hasChildren && onToggle(node.id)}
                onFocus={() => reveal(node.id)}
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
                <span className={`tree-label mt-1 font-display text-[0.94rem] font-semibold leading-tight ${selected ? "text-[var(--accent-primary)]" : ""}`}>{node.node.label}</span>
                {showRanks && <span className="tree-label text-[0.72rem] leading-tight text-[var(--ink-muted)]">{node.node.rank}</span>}
              </button>
              {node.hasChildren && (
                <button
                  type="button"
                  onClick={() => onToggle(node.id)}
                  aria-expanded={node.isExpanded}
                  aria-label={`${node.isExpanded ? "Fold" : "Unfold"} ${node.node.label}`}
                  title={node.isExpanded ? "Fold this branch" : `Unfold ${node.hiddenChildCount} branches`}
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

      <div className="absolute bottom-4 right-6 z-20 flex text-[#F2F0E6]" onPointerDown={(event) => event.stopPropagation()}>
        {zoomButtons.map(({ label, Icon, run }) => (
          <button key={label} type="button" onClick={run} aria-label={label} title={label} className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full ${upright ? "hover:bg-white/15" : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-hover)]"}`}>
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
    </div>
  );
}
