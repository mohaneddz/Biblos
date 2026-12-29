import type { CSSProperties, ReactNode } from "react";
import type { LineageShape } from "../../utils/lineage";
import { lineageByShape } from "../../utils/lineage";

type LineageFrameProps = {
  shape: LineageShape;
  children: ReactNode;
  className?: string;
  /** Hide the coloured print behind the photograph, for small thumbnails. */
  plain?: boolean;
  /** Hold the frame open so the whole photograph shows. */
  open?: boolean;
};

/**
 * Cuts its content to the silhouette of a group of organisms.
 * Inside a `group`, hovering or focusing opens the silhouette to the full photograph.
 */
export function LineageFrame({ shape, children, className = "", plain = false, open = false }: LineageFrameProps) {
  const style = {
    "--frame-shape": `var(--shape-${shape})`,
    "--frame-tint": lineageByShape(shape).tint,
  } as CSSProperties;

  return (
    <div className={`lineage-frame relative ${open ? "is-open" : ""} ${className}`} style={style}>
      {!plain && <span aria-hidden="true" className="lineage-print absolute inset-0" />}
      <div className="lineage-cut relative h-full w-full overflow-hidden">{children}</div>
    </div>
  );
}
