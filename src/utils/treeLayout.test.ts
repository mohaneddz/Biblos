import { describe, expect, it } from "vitest";
import { collectExpandableNodeIds, flattenTree, treeOfLife } from "../data/treeOfLife";
import {
  computeTreeLayout,
  countAllDescendants,
  getAncestorIdSet,
  searchTreeNodes,
} from "./treeLayout";

describe("treeLayout engine", () => {
  it("computes finite, non-overlapping cladogram coordinates for all expanded nodes", () => {
    const allExpanded = new Set(collectExpandableNodeIds(treeOfLife));
    const layout = computeTreeLayout(treeOfLife, allExpanded, "cladogram");
    const totalNodes = flattenTree(treeOfLife).length;

    expect(layout.nodes).toHaveLength(totalNodes);
    expect(layout.edges).toHaveLength(totalNodes - 1);

    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }

    // All visible leaves should occupy distinct vertical positions
    const leafYs = layout.nodes
      .filter((n) => !n.isExpanded)
      .map((n) => n.y);
    expect(new Set(leafYs).size).toBe(leafYs.length);
  });

  it("computes finite radial canopy coordinates with Life anchored at origin", () => {
    const expanded = new Set(["life", "eukaryota", "metazoa", "chordata"]);
    const layout = computeTreeLayout(treeOfLife, expanded, "radial");

    const rootNode = layout.nodeMap.get("life");
    expect(rootNode).toBeDefined();
    expect(rootNode?.x).toBe(0);
    expect(rootNode?.y).toBe(0);

    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
      expect(Number.isFinite(node.angle)).toBe(true);
    }
    expect(layout.bounds.width).toBeGreaterThan(0);
    expect(layout.bounds.height).toBeGreaterThan(0);
  });

  it("tracks collapsed hidden child counts accurately", () => {
    const onlyRoot = new Set(["life"]);
    const layout = computeTreeLayout(treeOfLife, onlyRoot, "cladogram");

    const eukaryota = layout.nodeMap.get("eukaryota");
    expect(eukaryota).toBeDefined();
    expect(eukaryota?.isExpanded).toBe(false);
    expect(eukaryota?.hiddenChildCount).toBe(4);
    expect(countAllDescendants(treeOfLife)).toBeGreaterThan(30);
  });

  it("traces complete evolutionary ancestor chains for lineage highlighting", () => {
    const ancestors = getAncestorIdSet(treeOfLife, "saurischia");
    expect([...ancestors]).toEqual([
      "life",
      "eukaryota",
      "metazoa",
      "chordata",
      "reptilia",
      "saurischia",
    ]);
  });

  it("ranks exact and prefix search matches first", () => {
    const results = searchTreeNodes(treeOfLife, "felidae");
    expect(results[0]?.id).toBe("felidae");

    const dinoResults = searchTreeNodes(treeOfLife, "dinosaur");
    expect(dinoResults.some((n) => n.id === "saurischia")).toBe(true);
    expect(dinoResults.some((n) => n.id === "ornithischia")).toBe(true);
  });
});
