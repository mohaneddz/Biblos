import { useId } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw } from "lucide-react";
import type { PhenomenonFeatureTemplate } from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

type PhenomenonFeatureCompositionProps = {
  feature: PhenomenonFeatureTemplate;
  index: number;
  total: number;
  onCycle: () => void;
};

/**
 * Layered Biological Phenomenon Feature:
 * - Supports both left-sweep and right-sweep art-directed layouts
 * - Unified outer organic mask + seamless feathered S-curve macro seam (zero harsh gaps)
 * - Pixel-aligned real photography popout OR specimen cutout crossing boundaries naturally
 * - Organism-matched scientific engraving with accurate SVG leader callout pointers
 */
export function PhenomenonFeatureComposition({
  feature,
  index,
  total,
  onCycle,
}: PhenomenonFeatureCompositionProps) {
  const uid = useId().replace(/:/g, "");
  const outerClipId = `biblos-phenom-outer-${uid}`;
  const seamClipId = `biblos-phenom-seam-${uid}`;
  const isRightSweep = feature.layout === "right-sweep";

  const visualBlock = (
    <div
      key={`${feature.id}-visual`}
      className="relative aspect-[16/10] min-h-[25rem] max-h-[37rem] w-full overflow-visible animate-fade-in"
    >
      {/* Unified outer organic shape — habitat fills 100% of contour so ZERO white gap can occur */}
      <div
        className="absolute inset-0 overflow-hidden bg-[#142019]"
        style={{ clipPath: `url(#${outerClipId})` }}
      >
        {/* Base layer: Cohesive natural-history photograph / habitat backdrop */}
        <img
          src={feature.habitatBackdropUrl ?? assetUrl(feature.habitatBackdropAssetId)}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 58% 54%, rgba(14,24,18,0.03) 0%, rgba(10,18,14,0.34) 100%)",
          }}
        />

        {/* Seamless curved macro texture overlay with soft atmospheric edge blend */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `url(#${seamClipId})` }}
        >
          <img
            src={feature.macroTextureUrl ?? assetUrl(feature.macroTextureAssetId)}
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="h-full w-full object-cover scale-[1.04]"
          />
          <div
            className="absolute inset-0"
            style={{
              background: isRightSweep
                ? "linear-gradient(235deg, transparent 42%, rgba(10,18,14,0.28) 100%)"
                : "linear-gradient(125deg, transparent 42%, rgba(10,18,14,0.28) 100%)",
            }}
          />
        </div>
      </div>

      {/* Foreground specimen crossing seamlessly across the curved seam & organic contour */}
      {feature.alignedPopoutUrl ? (
        <img
          src={feature.alignedPopoutUrl}
          alt={feature.foregroundAlt}
          loading="lazy"
          className="pointer-events-none select-none absolute inset-0 z-20 h-full w-full object-cover object-center drop-shadow-[0_14px_22px_rgba(10,18,14,0.32)]"
        />
      ) : (
        <img
          src={assetUrl(feature.foregroundSpecimenAssetId)}
          alt={feature.foregroundAlt}
          loading="lazy"
          className={[
            "pointer-events-none select-none absolute z-20 object-contain drop-shadow-[0_22px_28px_rgba(10,18,14,0.46)] transition-transform duration-500",
            feature.foregroundClass ?? "left-[24%] bottom-[4%] w-[58%] max-w-[29rem]",
          ].join(" ")}
        />
      )}
    </div>
  );

  const editorialBlock = (
    <div
      key={`${feature.id}-copy`}
      className={[
        "relative flex flex-col items-start px-6 sm:px-10 animate-fade-in",
        isRightSweep
          ? "lg:pl-[max(3.5rem,calc((100vw-1800px)/2+3.5rem))] lg:pr-6"
          : "lg:pl-2 lg:pr-[max(3.5rem,calc((100vw-1800px)/2+3.5rem))]",
      ].join(" ")}
    >
      <h2 className="font-display text-[clamp(2.35rem,3.8vw,3.55rem)] font-medium leading-[1.02] tracking-[-0.02em] text-[var(--ink-primary)]">
        {feature.titleLine1}
        <br />
        {feature.titleLine2}
      </h2>

      <p className="mt-3.5 max-w-md text-[0.94rem] leading-7 text-[var(--ink-secondary)]">
        {feature.description}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link to={feature.ctaRoute} className="ghost-button">
          {feature.ctaLabel} <ArrowRight className="h-4 w-4" />
        </Link>
        <button type="button" onClick={onCycle} className="inline-flex cursor-pointer items-center gap-2 text-[0.88rem] text-[var(--ink-secondary)] hover:text-[var(--accent-primary)]">
          <RefreshCw className="h-3.5 w-3.5" /> Another story ({index + 1} of {total})
        </button>
      </div>

      {/* Organism-Matched Natural-History Engraving with Exact Anatomical Leader Lines */}
      <div className="mt-6 w-full max-w-md">
        <div className="relative grid grid-cols-[11rem_minmax(0,1fr)] items-center gap-0">
          <div className="relative h-36 w-44 flex items-center justify-center">
            <img
              src={assetUrl(feature.engravingAssetId)}
              alt={feature.engravingCaption}
              loading="lazy"
              className="asset-engraving-ornament !opacity-85 max-h-36 max-w-44 w-auto object-contain"
            />
            {/* SVG pointer dots & leader stems anchored directly to organism features */}
            <svg
              aria-hidden="true"
              viewBox="0 0 180 144"
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            >
              {feature.annotations.map((ann, i) => {
                const startX = (ann.targetX / 100) * 168;
                const startY = (ann.targetY / 100) * 136;
                const endY = 26 + i * 44;
                return (
                  <g key={ann.label}>
                    <circle
                      cx={startX}
                      cy={startY}
                      r="2.4"
                      fill="var(--accent-primary)"
                      fillOpacity="0.85"
                    />
                    <path
                      d={`M ${startX},${startY} L ${Math.max(startX + 18, 152)},${endY} L 184,${endY}`}
                      fill="none"
                      stroke="var(--ink-secondary)"
                      strokeOpacity="0.42"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-col justify-between h-36 py-4 pl-3">
            {feature.annotations.map((ann) => (
              <div
                key={ann.label}
                className="text-[0.8rem] scientific-name leading-tight text-[var(--ink-secondary)]"
              >
                {ann.label}
              </div>
            ))}
          </div>
        </div>

        {feature.photoCredit && (
          <p className="mt-2 text-[0.76rem] text-[var(--ink-muted)]">
            {feature.photoCredit}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <section className="relative w-full overflow-visible pb-6 pt-2">
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          <clipPath id={outerClipId} clipPathUnits="objectBoundingBox">
            <path d={feature.outerClipPathD} />
          </clipPath>
          <clipPath id={seamClipId} clipPathUnits="objectBoundingBox">
            <path d={feature.seamClipPathD} />
          </clipPath>
        </defs>
      </svg>

      <div
        className={[
          "w-full grid grid-cols-1 items-center gap-6 lg:gap-10",
          isRightSweep ? "lg:grid-cols-[0.94fr_1.44fr]" : "lg:grid-cols-[1.44fr_0.94fr]",
        ].join(" ")}
      >
        {isRightSweep ? (
          <>
            {editorialBlock}
            {visualBlock}
          </>
        ) : (
          <>
            {visualBlock}
            {editorialBlock}
          </>
        )}
      </div>
    </section>
  );
}
