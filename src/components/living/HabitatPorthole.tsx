import { Link } from "react-router-dom";
import { sceneFor } from "../../data/biomeScenes";
import type { Ecosystem } from "../../data/ecosystems";
import { getHabitatAssetUrl } from "../../services/assetPackLoader";

/** A neighbouring habitat seen through its own window shape. */
export function HabitatPorthole({ ecosystem, className = "" }: { ecosystem: Ecosystem; className?: string }) {
  const scene = sceneFor(ecosystem.id);
  return (
    <Link to={`/ecosystems/${ecosystem.id}`} className={`habitat-porthole group block focus-visible:outline-offset-4 ${className}`}>
      <div className="porthole-window relative aspect-[5/4] overflow-hidden" style={{ clipPath: `var(--window-${scene.window})` }}>
        <img
          src={getHabitatAssetUrl(ecosystem.id)}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
          style={{ filter: scene.photo?.filter, objectPosition: scene.photo?.position }}
        />
      </div>
      <h3 className="mt-3 pl-1 font-display text-[1.2rem] font-medium leading-tight">
        <span className="specimen-name group-hover:text-[var(--accent-primary)]">{ecosystem.title}</span>
      </h3>
      <p className="mt-1 pl-1 text-[0.82rem] leading-snug text-[var(--ink-muted)]">{ecosystem.region}</p>
    </Link>
  );
}
