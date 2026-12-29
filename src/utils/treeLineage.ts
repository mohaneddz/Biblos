import { findNodePath, treeOfLife, type TreeNode } from "../data/treeOfLife";
import { lineageShapeForTaxon, type LineageShape } from "./lineage";

function ownShape(node: TreeNode): LineageShape | null {
  for (const name of [node.id, node.label, node.scope?.className, node.scope?.phylum, node.scope?.kingdom]) {
    const shape = name ? lineageShapeForTaxon(name) : null;
    if (shape) return shape;
  }
  return null;
}

/** Silhouette of a branch: its own, or the nearest one inherited from below it on the tree. */
export function shapeOfNode(node: TreeNode): LineageShape {
  const path = findNodePath(treeOfLife, node.id) ?? [node];
  for (const step of [...path].reverse()) {
    const shape = ownShape(step);
    if (shape) return shape;
  }
  return "microbe";
}
