import type { ReactNode } from "react";
import { sceneFor } from "../../data/biomeScenes";
import { assetUrl, getHabitatAssetUrl } from "../../services/assetPackLoader";
import { AmbientParticles } from "./AmbientParticles";
import { FloraBand } from "./FloraBand";
import { Sprites } from "./Sprites";

type HabitatStageProps = {
  ecosystemId: string;
  title: string;
  children: ReactNode;
  className?: string;
  /** Colour the front row of plants grows out of. Defaults to the habitat's own soil. */
  ground?: string;
};

/**
 * A habitat you look into: a window cut to the shape of the landscape, weather
 * inside it, and plants growing across the front of the page.
 */
export function HabitatStage({ ecosystemId, title, children, className = "", ground }: HabitatStageProps) {
  const scene = sceneFor(ecosystemId);

  return (
    <section className={`relative isolate overflow-clip ${className}`}>
      {/* The window runs past the bottom edge so its uneven foot is always buried in the soil. */}
      <div
        className="habitat-window absolute top-0 -bottom-[9%] right-0 z-0 w-full overflow-hidden md:w-[66%]"
        style={{ clipPath: `var(--window-${scene.window})` }}
      >
        <img
          key={ecosystemId}
          src={getHabitatAssetUrl(ecosystemId)}
          alt={`Illustration of a ${title.toLowerCase()} habitat`}
          className="habitat-photo absolute inset-0 h-full w-full object-cover"
          style={{
            objectPosition: scene.photo?.position,
            filter: scene.photo?.filter,
            scale: `${(scene.photo?.zoom ?? 1) * (scene.photo?.mirror ? -1 : 1)} ${scene.photo?.zoom ?? 1}`,
          }}
        />
        <div className="absolute inset-0" style={{ background: `linear-gradient(to top, ${scene.ground} 8%, transparent 46%)` }} />
        <AmbientParticles kind={scene.particles} className="absolute inset-0" />
      </div>

      <div className="absolute inset-0 z-10">
        <FloraBand kind={scene.flora} seed={scene.floraSeed} ground={ground ?? scene.ground} haze={scene.haze} className="h-36 lg:h-44" />
      </div>
      {scene.resident && (
        <img
          key={`${ecosystemId}-resident`}
          src={assetUrl(scene.resident.asset)}
          alt={scene.resident.name}
          className="habitat-resident pointer-events-none absolute right-[25%] z-20 hidden select-none lg:block"
          style={{ width: `${scene.resident.width}rem`, bottom: `${scene.resident.lift ?? 3.4}rem` }}
        />
      )}
      <div className="absolute inset-0 z-20 hidden md:block">
        <Sprites sceneKey={ecosystemId} sprites={scene.sprites} />
      </div>

      <div className="relative z-30 h-full">{children}</div>
    </section>
  );
}
