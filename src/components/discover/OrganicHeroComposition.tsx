import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { OrganicHeroTemplate } from "../../data/discoverTemplates";
import { assetUrl } from "../../services/assetPackLoader";

type OrganicHeroCompositionProps = {
  template: OrganicHeroTemplate;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
};

/**
 * Reusable Organic Editorial Hero:
 * - Sweeping SVG-curved photographic backdrop (top-left gentle scoop + rolling bottom wave)
 * - Oversized transparent foreground specimen extending BEYOND the curved boundaries
 * - Botanical foliage framing the left & right edges
 * - High-contrast serif editorial typography integrated into the dark canopy pocket
 */
export function OrganicHeroComposition({
  template,
  index,
  total,
  onPrev,
  onNext,
}: OrganicHeroCompositionProps) {
  return (
    <section className="relative w-full overflow-visible pt-1 pb-6">
      <div className="relative mx-auto max-w-[1680px]">
        {/* Organic Curved Backdrop Canvas */}
        <div className="relative min-h-[26rem] sm:min-h-[30rem] lg:min-h-[34rem] w-full overflow-hidden">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute h-0 w-0"
          >
            <defs>
              <clipPath id="biblos-organic-hero-clip" clipPathUnits="objectBoundingBox">
                <path d="M 0,0.42 C 0.08,0.16 0.23,0.03 0.42,0.02 C 0.62,0.01 0.80,0.04 1,0.01 L 1,0.92 C 0.88,0.85 0.74,0.99 0.58,0.96 C 0.43,0.93 0.30,0.84 0.16,0.88 C 0.07,0.90 0.02,0.95 0,0.98 Z" />
              </clipPath>
            </defs>
          </svg>

          {/* Clipped Photographic / Illustrated Canopy Layer */}
          <div
            className="absolute inset-0 bg-[#101814]"
            style={{ clipPath: "url(#biblos-organic-hero-clip)" }}
          >
            <img
              key={template.backdropAssetId}
              src={assetUrl(template.backdropAssetId)}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover object-center scale-[1.03] animate-fade-in"
            />
            {/* Deep botanical forest vignette for crisp readable serif headline on right */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse at 68% 48%, rgba(12, 22, 16, 0.78) 0%, rgba(16, 26, 20, 0.52) 52%, rgba(12, 20, 15, 0.32) 100%)",
              }}
            />
          </div>

          {/* Left-edge framing botanical leaves */}
          <img
            src={assetUrl(template.leftBotanicalAssetId)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none hidden sm:block absolute -left-8 -top-6 z-20 w-44 md:w-56 lg:w-64 opacity-95 drop-shadow-[0_12px_20px_rgba(16,24,20,0.28)]"
          />

          {/* Right-edge framing botanical foliage */}
          <img
            src={assetUrl(template.rightBotanicalAssetId)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none hidden md:block absolute -right-8 -top-4 z-20 w-52 lg:w-72 opacity-95 drop-shadow-[0_14px_24px_rgba(16,24,20,0.34)]"
          />

          {/* Content Grid: Left Specimen Space + Right Integrated Editorial Typography */}
          <div className="relative z-20 grid min-h-[26rem] sm:min-h-[30rem] lg:min-h-[34rem] grid-cols-1 lg:grid-cols-[1.05fr_1fr] items-center gap-6 px-8 py-12 sm:px-14 lg:px-20">
            {/* Left spacer for the overflowing foreground specimen */}
            <div className="hidden lg:block" />

            {/* Right Editorial Headline Integrated into the Scene */}
            <div className="flex flex-col items-start text-[#F2F0E6] max-w-lg lg:pl-4">
              <div className="flex items-center gap-3">
                <span className="text-[0.68rem] font-semibold uppercase tracking-[0.26em] text-[#E6E3D6]/85">
                  {template.eyebrow}
                </span>
                <span className="h-px w-12 bg-[#E6E3D6]/40" />
              </div>

              <h1 className="mt-3 font-display text-[clamp(2.6rem,4.8vw,4.35rem)] font-medium leading-[1.02] tracking-[-0.02em] text-[#FAF8F2] drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
                {template.titleLine1}
                <br />
                {template.titleLine2}
              </h1>

              <p className="mt-4 max-w-md scientific-name text-[1.02rem] leading-relaxed text-[#E6E3D6]/90">
                {template.subtitle}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to={template.ctaRoute}
                  className="inline-flex items-center gap-2 rounded-full bg-[#CB5A42] px-6 py-2.5 text-sm font-semibold text-[#FAF8F2] shadow-lg transition hover:bg-[#B44B34] hover:-translate-y-0.5"
                >
                  {template.ctaLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>

                {/* Subtle editorial composition rotation switcher */}
                <div className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/25 p-1 backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={onPrev}
                    aria-label="Previous hero composition"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[#F2F0E6] hover:bg-white/15 transition cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1.5 text-[0.68rem] font-semibold text-[#E6E3D6]/85 tabular-nums">
                    {index + 1}/{total}
                  </span>
                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="Next hero composition"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[#F2F0E6] hover:bg-white/15 transition cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* LARGE FOREGROUND SPECIMEN BREAKING BEYOND THE CURVED HERO BOUNDARIES */}
        <img
          key={template.foregroundAssetId}
          src={assetUrl(template.foregroundAssetId)}
          alt={template.foregroundAlt}
          className={[
            "pointer-events-none select-none absolute left-4 sm:left-10 lg:left-[6%] -top-4 sm:-top-6 lg:-top-8 z-30 h-auto object-contain drop-shadow-[0_24px_34px_rgba(16,24,20,0.42)] transition-transform duration-700 animate-fade-in",
            "hidden lg:block",
            template.foregroundClass,
          ].join(" ")}
        />

        {/* Quiet illustration provenance note */}
        <p className="mt-1 px-8 sm:px-14 text-right text-[0.66rem] text-[var(--ink-muted)]/75">
          {template.credit}
        </p>
      </div>
    </section>
  );
}
