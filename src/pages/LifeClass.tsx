import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { FloraBand } from "../components/living/FloraBand";
import { LineageFrame } from "../components/living/LineageFrame";
import { SpecimenBrowser } from "../components/species/SpecimenBrowser";
import { getNodeCoverData, hasNodeCover } from "../data/classCovers";
import { findNodePath, findTreeNode, treeOfLife, type TreeNode } from "../data/treeOfLife";
import { assetUrl } from "../services/assetPackLoader";
import type { LocalSearchFilters } from "../types/speciesStore";
import { lineageByShape, lineageShapeForTaxon, type LineageShape } from "../utils/lineage";

/** The most specific rank in the node's scope decides its silhouette. */
function shapeOfNode(node: TreeNode, parentShape?: LineageShape): LineageShape {
  const names = [node.id, node.label, node.scope?.className, node.scope?.phylum, node.scope?.kingdom];
  for (const name of names) {
    const shape = name ? lineageShapeForTaxon(name) : null;
    if (shape) return shape;
  }
  return parentShape ?? "microbe";
}

/** Photograph of the group, or its engraving when no photograph has been chosen. */
function GroupImage({ node, shape, size }: { node: TreeNode; shape: LineageShape; size: "heroUrl" | "thumbnailUrl" }) {
  if (hasNodeCover(node.id)) {
    return <img src={getNodeCoverData(node.id)[size]} alt="" className="h-full w-full object-cover" />;
  }
  const lineage = lineageByShape(shape);
  return (
    <div className="flex h-full w-full items-center justify-center" style={{ backgroundColor: lineage.tint }}>
      <img src={assetUrl(lineage.engraving)} alt="" className="h-[62%] object-contain" />
    </div>
  );
}

function LineageLink({ node, parentShape }: { node: TreeNode; parentShape: LineageShape }) {
  const shape = shapeOfNode(node, parentShape);
  return (
    <Link to={`/life-class/${node.id}`} className="group block focus-visible:outline-offset-8">
      <LineageFrame shape={shape} className="aspect-[5/4] w-full">
        <GroupImage node={node} shape={shape} size="thumbnailUrl" />
      </LineageFrame>
      <h3 className="mt-3.5 font-display text-[1.25rem] font-medium leading-tight">
        <span className="specimen-name group-hover:text-[var(--accent-primary)]">{node.label}</span>
      </h3>
      <p className="mt-1 line-clamp-2 text-[0.84rem] leading-relaxed text-[var(--ink-muted)]">{node.description}</p>
    </Link>
  );
}

export default function LifeClass() {
  const { id = "" } = useParams();
  const node = findTreeNode(treeOfLife, id);
  const [total, setTotal] = useState<{ id: string; count: number } | null>(null);
  const scope = useMemo<LocalSearchFilters>(() => ({ realm: "All", ...node?.scope }), [node]);

  if (!node) {
    return (
      <div className="flex flex-col items-center px-6 py-24 text-center">
        <img src={assetUrl("botanical/amber_skeleton_leaf")} alt="" className="h-48" />
        <h1 className="page-title mt-8">This branch is not on the tree</h1>
        <Link to="/tree" className="primary-button mt-6">
          Back to the Tree of Life
        </Link>
      </div>
    );
  }

  const path = findNodePath(treeOfLife, node.id) ?? [node];
  const parentShape = path.length > 1 ? shapeOfNode(path[path.length - 2]) : undefined;
  const lineage = lineageByShape(shapeOfNode(node, parentShape));
  const cover = getNodeCoverData(node.id);
  const ground = `color-mix(in srgb, ${lineage.tint} 24%, #121A16)`;
  const haze = `color-mix(in srgb, ${lineage.tint} 72%, #2A332C)`;
  const children = node.children ?? [];
  const browsable = Boolean(node.scope && Object.keys(node.scope).length > 0) || node.id === "life";

  return (
    <article key={node.id}>
      <header className="relative overflow-clip">
        <div className="absolute inset-0">
          <FloraBand kind={lineage.flora} seed={node.id.length * 7 + 4} ground={ground} haze={haze} className="h-40" stature={0.6} soil={20} />
        </div>
        <nav aria-label="Classification" className="relative z-10 flex flex-wrap items-center gap-x-2 px-6 pt-5 text-[0.86rem] text-[var(--ink-muted)] sm:px-10 lg:px-14">
          <Link to="/tree" className="hover:text-[var(--accent-primary)]">
            Tree of Life
          </Link>
          {path.slice(0, -1).map((step) => (
            <span key={step.id} className="inline-flex items-center gap-2">
              <span aria-hidden="true">›</span>
              <Link to={`/life-class/${step.id}`} className="hover:text-[var(--accent-primary)]">
                {step.label}
              </Link>
            </span>
          ))}
        </nav>
        <div className="relative z-10 grid items-center gap-x-[clamp(2rem,5vw,6rem)] gap-y-8 px-6 pb-20 pt-6 sm:px-10 md:grid-cols-[1fr_1.05fr] lg:px-14">
          <div className="reveal-in">
            <h1 className="font-display text-[clamp(3rem,6.4vw,6.2rem)] font-medium leading-[0.92] tracking-[-0.035em]">{node.label}</h1>
            <p className="scientific-name mt-3 text-[1.2rem] text-[var(--ink-muted)]">{node.rank}</p>
            <p className="mt-6 max-w-[34rem] font-display text-[1.22rem] leading-[1.6] text-pretty">{node.description || cover.tagline}</p>
            {total?.id === node.id && (
              <p className="mt-6">
                <span className="font-display text-[2.4rem] font-medium leading-none tabular-nums">{total.count.toLocaleString()}</span>
                <span className="ml-3 text-[0.96rem] text-[var(--ink-secondary)]">species on record</span>
              </p>
            )}
            {node.wikiTitle && (
              <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(node.wikiTitle)}`} target="_blank" rel="noreferrer" className="text-link mt-6">
                Read on Wikipedia <ArrowUpRight className="h-4 w-4" />
              </a>
            )}
            {hasNodeCover(node.id) && cover.attribution && <p className="mt-5 max-w-[34rem] text-[0.76rem] text-[var(--ink-muted)]">Photo: {cover.attribution}</p>}
          </div>
          <div>
            <div className="relative">
              <img src={assetUrl(lineage.sprig)} alt="" aria-hidden="true" className="profile-sprig" />
              <LineageFrame shape={lineage.shape} className="h-[clamp(16rem,50vh,30rem)] w-full">
                <GroupImage node={node} shape={lineage.shape} size="heroUrl" />
              </LineageFrame>
            </div>
          </div>
        </div>
      </header>

      {children.length > 0 && (
        <section className="px-6 pb-16 pt-10 text-[#F2F0E6] sm:px-10 lg:px-14 ground-section" style={{ backgroundColor: ground }}>
          <h2 className="section-heading mb-8">Branches of {node.label}</h2>
          <div className="specimen-grid">
            {children.map((child) => (
              <LineageLink key={child.id} node={child} parentShape={lineage.shape} />
            ))}
          </div>
        </section>
      )}

      {browsable && (
        <SpecimenBrowser scope={scope} ground={ground} noun={node.id === "life" ? "all life" : node.label} onTotal={(count) => setTotal({ id: node.id, count })} />
      )}
    </article>
  );
}
