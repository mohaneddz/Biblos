import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw } from "lucide-react";
import type { PhenomenonFeatureTemplate } from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

type PhenomenonFeatureCompositionProps = {
  feature: PhenomenonFeatureTemplate;
  onCycle: () => void;
};

/**
 * Layered Biological Phenomenon Feature (reproduces "The art of camouflage"):
 * - Left: Large macro texture swept by an organic S-curve mask into the natural habitat
 * - Foreground transparent specimen crossing the curved boundary dynamically
 * - Right: Open editorial typography + slim pill CTA + archival scientific engraving
 */
export function PhenomenonFeatureComposition({
  feature,
  onCycle,
}: PhenomenonFeatureCompositionProps) {
  return (
    <section className="relative mx-auto max-w-[1680px] py-10">
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          {/* Organic curved mask for the macro texture on the upper-left */}
          <clipPath id="biblos-phenom-macro-clip" clipPathUnits="objectBoundingBox">
            <path d="M 0,0 L 0.72,0 C 0.62,0.28 0.45,0.48 0.25,0.68 C 0.14,0.80 0.06,0.92 0,1 Z" />
          </clipPath>
          {/* Sweeping organic mask for the habitat inset */}
          <clipPath id="biblos-phenom-habitat-clip" clipPathUnits="objectBoundingBox">
            <path d="M 0.64,0 L 0.94,0 C 0.80,0.28 0.86,0.68 0.98,1 L 0.20,1 C 0.28,0.68 0.48,0.34 0.64,0 Z" />
          </clipPath>
        </defs>
      </svg>

      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] items-center gap-8">
        {/* LEFT: LAYERED ORGANIC MACRO TEXTURE + HABITAT MASK + CROSSING SPECIMEN */}
        <div className="relative min-h-[23rem] sm:min-h-[27rem] lg:min-h-[30rem] w-full overflow-visible">
          {/* Layer 1: Sweeping Macro Texture (left side) */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: "url(#biblos-phenom-macro-clip)" }}
          >
            <img
              key={feature.macroTextureAssetId}
              src={assetUrl(feature.macroTextureAssetId)}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="h-full w-full object-cover scale-105 animate-fade-in"
            />
          </div>

          {/* Layer 2: Organic Curved Habitat Inset */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: "url(#biblos-phenom-habitat-clip)" }}
          >
            <img
              key={feature.habitatBackdropAssetId}
              src={assetUrl(feature.habitatBackdropAssetId)}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="h-full w-full object-cover brightness-[0.82] animate-fade-in"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101814]/60 via-transparent to-transparent" />
          </div>

          {/* Layer 3: Foreground Transparent Specimen Crossing the Organic Curve */}
          <img
            key={feature.foregroundSpecimenAssetId}
            src={assetUrl(feature.foregroundSpecimenAssetId)}
            alt={feature.foregroundAlt}
            loading="lazy"
            className="pointer-events-none select-none absolute left-[24%] sm:left-[28%] top-[16%] z-20 w-[62%] max-w-[26rem] object-contain drop-shadow-[0_24px_30px_rgba(16,24,20,0.42)] transition-transform duration-500 hover:scale-[1.03] animate-fade-in"
          />
        </div>

        {/* RIGHT: EDITORIAL EXPLANATION + ARCHIVAL ENGRAVING IN NEGATIVE SPACE */}
        <div className="relative px-6 sm:px-10 lg:pr-16 flex flex-col items-start">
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
              title="View another biological phenomenon"
            >
              <RefreshCw className="h-3 w-3" /> Next feature
            </button>
          </div>

          <h2 className="mt-3 font-display text-[clamp(2.2rem,3.8vw,3.45rem)] font-medium leading-[1.02] tracking-[-0.02em] text-[var(--ink-primary)]">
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

          {/* Archival Scientific Engraving + Understated Callout Notes */}
          <div className="mt-6 flex w-full items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-5">
            <img
              key={feature.engravingAssetId}
              src={assetUrl(feature.engravingAssetId)}
              alt={feature.engravingCaption}
              loading="lazy"
              className="asset-engraving-ornament !opacity-80 h-28 sm:h-32 w-auto max-w-[12rem] object-contain"
            />

            <ul className="space-y-1.5 text-right scientific-name text-xs text-[var(--ink-muted)]">
              {feature.annotations.map((note) => (
                <li key={note} className="flex items-center justify-end gap-2">
                  <span className="h-px w-6 bg-[var(--border-strong)]" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
