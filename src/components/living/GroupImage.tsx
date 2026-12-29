import { getNodeCoverData, hasNodeCover } from "../../data/classCovers";
import type { TreeNode } from "../../data/treeOfLife";
import { assetUrl } from "../../services/assetPackLoader";
import { lineageByShape, type LineageShape } from "../../utils/lineage";

/** Photograph of a group of organisms, or its engraving when no photograph has been chosen. */
export function GroupImage({ node, shape, size }: { node: TreeNode; shape: LineageShape; size: "heroUrl" | "thumbnailUrl" }) {
  if (hasNodeCover(node.id)) {
    return <img src={getNodeCoverData(node.id)[size]} alt="" draggable={false} className="h-full w-full object-cover" />;
  }
  const lineage = lineageByShape(shape);
  return (
    <div className="flex h-full w-full items-center justify-center" style={{ backgroundColor: lineage.tint }}>
      <img src={assetUrl(lineage.engraving)} alt="" draggable={false} className="h-[62%] object-contain" />
    </div>
  );
}
