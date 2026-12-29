import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ChevronRight,
  Compass,
  Maximize2,
  Minus,
  Plus,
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
import { getNodeCoverData } from "../data/classCovers";
import {
  computeTreeLayout,
  getAncestorIdSet,
  type PositionedTreeNode,
  type TreeLayoutMode,
} from "../utils/treeLayout";
import { getStoredTheme, subscribeTheme, type BiblosTheme } from "../services/themeService";

type Camera = {
  x: number;
  y: number;
  scale: number;
};

type InteractiveTreeCanvasProps = {
  root: TreeNode;
  expandedIds: Set<string>;
  selectedId: string | null;
  layoutMode: TreeLayoutMode;
  showImages: boolean;
  showRanks: boolean;
  highlightLineage: boolean;
  focusRequest: { id: string; nonce: number } | null;
  onSelectNode: (id: string | null) => void;
  onToggleExpand: (id: string) => void;
  onFocusClade: (id: string) => void;
};

const MIN_SCALE = 0.28;
const MAX_SCALE = 2.2;
const DRAG_THRESHOLD_PX = 5;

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
  const props = { x: -8.5, y: -8.5, width: 17, height: 17, style: { color } };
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
  layoutMode,
  showImages,
  showRanks,
  highlightLineage,
  focusRequest,
  onSelectNode,
  onToggleExpand,
  onFocusClade,
}: InteractiveTreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [theme, setTheme] = useState<BiblosTheme>(() => getStoredTheme());
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [viewport, setViewport] = useState({ width: 880, height: 600 });
  const [camera, setCamera] = useState<Camera>({ x: 100, y: 300, scale: 0.85 });
  const [isDragging, setIsDragging] = useState(false);
  const [isAnimatingCamera, setIsAnimatingCamera] = useState(false);

  useEffect(() => subscribeTheme(setTheme), []);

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

  // Theme-aware Living Systems / Nocturnal Museum palette strictly within design tokens
  const palette = useMemo(() => {
    if (theme === "dark") {
      return {
        nodeFill: "#18231D",
        nodeStroke: "#A5B8A2",
        edgeBase: "#6E8473",
        highlight: "#D86A52",
        highlightSoft: "rgba(216, 106, 82, 0.25)",
        label: "#E6E3D6",
        labelHalo: "#101814",
        rankText: "#C0A574",
        ringStroke: "rgba(192, 165, 116, 0.14)",
        orbBg: "#202E27",
        orbText: "#E6E3D6",
        orbCollapsedBg: "#C0A574",
        orbCollapsedText: "#101814",
      };
    }
    return {
      nodeFill: "#FAF8F2",
      nodeStroke: "#4A664D",
      edgeBase: "#7A8C7D",
      highlight: "#CB5A42",
      highlightSoft: "rgba(203, 90, 66, 0.20)",
      label: "#18211F",
      labelHalo: "#FAF8F2",
      rankText: "#5B6A62",
      ringStroke: "rgba(24, 33, 31, 0.11)",
      orbBg: "#FAF8F2",
      orbText: "#18211F",
      orbCollapsedBg: "#18211F",
      orbCollapsedText: "#F2F0E6",
    };
  }, [theme]);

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
      const vw = Math.max(300, viewport.width);
      const vh = Math.max(300, viewport.height);
      const scaleX = (vw - 56) / Math.max(1, bounds.width);
      const scaleY = (vh - 88) / Math.max(1, bounds.height);
      const nextScale = clamp(Math.min(scaleX, scaleY, 1.08), MIN_SCALE, 1.25);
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
      const vw = Math.max(300, viewport.width);
      const vh = Math.max(300, viewport.height);
      setIsAnimatingCamera(true);
      setCamera((prev) => {
        const nextScale = clamp(targetScale ?? Math.max(prev.scale, 0.9), MIN_SCALE, MAX_SCALE);
        return {
          x: vw * 0.46 - target.x * nextScale,
          y: vh * 0.5 - target.y * nextScale,
          scale: nextScale,
        };
      });
    },
    [layout.nodeMap, viewport.height, viewport.width],
  );

  const hasFittedInitial = useRef(false);
  useEffect(() => {
    if (viewport.width <= 0 || viewport.height <= 0) return;
    fitToView(hasFittedInitial.current);
    hasFittedInitial.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutMode]);

  useEffect(() => {
    if (!hasFittedInitial.current && viewport.width > 0 && viewport.height > 0) {
      fitToView(false);
      hasFittedInitial.current = true;
    }
  }, [fitToView, viewport.height, viewport.width]);

  useEffect(() => {
    if (!focusRequest) return;
    centerOnNode(focusRequest.id, 0.96);
  }, [focusRequest, centerOnNode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setIsAnimatingCamera(false);
      setCamera((prev) => {
        const nextScale = clamp(prev.scale * zoomFactor, MIN_SCALE, MAX_SCALE);
        const ratio = nextScale / prev.scale;
        return {
          x: px - (px - prev.x) * ratio,
          y: py - (py - prev.y) * ratio,
          scale: nextScale,
        };
      });
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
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

  const activeFocusId = highlightLineage ? hoveredId ?? selectedId : null;
  const activeAncestorIds = useMemo(
    () => getAncestorIdSet(root, activeFocusId),
    [root, activeFocusId],
  );

  const selectedPositioned: PositionedTreeNode | null = selectedId
    ? layout.nodeMap.get(selectedId) ?? null
    : null;
  const selectedNode = selectedPositioned?.node ?? null;
  const selectedCover = selectedNode ? getNodeCoverData(selectedNode.id) : null;
  const selectedPath = useMemo(
    () => (selectedId ? findNodePath(root, selectedId) ?? [] : []),
    [root, selectedId],
  );
  const selectedSpeciesCount = useMemo(
    () => (selectedNode ? speciesForTreeNode(selectedNode).length : 0),
    [selectedNode],
  );

  const maxVisibleDepth = useMemo(
    () => layout.nodes.reduce((max, n) => Math.max(max, n.depth), 0),
    [layout.nodes],
  );

  // Minimap viewport rectangle in tree-world coordinates
  const minimapRect = useMemo(() => {
    const viewX = -camera.x / camera.scale;
    const viewY = -camera.y / camera.scale;
    const viewW = viewport.width / camera.scale;
    const viewH = viewport.height / camera.scale;
    return { x: viewX, y: viewY, width: viewW, height: viewH };
  }, [camera, viewport]);

  return (
    <div
      className={`grid gap-4 items-stretch ${
        selectedNode && selectedPositioned
          ? "xl:grid-cols-[minmax(0,1fr)_19.5rem]"
          : "grid-cols-1"
      }`}
    >
      {/* Interactive SVG Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`tree-canvas-shell relative h-[min(70vh,40rem)] min-h-[30rem] w-full overflow-hidden rounded-xl select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <div className="tree-canvas-grid pointer-events-none absolute inset-0" />

        <svg
          className="h-full w-full block"
          role="img"
          aria-label="Interactive Tree of Life taxonomy and clade explorer"
        >
          <defs>
            {layout.nodes.map((item) => {
              const r = item.depth === 0 ? 22 : item.depth === 1 ? 19 : 16;
              return (
                <clipPath key={`clip-${item.id}`} id={`node-clip-${item.id}`}>
                  <circle cx={0} cy={0} r={r - 2} />
                </clipPath>
              );
            })}
          </defs>

          <g
            transform={`translate(${camera.x.toFixed(1)}, ${camera.y.toFixed(1)}) scale(${camera.scale.toFixed(4)})`}
            style={{
              transition: isAnimatingCamera
                ? "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)"
                : "none",
            }}
          >
            {/* Radial depth guide rings */}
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
                      stroke={palette.ringStroke}
                      strokeDasharray="4 7"
                      strokeWidth={1}
                    />
                    {ringLabels[idx] && (
                      <text
                        x={8}
                        y={-ringRadius + 14}
                        fill={palette.rankText}
                        fillOpacity={0.55}
                        fontSize={10}
                        letterSpacing="0.16em"
                        style={{ textTransform: "uppercase" }}
                      >
                        {ringLabels[idx]}
                      </text>
                    )}
                  </g>
                );
              })}

            {/* Phylogenetic / Taxonomic Branches */}
            <g>
              {layout.edges.map((edge) => {
                const isHighlighted =
                  highlightLineage &&
                  activeAncestorIds.size > 0 &&
                  activeAncestorIds.has(edge.sourceId) &&
                  activeAncestorIds.has(edge.targetId);
                const isDimmed =
                  highlightLineage && activeAncestorIds.size > 0 && !isHighlighted;

                return (
                  <path
                    key={edge.id}
                    d={edge.path}
                    fill="none"
                    stroke={isHighlighted ? palette.highlight : palette.edgeBase}
                    strokeOpacity={isHighlighted ? 0.96 : isDimmed ? 0.36 : 0.62}
                    strokeWidth={isHighlighted ? 3 : 1.7}
                    strokeLinecap="round"
                    style={{ transition: "stroke-opacity 160ms ease, stroke-width 160ms ease" }}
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
                const isDimmed =
                  highlightLineage && activeAncestorIds.size > 0 && !isInLineage;
                const isRoot = item.depth === 0;
                const cover = showImages ? getNodeCoverData(item.node.id) : null;
                const speciesCount = speciesForTreeNode(item.node).length;

                const isLeftHalf =
                  layoutMode === "radial" && !isRoot && Math.cos(item.angle) < -0.15;
                const nodeRadius = isRoot ? 22 : item.depth === 1 ? 19 : 16;
                const labelOffsetX =
                  layoutMode === "radial"
                    ? isRoot
                      ? 0
                      : isLeftHalf
                        ? -(nodeRadius + 11)
                        : nodeRadius + 11
                    : nodeRadius + 11;
                const labelOffsetY = layoutMode === "radial" && isRoot ? nodeRadius + 16 : -1;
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
                    opacity={isDimmed ? 0.62 : 1}
                    className="cursor-pointer"
                    style={{ transition: "opacity 160ms ease" }}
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
                    {/* Active halo */}
                    {(isSelected || isHovered) && (
                      <circle
                        r={nodeRadius + 6}
                        fill={palette.highlightSoft}
                      />
                    )}

                    {/* Node medallion */}
                    <circle
                      r={nodeRadius}
                      fill={palette.nodeFill}
                      stroke={isSelected || isHovered ? palette.highlight : palette.nodeStroke}
                      strokeWidth={isSelected ? 2.6 : isHovered ? 2.1 : 1.5}
                    />

                    {/* Specimen thumbnail OR crisp vector icon */}
                    {cover?.thumbnailUrl ? (
                      <image
                        href={cover.thumbnailUrl}
                        x={-(nodeRadius - 2)}
                        y={-(nodeRadius - 2)}
                        width={(nodeRadius - 2) * 2}
                        height={(nodeRadius - 2) * 2}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#node-clip-${item.id})`}
                      />
                    ) : (
                      renderSvgNodeIcon(
                        item.node,
                        isSelected || isHovered ? palette.highlight : palette.nodeStroke,
                      )
                    )}

                    {/* Clickable Label & Optional Rank */}
                    <g transform={`translate(${labelOffsetX}, ${labelOffsetY})`}>
                      <text
                        textAnchor={textAnchor}
                        fill={isSelected ? palette.highlight : palette.label}
                        fontSize={isRoot ? 15 : item.depth <= 2 ? 13 : 12}
                        fontWeight={isSelected || isRoot ? 800 : 600}
                        style={{
                          paintOrder: "stroke",
                          stroke: palette.labelHalo,
                          strokeWidth: 4,
                          strokeLinejoin: "round",
                        }}
                      >
                        {item.node.label}
                      </text>
                      {showRanks && (
                        <text
                          y={13}
                          textAnchor={textAnchor}
                          fill={palette.rankText}
                          fontSize={9}
                          fontWeight={600}
                          letterSpacing="0.14em"
                          style={{
                            textTransform: "uppercase",
                            paintOrder: "stroke",
                            stroke: palette.labelHalo,
                            strokeWidth: 3.5,
                            strokeLinejoin: "round",
                          }}
                        >
                          {item.node.rank}
                          {speciesCount > 0 ? ` · ${speciesCount}` : ""}
                        </text>
                      )}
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
                          r={9.5}
                          fill={item.isExpanded ? palette.orbBg : palette.orbCollapsedBg}
                          stroke={item.isExpanded ? palette.nodeStroke : palette.orbCollapsedBg}
                          strokeWidth={1.4}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={item.isExpanded ? palette.orbText : palette.orbCollapsedText}
                          fontSize={item.isExpanded ? 11 : 9}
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

        {/* Bottom-left Camera Controls & Schematic Disclaimer */}
        <div
          data-tree-overlay="true"
          className="pointer-events-auto absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-1 backdrop-blur-md shadow-md">
            <button
              type="button"
              onClick={() => zoomBy(1 / 1.22)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[2.9rem] text-center text-xs font-bold text-[var(--ink-primary)] tabular-nums">
              {Math.round(camera.scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomBy(1.22)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-[var(--border-hairline)]" />
            <button
              type="button"
              onClick={() => fitToView(true)}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              title="Fit entire tree"
            >
              <Maximize2 className="h-3 w-3" /> Fit
            </button>
            <button
              type="button"
              onClick={() => centerOnNode("life", 0.92)}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              title="Center on Life root"
            >
              <Compass className="h-3 w-3" /> Root
            </button>
          </div>

          <span className="hidden md:inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 px-3 py-1 text-[0.68rem] text-[var(--ink-muted)] backdrop-blur-md">
            Schematic taxonomic &amp; clade hierarchy (branch lengths are not scaled divergence ages)
          </span>
        </div>

        {/* Bottom-right Live Overview Minimap (matches 04_Tree_of_Life.png) */}
        <div
          data-tree-overlay="true"
          className="hidden sm:block pointer-events-auto absolute top-3 right-3 w-36 h-24 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)]/92 p-1.5 backdrop-blur-md shadow-md"
          title="Tree overview minimap (click to fit)"
          onClick={() => fitToView(true)}
        >
          <svg
            viewBox={`${layout.bounds.minX} ${layout.bounds.minY} ${Math.max(1, layout.bounds.width)} ${Math.max(1, layout.bounds.height)}`}
            className="h-full w-full cursor-pointer"
            preserveAspectRatio="xMidYMid meet"
          >
            {layout.edges.map((edge) => (
              <path
                key={`mini-${edge.id}`}
                d={edge.path}
                fill="none"
                stroke={palette.edgeBase}
                strokeWidth={Math.max(4, layout.bounds.width / 180)}
                strokeOpacity={0.55}
              />
            ))}
            <rect
              x={minimapRect.x}
              y={minimapRect.y}
              width={minimapRect.width}
              height={minimapRect.height}
              fill={palette.highlightSoft}
              stroke={palette.highlight}
              strokeWidth={Math.max(6, layout.bounds.width / 120)}
              rx={16}
            />
          </svg>
        </div>
      </div>

      {/* Docked Selected Clade Inspector */}
      {selectedNode && selectedPositioned && (
        <aside
          data-tree-overlay="true"
          className="flex flex-col max-h-[min(70vh,40rem)] overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="eyebrow-label">Selected Clade</span>
              <h2 className="mt-1 truncate text-2xl font-extrabold tracking-[-0.025em] text-[var(--ink-primary)]">
                {selectedNode.label}
              </h2>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                {selectedNode.rank}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectNode(null)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              title="Close inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {selectedCover?.thumbnailUrl && (
            <div className="mt-3 h-36 w-full shrink-0 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
              <img
                src={selectedCover.thumbnailUrl}
                alt={selectedNode.label}
                onError={(e) => {
                  const parent = e.currentTarget.parentElement;
                  if (parent) parent.style.display = "none";
                }}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          {/* Evolutionary Lineage Breadcrumbs */}
          {selectedPath.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-[0.72rem] text-[var(--ink-muted)]">
              {selectedPath.map((crumb, idx) => (
                <span key={crumb.id} className="inline-flex items-center gap-1">
                  {idx > 0 && <ChevronRight className="h-3 w-3 opacity-50" />}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectNode(crumb.id);
                      centerOnNode(crumb.id);
                    }}
                    className={`cursor-pointer hover:text-[var(--accent-primary)] transition ${
                      crumb.id === selectedNode.id ? "font-bold text-[var(--accent-primary)]" : ""
                    }`}
                  >
                    {crumb.label}
                  </button>
                </span>
              ))}
            </div>
          )}

          <p className="mt-3 text-xs leading-6 text-[var(--ink-secondary)]">
            {selectedNode.description}
          </p>

          <div className="mt-3.5 grid grid-cols-2 gap-2 border-y border-[var(--border-hairline)] py-3 text-xs">
            <div>
              <span className="block text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Curated Links
              </span>
              <strong className="text-sm font-extrabold text-[var(--ink-primary)]">
                {selectedSpeciesCount > 0 ? `${selectedSpeciesCount} seeded` : "Open class"}
              </strong>
            </div>
            <div>
              <span className="block text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Sub-branches
              </span>
              <strong className="text-sm font-extrabold text-[var(--ink-primary)]">
                {selectedPositioned.totalDescendants}
              </strong>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to={`/life-class/${selectedNode.id}`}
              className="primary-button !rounded-lg !min-h-9 flex-1 text-xs"
            >
              Explore {selectedNode.label} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {selectedPositioned.hasChildren && (
              <button
                type="button"
                onClick={() => onToggleExpand(selectedNode.id)}
                className="ghost-button !rounded-lg !min-h-9 !px-3 text-xs"
              >
                {selectedPositioned.isExpanded ? "Collapse" : "Expand"}
              </button>
            )}
          </div>

          {(selectedNode.children?.length ?? 0) > 0 && (
            <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-2">
                Descendants ({selectedNode.children?.length})
              </p>
              <div className="grid gap-1.5">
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
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-left text-xs hover:border-[var(--accent-primary)] transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-[var(--accent-primary)] shrink-0">
                        {renderTreeNodeIcon(child, "h-3.5 w-3.5")}
                      </span>
                      <span className="truncate font-semibold text-[var(--ink-primary)]">
                        {child.label}
                      </span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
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
