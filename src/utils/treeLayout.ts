import type { TreeNode } from "../data/treeOfLife";

export type TreeLayoutMode = "cladogram" | "radial";

export type CladeTone = {
  id: string;
  stroke: string;
  glow: string;
  badgeBg: string;
  badgeBorder: string;
  text: string;
};

export const CLADE_TONES: Record<string, CladeTone> = {
  life: {
    id: "life",
    stroke: "#f0d39c",
    glow: "rgba(240, 211, 156, 0.44)",
    badgeBg: "rgba(240, 211, 156, 0.14)",
    badgeBorder: "rgba(240, 211, 156, 0.42)",
    text: "#f0d39c",
  },
  bacteria: {
    id: "bacteria",
    stroke: "#929778",
    glow: "rgba(146, 151, 120, 0.38)",
    badgeBg: "rgba(146, 151, 120, 0.14)",
    badgeBorder: "rgba(146, 151, 120, 0.38)",
    text: "#c7cbb3",
  },
  archaea: {
    id: "archaea",
    stroke: "#c9a45c",
    glow: "rgba(201, 164, 92, 0.4)",
    badgeBg: "rgba(201, 164, 92, 0.14)",
    badgeBorder: "rgba(201, 164, 92, 0.38)",
    text: "#e6cb94",
  },
  plantae: {
    id: "plantae",
    stroke: "#6eab63",
    glow: "rgba(110, 171, 99, 0.42)",
    badgeBg: "rgba(110, 171, 99, 0.15)",
    badgeBorder: "rgba(110, 171, 99, 0.42)",
    text: "#a3d19a",
  },
  fungi: {
    id: "fungi",
    stroke: "#b9ae9e",
    glow: "rgba(185, 174, 158, 0.35)",
    badgeBg: "rgba(185, 174, 158, 0.13)",
    badgeBorder: "rgba(185, 174, 158, 0.35)",
    text: "#dfd6c7",
  },
  protists: {
    id: "protists",
    stroke: "#6f8f57",
    glow: "rgba(111, 143, 87, 0.38)",
    badgeBg: "rgba(111, 143, 87, 0.14)",
    badgeBorder: "rgba(111, 143, 87, 0.38)",
    text: "#a9c495",
  },
  metazoa: {
    id: "metazoa",
    stroke: "#ddbf87",
    glow: "rgba(221, 191, 135, 0.42)",
    badgeBg: "rgba(221, 191, 135, 0.14)",
    badgeBorder: "rgba(221, 191, 135, 0.38)",
    text: "#f0d39c",
  },
};

export type PositionedTreeNode = {
  node: TreeNode;
  id: string;
  parentId: string | null;
  depth: number;
  x: number;
  y: number;
  /** Angle in radians for radial mode (0 = right, increasing clockwise) */
  angle: number;
  hasChildren: boolean;
  isExpanded: boolean;
  hiddenChildCount: number;
  totalDescendants: number;
  tone: CladeTone;
};

export type PositionedTreeEdge = {
  id: string;
  sourceId: string;
  targetId: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  path: string;
  tone: CladeTone;
};

export type TreeLayoutBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
};

export type ComputedTreeLayout = {
  nodes: PositionedTreeNode[];
  edges: PositionedTreeEdge[];
  nodeMap: Map<string, PositionedTreeNode>;
  bounds: TreeLayoutBounds;
};

const CLADOGRAM_DEPTH_STEP = 250;
const CLADOGRAM_LEAF_STEP = 74;
const RADIAL_RING_STEP = 165;

export function countAllDescendants(node: TreeNode): number {
  if (!node.children?.length) {
    return 0;
  }
  return node.children.reduce((sum, child) => sum + 1 + countAllDescendants(child), 0);
}

export function resolveCladeTone(nodeId: string, inheritedTone: CladeTone): CladeTone {
  if (nodeId in CLADE_TONES) {
    return CLADE_TONES[nodeId];
  }
  return inheritedTone;
}

type VisibleSubtree = {
  node: TreeNode;
  parentId: string | null;
  depth: number;
  tone: CladeTone;
  hasChildren: boolean;
  isExpanded: boolean;
  hiddenChildCount: number;
  totalDescendants: number;
  visibleChildren: VisibleSubtree[];
  leafWeight: number;
};

function buildVisibleSubtree(
  node: TreeNode,
  expandedIds: Set<string>,
  parentId: string | null,
  depth: number,
  inheritedTone: CladeTone,
): VisibleSubtree {
  const tone = resolveCladeTone(node.id, inheritedTone);
  const children = node.children ?? [];
  const hasChildren = children.length > 0;
  const isExpanded = hasChildren && expandedIds.has(node.id);
  const totalDescendants = countAllDescendants(node);

  const visibleChildren = isExpanded
    ? children.map((child) => buildVisibleSubtree(child, expandedIds, node.id, depth + 1, tone))
    : [];

  const leafWeight =
    visibleChildren.length > 0
      ? visibleChildren.reduce((sum, child) => sum + child.leafWeight, 0)
      : 1;

  return {
    node,
    parentId,
    depth,
    tone,
    hasChildren,
    isExpanded,
    hiddenChildCount: hasChildren && !isExpanded ? children.length : 0,
    totalDescendants,
    visibleChildren,
    leafWeight,
  };
}

function buildCladogramEdgePath(x1: number, y1: number, x2: number, y2: number): string {
  const midX = x1 + (x2 - x1) * 0.52;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${midX.toFixed(1)} ${y1.toFixed(1)}, ${midX.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function buildRadialEdgePath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourceDepth: number,
  targetAngle: number,
): string {
  const rSource = sourceDepth * RADIAL_RING_STEP;
  const rMid = rSource + RADIAL_RING_STEP * 0.45;
  const ctrlX = Math.cos(targetAngle) * rMid;
  const ctrlY = Math.sin(targetAngle) * rMid;
  return `M ${sourceX.toFixed(1)} ${sourceY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)}, ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;
}

export function computeTreeLayout(
  root: TreeNode,
  expandedIds: Set<string>,
  mode: TreeLayoutMode,
): ComputedTreeLayout {
  const tree = buildVisibleSubtree(root, expandedIds, null, 0, CLADE_TONES.life);
  const nodes: PositionedTreeNode[] = [];
  const edges: PositionedTreeEdge[] = [];
  const nodeMap = new Map<string, PositionedTreeNode>();

  if (mode === "cladogram") {
    let nextLeafIndex = 0;

    const place = (sub: VisibleSubtree): PositionedTreeNode => {
      const placedChildren = sub.visibleChildren.map(place);
      let y: number;

      if (placedChildren.length === 0) {
        y = nextLeafIndex * CLADOGRAM_LEAF_STEP;
        nextLeafIndex += 1;
      } else {
        const firstY = placedChildren[0].y;
        const lastY = placedChildren[placedChildren.length - 1].y;
        y = (firstY + lastY) / 2;
      }

      const x = sub.depth * CLADOGRAM_DEPTH_STEP;
      const positioned: PositionedTreeNode = {
        node: sub.node,
        id: sub.node.id,
        parentId: sub.parentId,
        depth: sub.depth,
        x,
        y,
        angle: 0,
        hasChildren: sub.hasChildren,
        isExpanded: sub.isExpanded,
        hiddenChildCount: sub.hiddenChildCount,
        totalDescendants: sub.totalDescendants,
        tone: sub.tone,
      };

      nodes.push(positioned);
      nodeMap.set(positioned.id, positioned);

      for (const child of placedChildren) {
        edges.push({
          id: `${positioned.id}->${child.id}`,
          sourceId: positioned.id,
          targetId: child.id,
          sourceX: positioned.x,
          sourceY: positioned.y,
          targetX: child.x,
          targetY: child.y,
          path: buildCladogramEdgePath(positioned.x, positioned.y, child.x, child.y),
          tone: child.tone,
        });
      }

      return positioned;
    };

    place(tree);
  } else {
    // Radial phylogenetic canopy: root at (0, 0), subtrees allocated proportional angular wedges
    const totalLeaves = Math.max(1, tree.leafWeight);
    const fullCircle = Math.PI * 2;
    const startOffset = -Math.PI / 2;

    const placeRadial = (
      sub: VisibleSubtree,
      angleStart: number,
      angleSpan: number,
    ): PositionedTreeNode => {
      const midAngle = sub.depth === 0 ? 0 : angleStart + angleSpan / 2;
      const radius = sub.depth * RADIAL_RING_STEP;
      const x = sub.depth === 0 ? 0 : Math.cos(midAngle) * radius;
      const y = sub.depth === 0 ? 0 : Math.sin(midAngle) * radius;

      const positioned: PositionedTreeNode = {
        node: sub.node,
        id: sub.node.id,
        parentId: sub.parentId,
        depth: sub.depth,
        x,
        y,
        angle: midAngle,
        hasChildren: sub.hasChildren,
        isExpanded: sub.isExpanded,
        hiddenChildCount: sub.hiddenChildCount,
        totalDescendants: sub.totalDescendants,
        tone: sub.tone,
      };

      nodes.push(positioned);
      nodeMap.set(positioned.id, positioned);

      let cursor = angleStart;
      for (const child of sub.visibleChildren) {
        const childSpan =
          sub.depth === 0
            ? (child.leafWeight / totalLeaves) * fullCircle
            : (child.leafWeight / Math.max(1, sub.leafWeight)) * angleSpan;
        const placedChild = placeRadial(child, cursor, childSpan);
        edges.push({
          id: `${positioned.id}->${placedChild.id}`,
          sourceId: positioned.id,
          targetId: placedChild.id,
          sourceX: positioned.x,
          sourceY: positioned.y,
          targetX: placedChild.x,
          targetY: placedChild.y,
          path: buildRadialEdgePath(
            positioned.x,
            positioned.y,
            placedChild.x,
            placedChild.y,
            positioned.depth,
            placedChild.angle,
          ),
          tone: placedChild.tone,
        });
        cursor += childSpan;
      }

      return positioned;
    };

    placeRadial(tree, startOffset, fullCircle);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 0;
    minY = 0;
    maxY = 0;
  }

  const padX = mode === "cladogram" ? 200 : 180;
  const padY = mode === "cladogram" ? 110 : 140;

  return {
    nodes,
    edges,
    nodeMap,
    bounds: {
      minX: minX - padX,
      maxX: maxX + padX,
      minY: minY - padY,
      maxY: maxY + padY,
      width: maxX - minX + padX * 2,
      height: maxY - minY + padY * 2,
    },
  };
}

export function getAncestorIdSet(root: TreeNode, targetId: string | null): Set<string> {
  const result = new Set<string>();
  if (!targetId) {
    return result;
  }

  function walk(node: TreeNode, trail: string[]): boolean {
    const nextTrail = [...trail, node.id];
    if (node.id === targetId) {
      nextTrail.forEach((id) => result.add(id));
      return true;
    }
    for (const child of node.children ?? []) {
      if (walk(child, nextTrail)) {
        return true;
      }
    }
    return false;
  }

  walk(root, []);
  return result;
}

export function searchTreeNodes(root: TreeNode, query: string): TreeNode[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return [];
  }

  const matches: Array<{ node: TreeNode; score: number }> = [];

  function walk(node: TreeNode) {
    const label = node.label.toLowerCase();
    const rank = node.rank.toLowerCase();
    const desc = node.description.toLowerCase();

    let score = 0;
    if (label === trimmed) score = 100;
    else if (label.startsWith(trimmed)) score = 80;
    else if (label.includes(trimmed)) score = 60;
    else if (rank.includes(trimmed)) score = 40;
    else if (desc.includes(trimmed)) score = 20;

    if (score > 0) {
      matches.push({ node, score });
    }
    node.children?.forEach(walk);
  }

  walk(root);
  return matches.sort((a, b) => b.score - a.score || a.node.label.localeCompare(b.node.label)).map((m) => m.node);
}
