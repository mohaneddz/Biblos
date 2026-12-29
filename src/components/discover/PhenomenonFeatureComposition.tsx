import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw } from "lucide-react";
import type { PhenomenonFeatureTemplate } from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

type PhenomenonFeatureCompositionProps = {
  feature: PhenomenonFeatureTemplate;
  onCycle: () => void;
};

/**
 * Layered Biological Phenomenon Feature (faithful to "The art of camouflage"):
 * - Left full-bleed continuous organic shape (ZERO white gap!) where the macro
 *   scale texture sits cleanly over the habitat along ONE shared sweeping S-curve,
 *   with a soft convex organic right contour flowing onto the warm ivory paper
 * - Transparent foreground specimen perched cleanly across the curved seam
 * - Right: Editorial serif title, explanation, slim pill CTA, and natural-history
 *   engraving with SVG callout leader lines right next to it
 */
export function PhenomenonFeatureComposition({
  feature,
  onCycle,
}: PhenomenonFeatureCompositionProps) {
  return (
    <section className="relative w-full overflow-visible py-8">
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          {/* Single continuous outer organic boundary (flush left, smooth convex sweep on right) */}
          <clipPath id="biblos-phenom-outer" clipPathUnits="objectBoundingBox">
            <path d="M 0,0 L 0.85,0 C 0.72,0.16 0.68,0.36 0.75,0.58 C 0.82,0.79 0.90,0.92 0.98,1 L 0,1 Z" />
          </clipPath>
          {/* Seamless inner diagonal S-curve separating macro texture (top-left) from habitat (lower-right) */}
          <clipPath id="biblos-phenom-seam" clipPathUnits="objectBoundingBox">
            <path d="M 0,0 L 0.60,0 C 0.45,0.22 0.30,0.46 0.19,0.73 C 0.13,0.87 0.09,0.95 0.07,1 L 0,1 Z" />
          </clipPath>
        </defs>
      </svg>

      <div className="w-full grid grid-cols-1 lg:grid-cols-[1.44fr_0.92fr] items-center gap-6 lg:gap-10">
        {/* LEFT: FULL-BLEED SEAMLESS LAYERED MACRO TEXTURE + HABITAT + CROSSING SPECIMEN */}
        <div className="relative min-h-[26rem] sm:min-h-[30rem] lg:min-h-[33rem] w-full overflow-visible">
          {/* Unified outer organic shape — habitat fills entire shape so ZERO white gap is possible */}
          <div
            className="absolute inset-0 overflow-hidden bg-[#142019]"
            style={{ clipPath: "url(#biblos-phenom-outer)" }}
          >
            {/* Base layer: Lush habitat / cohesive natural-history specimen photograph */}
            <img
              key={feature.habitatBackdropUrl ?? feature.habitatBackdropAssetId}
              src={feature.habitatBackdropUrl ?? assetUrl(feature.habitatBackdropAssetId)}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="h-full w-full object-cover object-center animate-fade-in"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 60% 55%, rgba(16,28,20,0.04) 0%, rgba(10,18,14,0.34) 100%)",
              }}
            />

            {/* Upper-left seamless curved macro texture overlay */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: "url(#biblos-phenom-seam)" }}
            >
              <img
                key={feature.macroTextureUrl ?? feature.macroTextureAssetId}
                src={feature.macroTextureUrl ?? assetUrl(feature.macroTextureAssetId)}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="h-full w-full object-cover scale-[1.04] animate-fade-in"
              />
              <div className="absolute inset-0 bg-gradient-to-br from-transparent via-transparent to-black/22" />
            </div>
          </div>

          {/* Foreground transparent specimen crossing right across the S-curve seam & right contour */}
          {feature.alignedPopoutUrl ? (
            <img
              key={feature.alignedPopoutUrl}
              src={feature.alignedPopoutUrl}
              alt={feature.foregroundAlt}
              loading="lazy"
              className="pointer-events-none select-none absolute inset-0 z-20 h-full w-full object-cover object-center drop-shadow-[0_14px_22px_rgba(10,18,14,0.36)] animate-fade-in"
            />
          ) : (
            <img
              key={feature.foregroundSpecimenAssetId}
              src={assetUrl(feature.foregroundSpecimenAssetId)}
              alt={feature.foregroundAlt}
              loading="lazy"
              className="pointer-events-none select-none absolute left-[24%] sm:left-[26%] bottom-[3%] z-20 w-[60%] max-w-[30rem] object-contain drop-shadow-[0_22px_28px_rgba(10,18,14,0.52)] transition-transform duration-500 animate-fade-in"
            />
          )}
        </div>

        {/* RIGHT: EDITORIAL FEATURE COPY + ANNOTATED ENGRAVING */}
        <div className="relative px-6 sm:px-10 lg:pl-2 lg:pr-16 flex flex-col items-start">
          <div className="flex items-center justify-between w-full gap-4">
            <div className="flex items-center gap-3">
              <span className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-[var(--ink-primary)]">
                {feature.eyebrow}
              </span>
              <span className="h-px w-10 bg-[var(--border-strong)]" />
            </div>

            <button
              type="button"
              onClick={onCycle}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent-primary)] transition cursor-pointer"
              title="Cycle biological phenomenon"
            >
              <RefreshCw className="h-3 w-3" /> Next feature
            </button>
          </div>

          <h2 className="mt-3 font-display text-[clamp(2.3rem,3.9vw,3.55rem)] font-medium leading-[1.02] tracking-[-0.02em] text-[var(--ink-primary)]">
            {feature.titleLine1}
            <br />
            {feature.titleLine2}
          </h2>

          <p className="mt-4 max-w-md text-[0.94rem] leading-7 text-[var(--ink-secondary)]">
            {feature.description}
          </p>

          <Link
            to={feature.ctaRoute}
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--ink-primary)] px-5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-canvas)] transition"
          >
            {feature.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          {/* Scientific Engraving with Tight Leader Callouts */}
          <div className="mt-7 flex items-center gap-3 w-full max-w-md">
            <img
              key={feature.engravingAssetId}
              src={assetUrl(feature.engravingAssetId)}
              alt={feature.engravingCaption}
              loading="lazy"
              className="asset-engraving-ornament !opacity-85 h-32 sm:h-36 w-auto max-w-[11rem] shrink-0 object-contain"
            />
            <div className="flex flex-col gap-3 flex-1">
              {feature.annotations.map((note) => (
                <div key={note} className="flex items-center gap-2 text-xs scientific-name text-[var(--ink-secondary)]">
                  <span className="h-px w-8 bg-[var(--ink-secondary)]/45 shrink-0" />
                  <span className="leading-tight">{note}</span>
                </div>
              ))}
            </div>
          </div>
          {feature.photoCredit && (
            <p className="mt-4 text-[0.66rem] text-[var(--ink-muted)]/75">
              {feature.photoCredit}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
