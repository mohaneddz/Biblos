import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronRight,
  Compass,
  GitBranch,
  Maximize2,
  Minus,
  Orbit,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import {
  AmphibianIcon,
  BinocularsIcon,
  BirdIcon,
  BranchIcon,
  DotSpeciesIcon,
  FamilyIcon,
  FungiIcon,
  LeafIcon,
  MammalIcon,
  MarineIcon,
  MicrobeIcon,
  ReptileIcon,
  TreeLogoIcon,
} from "./icons";
import { findNodePath, speciesForTreeNode, type TreeNode } from "../data/treeOfLife";
import {
  CLADE_TONES,
  computeTreeLayout,
  getAncestorIdSet,
  type PositionedTreeNode,
  type TreeLayoutMode,
} from "../utils/treeLayout";

type Camera = {
  x: number;
  y: number;
  scale: number;
};

type InteractiveTreeCanvasProps = {
  root: TreeNode;
  expandedIds: Set<string>;
  selectedId: string | null;
  focusRequest: { id: string; nonce: number } | null;
  onSelectNode: (id: string | null) => void;
  onToggleExpand: (id: string) => void;
  onFocusClade: (id: string) => void;
};

const MIN_SCALE = 0.28;
const MAX_SCALE = 2.25;
const DRAG_THRESHOLD_PX = 5;

const LEGEND_CLADES = [
  { id: "bacteria", label: "Bacteria" },
  { id: "archaea", label: "Archaea" },
  { id: "plantae", label: "Plantae" },
  { id: "fungi", label: "Fungi" },
  { id: "protists", label: "Protists" },
  { id: "metazoa", label: "Metazoa" },
] as const;

export function renderTreeNodeIcon(node: TreeNode, className = "h-4 w-4") {
  switch (node.icon) {
    case "life":
      return <TreeLogoIcon className={className} />;
    case "microbe":
    case "archaea":
      return <MicrobeIcon className={className} />;
    case "leaf":
      return <LeafIcon className={className} />;
    case "fungi":
      return <FungiIcon className={className} />;
    case "animal":
    case "mammal":
      return <MammalIcon className={className} />;
    case "bird":
      return <BirdIcon className={className} />;
    case "reptile":
      return <ReptileIcon className={className} />;
    case "amphibian":
      return <AmphibianIcon className={className} />;
    case "marine":
      return <MarineIcon className={className} />;
    case "family":
      return <FamilyIcon className={className} />;
    case "genus":
      return <BranchIcon className={className} />;
    case "species":
      return <DotSpeciesIcon className={className} />;
    case "invertebrate":
      return <BinocularsIcon className={className} />;
    case "chordate":
      return <BranchIcon className={className} />;
    default:
      return <BranchIcon className={className} />;
  }
}

function renderSvgNodeIcon(node: TreeNode, color: string) {
  const props = {
    x: -9,
    y: -9,
    width: 18,
    height: 18,
    style: { color },
  };
  switch (node.icon) {
    case "life":
      return <TreeLogoIcon {...props} />;
    case "microbe":
    case "archaea":
      return <MicrobeIcon {...props} />;
    case "leaf":
      return <LeafIcon {...props} />;
    case "fungi":
      return <FungiIcon {...props} />;
    case "animal":
    case "mammal":
      return <MammalIcon {...props} />;
    case "bird":
      return <BirdIcon {...props} />;
    case "reptile":
      return <ReptileIcon {...props} />;
    case "amphibian":
      return <AmphibianIcon {...props} />;
    case "marine":
      return <MarineIcon {...props} />;
    case "family":
      return <FamilyIcon {...props} />;
    case "genus":
      return <BranchIcon {...props} />;
    case "species":
      return <DotSpeciesIcon {...props} />;
    case "invertebrate":
      return <BinocularsIcon {...props} />;
    case "chordate":
      return <BranchIcon {...props} />;
    default:
      return <BranchIcon {...props} />;
  }
}

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

export function InteractiveTreeCanvas({
  root,
  expandedIds,
  selectedId,
  focusRequest,
  onSelectNode,
  onToggleExpand,
  onFocusClade,
}: InteractiveTreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [layoutMode, setLayoutMode] = useState<TreeLayoutMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("biblos.tree-of-life.layout");
      if (saved === "cladogram" || saved === "radial") {
        return saved;
      }
    }
    return "cladogram";
  });

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [viewport, setViewport] = useState({ width: 1000, height: 640 });
  const [camera, setCamera] = useState<Camera>({ x: 140, y: 320, scale: 0.9 });
  const [isDragging, setIsDragging] = useState(false);
  const [isAnimatingCamera, setIsAnimatingCamera] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const layout = useMemo(
    () => computeTreeLayout(root, expandedIds, layoutMode),
    [root, expandedIds, layoutMode],
  );

  // Measure container dynamically
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fitToView = useCallback(
    (animate = true) => {
      const { bounds } = layout;
      const vw = Math.max(320, viewport.width);
      const vh = Math.max(320, viewport.height);
      const scaleX = (vw - 64) / Math.max(1, bounds.width);
      const scaleY = (vh - 96) / Math.max(1, bounds.height);
      const nextScale = clamp(Math.min(scaleX, scaleY, 1.12), MIN_SCALE, 1.3);
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerY = (bounds.minY + bounds.maxY) / 2;

      setIsAnimatingCamera(animate);
      setCamera({
        x: vw / 2 - centerX * nextScale,
        y: vh / 2 - centerY * nextScale,
        scale: nextScale,
      });
    },
    [layout, viewport.height, viewport.width],
  );

  const centerOnNode = useCallback(
    (nodeId: string, targetScale?: number) => {
      const target = layout.nodeMap.get(nodeId);
      if (!target) return;
      const vw = Math.max(320, viewport.width);
      const vh = Math.max(320, viewport.height);
      setIsAnimatingCamera(true);
      setCamera((prev) => {
        const nextScale = clamp(targetScale ?? Math.max(prev.scale, 0.92), MIN_SCALE, MAX_SCALE);
        return {
          x: vw * 0.45 - target.x * nextScale,
          y: vh * 0.5 - target.y * nextScale,
          scale: nextScale,
        };
      });
    },
    [layout.nodeMap, viewport.height, viewport.width],
  );

  // Fit on initial mount and when layout mode changes
  const hasFittedInitial = useRef(false);
  useEffect(() => {
    if (viewport.width <= 0 || viewport.height <= 0) return;
    fitToView(hasFittedInitial.current);
    hasFittedInitial.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutMode]);

  // Initial fit once real viewport dimensions arrive
  useEffect(() => {
    if (!hasFittedInitial.current && viewport.width > 0 && viewport.height > 0) {
      fitToView(false);
      hasFittedInitial.current = true;
    }
  }, [fitToView, viewport.height, viewport.width]);

  // Respond to explicit focus requests (e.g. search jump or legend click)
  useEffect(() => {
    if (!focusRequest) return;
    centerOnNode(focusRequest.id, 0.98);
  }, [focusRequest, centerOnNode]);

  // Non-passive wheel zoom toward cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;

      setIsAnimatingCamera(false);
      setCamera((prev) => {
        const nextScale = clamp(prev.scale * zoomFactor, MIN_SCALE, MAX_SCALE);
        const ratio = nextScale / prev.scale;
        return {
          x: pointerX - (pointerX - prev.x) * ratio,
          y: pointerY - (pointerY - prev.y) * ratio,
          scale: nextScale,
        };
      });
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // Ignore drags starting on interactive UI overlays or taxon nodes
    if ((e.target as Element).closest("[data-tree-overlay='true'], [data-tree-node='true']")) {
      return;
    }
    setIsAnimatingCamera(false);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: camera.x,
      originY: camera.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      drag.moved = true;
      setIsDragging(true);
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }

    if (drag.moved) {
      setCamera((prev) => ({
        ...prev,
        x: drag.originX + dx,
        y: drag.originY + dy,
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setIsDragging(false);
  };

  const zoomBy = (factor: number) => {
    const cx = viewport.width / 2;
    const cy = viewport.height / 2;
    setIsAnimatingCamera(true);
    setCamera((prev) => {
      const nextScale = clamp(prev.scale * factor, MIN_SCALE, MAX_SCALE);
      const ratio = nextScale / prev.scale;
      return {
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
        scale: nextScale,
      };
    });
  };

  const switchLayoutMode = (nextMode: TreeLayoutMode) => {
    setLayoutMode(nextMode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("biblos.tree-of-life.layout", nextMode);
    }
  };

  const activeFocusId = hoveredId ?? selectedId;
  const activeAncestorIds = useMemo(
    () => getAncestorIdSet(root, activeFocusId),
    [root, activeFocusId],
  );

  const selectedPositioned: PositionedTreeNode | null = selectedId
    ? layout.nodeMap.get(selectedId) ?? null
    : null;
  const selectedNode = selectedPositioned?.node ?? null;
  const selectedPath = useMemo(
    () => (selectedId ? findNodePath(root, selectedId) ?? [] : []),
    [root, selectedId],
  );
  const selectedSpeciesCount = useMemo(
    () => (selectedNode ? speciesForTreeNode(selectedNode).length : 0),
    [selectedNode],
  );

  // Max depth for radial guide rings
  const maxVisibleDepth = useMemo(
    () => layout.nodes.reduce((max, n) => Math.max(max, n.depth), 0),
    [layout.nodes],
  );

  return (
    <div
      className={`grid gap-3.5 items-stretch ${
        selectedNode && selectedPositioned
          ? "lg:grid-cols-[minmax(0,1fr)_20rem]"
          : "grid-cols-1"
      }`}
    >
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`tree-canvas-shell relative h-[min(66vh,36rem)] min-h-[28rem] w-full overflow-hidden rounded-[1.5rem] border border-white/10 select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
      {/* Subtle radial atmosphere + dot grid */}
      <div className="tree-canvas-grid pointer-events-none absolute inset-0" />

      {/* Main SVG viewport */}
      <svg
        className="h-full w-full block"
        role="img"
        aria-label="Interactive Tree of Life phylogenetic visualization"
      >
        <defs>
          <filter id="tree-node-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="tree-edge-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g
          transform={`translate(${camera.x.toFixed(1)}, ${camera.y.toFixed(1)}) scale(${camera.scale.toFixed(4)})`}
          style={{
            transition: isAnimatingCamera ? "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
          }}
        >
          {/* Radial taxonomic depth rings */}
          {layoutMode === "radial" &&
            Array.from({ length: maxVisibleDepth }, (_, idx) => {
              const ringRadius = (idx + 1) * 165;
              const ringLabels = ["Domain", "Kingdom", "Phylum", "Class", "Order", "Family"];
              return (
                <g key={ringRadius} pointerEvents="none">
                  <circle
                    cx={0}
                    cy={0}
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(221, 191, 135, 0.08)"
                    strokeDasharray="4 8"
                    strokeWidth={1}
                  />
                  {ringLabels[idx] && (
                    <text
                      x={6}
                      y={-ringRadius + 14}
                      fill="rgba(221, 191, 135, 0.28)"
                      fontSize={10}
                      letterSpacing="0.18em"
                      style={{ textTransform: "uppercase" }}
                    >
                      {ringLabels[idx]}
                    </text>
                  )}
                </g>
              );
            })}

          {/* Organic phylogenetic branches */}
          <g>
            {layout.edges.map((edge) => {
              const isHighlighted =
                activeAncestorIds.size > 0 &&
                activeAncestorIds.has(edge.sourceId) &&
                activeAncestorIds.has(edge.targetId);
              const isDimmed = activeAncestorIds.size > 0 && !isHighlighted;

              return (
                <path
                  key={edge.id}
                  d={edge.path}
                  fill="none"
                  stroke={isHighlighted ? edge.tone.stroke : edge.tone.stroke}
                  strokeOpacity={isHighlighted ? 0.95 : isDimmed ? 0.16 : 0.42}
                  strokeWidth={isHighlighted ? 3.2 : 1.8}
                  strokeLinecap="round"
                  filter={isHighlighted ? "url(#tree-edge-glow)" : undefined}
                  style={{ transition: "stroke-opacity 180ms ease, stroke-width 180ms ease" }}
                />
              );
            })}
          </g>

          {/* Interactive Taxon Nodes */}
          <g>
            {layout.nodes.map((item) => {
              const isSelected = selectedId === item.id;
              const isHovered = hoveredId === item.id;
              const isInLineage = activeAncestorIds.has(item.id);
              const isDimmed = activeAncestorIds.size > 0 && !isInLineage;
              const isRoot = item.depth === 0;
              const speciesCount = speciesForTreeNode(item.node).length;

              // For radial mode, place label outward along angle; for cladogram, place label right of orb
              const isLeftHalf =
                layoutMode === "radial" &&
                !isRoot &&
                Math.cos(item.angle) < -0.15;

              const nodeRadius = isRoot ? 24 : item.depth === 1 ? 20 : 17;
              const labelOffsetX =
                layoutMode === "radial"
                  ? isRoot
                    ? 0
                    : isLeftHalf
                      ? -(nodeRadius + 12)
                      : nodeRadius + 12
                  : nodeRadius + 12;
              const labelOffsetY = layoutMode === "radial" && isRoot ? nodeRadius + 18 : -2;
              const textAnchor =
                layoutMode === "radial"
                  ? isRoot
                    ? "middle"
                    : isLeftHalf
                      ? "end"
                      : "start"
                  : "start";

              return (
                <g
                  key={item.id}
                  data-tree-node="true"
                  transform={`translate(${item.x.toFixed(1)}, ${item.y.toFixed(1)})`}
                  opacity={isDimmed ? 0.34 : 1}
                  className="cursor-pointer"
                  style={{ transition: "opacity 180ms ease" }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId((curr) => (curr === item.id ? null : curr))}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNode(item.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (item.hasChildren) {
                      onToggleExpand(item.id);
                    }
                  }}
                >
                  {/* Outer halo on hover/selection */}
                  {(isSelected || isHovered || isRoot) && (
                    <circle
                      r={nodeRadius + (isSelected ? 8 : 5)}
                      fill={item.tone.glow}
                      opacity={isSelected ? 0.34 : isHovered ? 0.24 : 0.14}
                      filter="url(#tree-node-glow)"
                    />
                  )}

                  {/* Main medallion */}
                  <circle
                    r={nodeRadius}
                    fill="#0d130f"
                    stroke={isSelected || isHovered ? "#f0d39c" : item.tone.stroke}
                    strokeWidth={isSelected ? 2.6 : isHovered ? 2.1 : 1.5}
                  />

                  {/* Subtle inner tint */}
                  <circle
                    r={nodeRadius - 3}
                    fill={item.tone.badgeBg}
                    opacity={isSelected || isHovered ? 0.9 : 0.55}
                  />

                  {/* Taxon icon */}
                  {renderSvgNodeIcon(
                    item.node,
                    isSelected || isHovered ? "#fff6e5" : item.tone.text,
                  )}

                  {/* Label + Rank */}
                  <g transform={`translate(${labelOffsetX}, ${labelOffsetY})`}>
                    <text
                      textAnchor={textAnchor}
                      fill={isSelected || isHovered ? "#ffffff" : "#f3ebde"}
                      fontSize={isRoot ? 15 : item.depth <= 2 ? 13.5 : 12.5}
                      fontWeight={isSelected || isRoot ? 700 : 600}
                      fontFamily={isRoot ? "var(--font-display-family)" : "var(--font-ui)"}
                      style={{
                        paintOrder: "stroke",
                        stroke: "#070a08",
                        strokeWidth: 4,
                        strokeLinejoin: "round",
                      }}
                    >
                      {item.node.label}
                    </text>
                    <text
                      y={14}
                      textAnchor={textAnchor}
                      fill={item.tone.text}
                      fillOpacity={0.78}
                      fontSize={9.5}
                      letterSpacing="0.14em"
                      style={{
                        textTransform: "uppercase",
                        paintOrder: "stroke",
                        stroke: "#070a08",
                        strokeWidth: 3.5,
                        strokeLinejoin: "round",
                      }}
                    >
                      {item.node.rank}
                      {speciesCount > 0 ? ` · ${speciesCount}` : ""}
                    </text>
                  </g>

                  {/* Expand / Collapse interactive orb */}
                  {item.hasChildren && (
                    <g
                      transform={`translate(${
                        layoutMode === "cladogram"
                          ? nodeRadius + 1
                          : Math.cos(item.angle) * (nodeRadius + 2)
                      }, ${
                        layoutMode === "cladogram"
                          ? -nodeRadius + 2
                          : Math.sin(item.angle) * (nodeRadius + 2)
                      })`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleExpand(item.id);
                      }}
                    >
                      <circle
                        r={10}
                        fill={item.isExpanded ? "#151d17" : item.tone.stroke}
                        stroke={item.isExpanded ? item.tone.stroke : "#070a08"}
                        strokeWidth={1.5}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={item.isExpanded ? item.tone.text : "#070a08"}
                        fontSize={item.isExpanded ? 12 : 9.5}
                        fontWeight={800}
                      >
                        {item.isExpanded ? "−" : `+${item.hiddenChildCount}`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Top-left floating layout switcher & clade legend */}
      <div
        data-tree-overlay="true"
        className="pointer-events-auto absolute top-3.5 left-3.5 right-3.5 flex flex-wrap items-center gap-2"
      >
        <div className="inline-flex items-center rounded-full border border-white/12 bg-[#0b100d]/90 p-1 backdrop-blur-md shadow-lg">
          <button
            type="button"
            onClick={() => switchLayoutMode("cladogram")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              layoutMode === "cladogram"
                ? "bg-app-accent/20 text-app-accent-strong border border-app-accent/35"
                : "text-app-muted hover:text-white border border-transparent"
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Cladogram
          </button>
          <button
            type="button"
            onClick={() => switchLayoutMode("radial")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              layoutMode === "radial"
                ? "bg-app-accent/20 text-app-accent-strong border border-app-accent/35"
                : "text-app-muted hover:text-white border border-transparent"
            }`}
          >
            <Orbit className="h-3.5 w-3.5" />
            Radial
          </button>
        </div>

        <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0b100d]/85 px-2.5 py-1.5 backdrop-blur-md">
          {LEGEND_CLADES.map((clade) => {
            const tone = CLADE_TONES[clade.id];
            return (
              <button
                key={clade.id}
                type="button"
                onClick={() => onFocusClade(clade.id)}
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.7rem] font-medium text-app-muted hover:bg-white/8 hover:text-white transition cursor-pointer"
                title={`Jump to ${clade.label}`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: tone.stroke, boxShadow: `0 0 6px ${tone.glow}` }}
                />
                {clade.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-left camera controls + hint */}
      <div
        data-tree-overlay="true"
        className="pointer-events-auto absolute bottom-3.5 left-3.5 flex flex-wrap items-center gap-2"
      >
        <div className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-[#0b100d]/90 p-1 backdrop-blur-md shadow-lg">
          <button
            type="button"
            onClick={() => zoomBy(1 / 1.22)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-app-muted hover:bg-white/8 hover:text-white transition cursor-pointer"
            title="Zoom out"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[3.1rem] text-center text-xs font-semibold text-app-text tabular-nums">
            {Math.round(camera.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomBy(1.22)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-app-muted hover:bg-white/8 hover:text-white transition cursor-pointer"
            title="Zoom in"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <div className="mx-0.5 h-4 w-px bg-white/10" />
          <button
            type="button"
            onClick={() => fitToView(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-app-muted hover:bg-white/8 hover:text-white transition cursor-pointer"
            title="Fit entire tree to canvas"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Fit</span>
          </button>
          <button
            type="button"
            onClick={() => centerOnNode("life", 0.95)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-app-muted hover:bg-white/8 hover:text-white transition cursor-pointer"
            title="Center on Life root"
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Root</span>
          </button>
        </div>

        <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-[#0b100d]/75 px-3 py-1.5 text-[0.72rem] text-app-soft backdrop-blur-md">
          Drag to pan · Scroll to zoom · Click orb or double-click node to expand
        </span>
      </div>
      </div>

      {/* Docked Inspector Panel for selected node */}
      {selectedNode && selectedPositioned && (
        <aside
          data-tree-overlay="true"
          className="animate-fade-in flex flex-col max-h-[min(66vh,36rem)] overflow-y-auto rounded-[1.5rem] border border-white/12 bg-[#0c120e]/95 p-4 backdrop-blur-xl shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border"
                style={{
                  backgroundColor: selectedPositioned.tone.badgeBg,
                  borderColor: selectedPositioned.tone.badgeBorder,
                  color: selectedPositioned.tone.text,
                }}
              >
                {renderTreeNodeIcon(selectedNode, "h-4.5 w-4.5")}
              </span>
              <div className="min-w-0">
                <p
                  className="text-[0.65rem] font-semibold uppercase tracking-[0.2em]"
                  style={{ color: selectedPositioned.tone.text }}
                >
                  {selectedNode.rank}
                </p>
                <h3 className="truncate font-display text-2xl font-semibold leading-tight text-white">
                  {selectedNode.label}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectNode(null)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-app-soft hover:bg-white/10 hover:text-white transition cursor-pointer"
              title="Close inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Evolutionary lineage breadcrumbs */}
          {selectedPath.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-1 rounded-xl border border-white/7 bg-white/[0.02] px-2.5 py-2 text-[0.72rem] text-app-soft">
              {selectedPath.map((crumb, idx) => (
                <span key={crumb.id} className="inline-flex items-center gap-1">
                  {idx > 0 && <ChevronRight className="h-3 w-3 opacity-50" />}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectNode(crumb.id);
                      centerOnNode(crumb.id);
                    }}
                    className={`cursor-pointer transition hover:text-app-accent-strong ${
                      crumb.id === selectedNode.id ? "font-semibold text-app-text" : ""
                    }`}
                  >
                    {crumb.label}
                  </button>
                </span>
              ))}
            </div>
          )}

          <p className="mt-3 text-sm leading-6 text-app-muted">{selectedNode.description}</p>

          {/* Quick metrics */}
          <div className="mt-3.5 flex flex-wrap gap-2">
            {selectedSpeciesCount > 0 && (
              <span className="tag-chip !min-h-7 !px-2.5 !py-1 !text-xs text-app-accent-strong">
                <Sparkles className="h-3 w-3 text-app-accent" />
                {selectedSpeciesCount} curated species
              </span>
            )}
            {selectedPositioned.totalDescendants > 0 && (
              <span className="tag-chip !min-h-7 !px-2.5 !py-1 !text-xs">
                {selectedPositioned.totalDescendants} sub-branches
              </span>
            )}
          </div>

          {/* Actions */}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to={`/life-class/${selectedNode.id}`}
              className="primary-button !min-h-10 flex-1 !px-4 !py-2 text-xs"
            >
              <BinocularsIcon className="h-3.5 w-3.5" />
              Explore Life Class
            </Link>
            {selectedPositioned.hasChildren && (
              <button
                type="button"
                onClick={() => onToggleExpand(selectedNode.id)}
                className="ghost-button !min-h-10 !px-3.5 !py-2 text-xs"
              >
                {selectedPositioned.isExpanded ? "Collapse" : "Expand"}
              </button>
            )}
          </div>

          {/* Direct child branches */}
          {(selectedNode.children?.length ?? 0) > 0 && (
            <div className="mt-4 border-t border-white/8 pt-3">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-app-soft">
                Direct Branches ({selectedNode.children?.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedNode.children?.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => {
                      if (!selectedPositioned.isExpanded) {
                        onToggleExpand(selectedNode.id);
                      }
                      onFocusClade(child.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-app-text hover:border-app-accent/35 hover:bg-app-accent/10 transition cursor-pointer"
                  >
                    <span className="text-app-accent">{renderTreeNodeIcon(child, "h-3 w-3")}</span>
                    {child.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
