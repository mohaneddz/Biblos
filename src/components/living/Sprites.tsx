import type { CSSProperties } from "react";
import type { SceneSprite } from "../../data/biomeScenes";
import { assetUrl } from "../../services/assetPackLoader";

/** Cutout plants that sprout from the ground, or drop in from the canopy, when a scene appears. */
export function Sprites({ sceneKey, sprites }: { sceneKey: string; sprites: SceneSprite[] }) {
  return (
    <div key={sceneKey} aria-hidden="true" className="pointer-events-none absolute inset-0 select-none">
      {sprites.map((sprite, index) => {
        const hangs = sprite.from === "canopy";
        const style = {
          left: `${sprite.x}%`,
          width: `${sprite.width}rem`,
          [hangs ? "top" : "bottom"]: `-${sprite.sink ?? 0}rem`,
          "--lean": `${sprite.rotate ?? 0}deg`,
          "--turn": sprite.flip ? -1 : 1,
          "--order": index,
          filter: sprite.blur ? `blur(${sprite.blur}px)` : undefined,
        } as CSSProperties;
        return (
          <span key={`${sprite.asset}-${index}`} className={`sprite ${hangs ? "sprite-hang" : "sprite-grow"}`} style={style}>
            <img src={assetUrl(sprite.asset)} alt="" draggable={false} className="w-full" />
          </span>
        );
      })}
    </div>
  );
}
