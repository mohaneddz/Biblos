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
 * Full-Bleed Organic Editorial Hero:
 * - Edge-to-edge w-full curved botanical canopy backdrop (no side margin stripes)
 * - Sweeping upper-left ivory arch so the soaring foreground specimen spans BOTH
 *   ivory paper and deep emerald canopy without ever clipping against the topbar
 * - Edge-anchored draping botanical branches entering naturally from upper corners
 * - High-contrast white serif editorial typography integrated into the dark canopy pocket
 */
export function OrganicHeroComposition({
  template,
  index,
  total,
  onPrev,
  onNext,
}: OrganicHeroCompositionProps) {
  return (
    <section className="relative w-full overflow-visible">
      <div className="relative w-full min-h-[27rem] sm:min-h-[31rem] lg:min-h-[34rem]">
        {/* Organic Curved Hero Clip Path */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute h-0 w-0"
        >
          <defs>
            <clipPath id="biblos-organic-hero-clip" clipPathUnits="objectBoundingBox">
              <path d="M 0,0.48 C 0.07,0.22 0.21,0.04 0.39,0.01 C 0.56,0 0.78,0 1,0 L 1,0.89 C 0.88,0.84 0.75,0.97 0.59,0.94 C 0.44,0.91 0.30,0.82 0.16,0.87 C 0.07,0.90 0.02,0.94 0,0.97 Z" />
            </clipPath>
          </defs>
        </svg>

        {/* Full-Bleed Clipped Canopy Layer */}
        <div
          className="absolute inset-0 bg-[#101A14] overflow-hidden"
          style={{ clipPath: "url(#biblos-organic-hero-clip)" }}
        >
          <img
            key={template.backdropAssetId}
            src={assetUrl(template.backdropAssetId)}
            alt=""
            aria-hidden="true"
            className={[
              "h-full w-full object-cover object-center animate-fade-in",
              template.backdropClass ?? "scale-[1.03]",
            ].join(" ")}
          />
          {/* Deep botanical vignette behind right-side typography */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse at 66% 48%, rgba(10, 20, 14, 0.78) 0%, rgba(14, 24, 18, 0.54) 50%, rgba(10, 18, 13, 0.26) 100%)",
            }}
          />
        </div>

        {/* UPPER-LEFT DRAPING BOTANICAL BRANCHES (stem anchored outside viewport edge) */}
        <div className="pointer-events-none select-none absolute inset-0 overflow-hidden z-20">
          <img
            src={assetUrl(template.leftBotanicalAssetId)}
            alt=""
            aria-hidden="true"
            className="hidden sm:block absolute -left-12 -top-10 w-44 md:w-52 lg:w-60 rotate-[142deg] opacity-95 drop-shadow-[0_12px_18px_rgba(12,20,15,0.28)]"
          />
          {template.leftAccentAssetId && (
            <img
              src={assetUrl(template.leftAccentAssetId)}
              alt=""
              aria-hidden="true"
              className="hidden md:block absolute -left-4 top-10 w-24 lg:w-28 rotate-[152deg] opacity-95 drop-shadow-[0_10px_16px_rgba(16,24,20,0.3)]"
            />
          )}

          {/* UPPER-RIGHT DRAPING BLOSSOMS & FRONDS (anchored outside top-right edge) */}
          <img
            src={assetUrl(template.rightBotanicalAssetId)}
            alt=""
            aria-hidden="true"
            className="hidden md:block absolute -right-14 -top-12 w-72 lg:w-96 rotate-[162deg] opacity-95 drop-shadow-[0_14px_22px_rgba(10,18,14,0.35)]"
          />
          {template.rightAccentAssetId && (
            <img
              src={assetUrl(template.rightAccentAssetId)}
              alt=""
              aria-hidden="true"
              className="hidden md:block absolute -right-6 -top-6 w-48 lg:w-60 -rotate-[138deg] opacity-95 drop-shadow-[0_16px_26px_rgba(10,18,14,0.38)]"
            />
          )}
        </div>

        {/* LOWER-RIGHT EMERALD FROND BREAKING OUT PAST THE BOTTOM WAVE INTO IVORY */}
        <img
          src={assetUrl("overlay/fern_frond")}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none hidden lg:block absolute -right-14 -bottom-10 z-20 w-72 -scale-x-100 -rotate-[16deg] opacity-90 drop-shadow-[0_12px_20px_rgba(16,24,20,0.24)]"
        />

        {/* LARGE FOREGROUND SPECIMEN — SPANS TOP-LEFT IVORY ARCH + CANOPY + BOTTOM WAVE (NEVER CLIPPED AT TOP) */}
        <img
          key={template.foregroundAssetId}
          src={assetUrl(template.foregroundAssetId)}
          alt={template.foregroundAlt}
          className={[
            "pointer-events-none select-none hidden lg:block absolute z-30 object-contain drop-shadow-[0_24px_34px_rgba(12,20,16,0.44)] transition-transform duration-700 animate-fade-in",
            template.foregroundClass,
          ].join(" ")}
        />

        {/* CONTENT GRID: LEFT SPECIMEN POCKET + RIGHT INTEGRATED EDITORIAL TYPOGRAPHY */}
        <div className="relative z-30 mx-auto max-w-[1520px] grid min-h-[27rem] sm:min-h-[31rem] lg:min-h-[34rem] grid-cols-1 lg:grid-cols-[1.04fr_1fr] items-center gap-6 px-8 py-12 sm:px-14 lg:px-16">
          <div className="hidden lg:block" />

          <div className="flex flex-col items-start text-[#F2F0E6] max-w-lg lg:pl-4">
            <div className="flex items-center gap-3">
              <span className="text-[0.68rem] font-semibold uppercase tracking-[0.26em] text-[#E6E3D6]/85">
                {template.eyebrow}
              </span>
              <span className="h-px w-12 bg-[#E6E3D6]/40" />
            </div>

            <h1 className="mt-3 font-display text-[clamp(2.8rem,4.9vw,4.55rem)] font-medium leading-[1.01] tracking-[-0.02em] text-[#FAF8F2] drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
              {template.titleLine1}
              <br />
              {template.titleLine2}
            </h1>

            <p className="mt-4 max-w-md scientific-name text-[1.05rem] leading-relaxed text-[#E6E3D6]/92">
              {template.subtitle}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link
                to={template.ctaRoute}
                className="inline-flex items-center gap-2 rounded-full bg-[#CB5A42] px-6 py-2.5 text-sm font-semibold text-[#FAF8F2] shadow-lg transition hover:bg-[#B44B34] hover:-translate-y-0.5"
              >
                {template.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>

              {/* Quiet dynamic template switcher */}
              <div className="inline-flex items-center gap-1 rounded-full border border-white/18 bg-black/25 p-1 backdrop-blur-sm">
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
    </section>
  );
}
