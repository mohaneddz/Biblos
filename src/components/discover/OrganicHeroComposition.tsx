import { useEffect, useId, useRef, useState } from "react";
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
 * Full-Bleed Multi-Depth Organic Editorial Hero:
 * - Art-directed per-template SVG curved canopy mask (edge-to-edge w-full)
 * - 4 distinct depth planes: backdrop, mid-ground vegetation, soaring specimen, foreground ornaments
 * - Subtle pointer + scroll depth parallax (automatically disabled under prefers-reduced-motion)
 * - Consistent max-w-[1440px] editorial typography grid aligned with sections below
 */
export function OrganicHeroComposition({
  template,
  index,
  total,
  onPrev,
  onNext,
}: OrganicHeroCompositionProps) {
  const clipId = `biblos-hero-clip-${useId().replace(/:/g, "")}`;
  const sectionRef = useRef<HTMLElement | null>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = Boolean(mq?.matches);
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      if (e.matches) setParallax({ x: 0, y: 0 });
    };
    mq?.addEventListener?.("change", onChange);
    return () => mq?.removeEventListener?.("change", onChange);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reducedMotionRef.current || !sectionRef.current) return;
    const rect = sectionRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setParallax({ x: nx, y: ny });
  };

  const handlePointerLeave = () => {
    setParallax({ x: 0, y: 0 });
  };

  const midOrnaments = template.ornaments.filter((o) => o.layer === "mid");
  const foreOrnaments = template.ornaments.filter((o) => o.layer === "fore");
  const isLeftCopy = template.typographySide === "left";

  return (
    <section
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full overflow-visible"
    >
      <div className="relative w-full min-h-[26rem] sm:min-h-[30rem] lg:min-h-[33rem]">
        {/* Per-template Organic Curved Hero Clip Path */}
        <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
          <defs>
            <clipPath id={clipId} clipPathUnits="objectBoundingBox">
              <path d={template.clipPathD} />
            </clipPath>
          </defs>
        </svg>

        {/* DEPTH LAYER 1: Full-Bleed Clipped Canopy / Habitat Backdrop */}
        <div
          className="absolute inset-0 bg-[#101A14] overflow-hidden"
          style={{ clipPath: `url(#${clipId})` }}
        >
          <img
            key={template.backdropAssetId}
            src={assetUrl(template.backdropAssetId)}
            alt=""
            aria-hidden="true"
            style={{
              transform: `translate3d(${(-parallax.x * 5).toFixed(1)}px, ${(-parallax.y * 4).toFixed(1)}px, 0)`,
            }}
            className={[
              "h-full w-full object-cover transition-transform duration-500 ease-out animate-fade-in",
              template.backdropClass,
            ].join(" ")}
          />

          {/* Ambient botanical depth & lighting vignette */}
          <div
            className="absolute inset-0"
            style={{ background: template.vignetteCss }}
          />

          {/* DEPTH LAYER 2: Mid-ground atmospheric vegetation behind the specimen */}
          {midOrnaments.map((orn) => (
            <img
              key={orn.id}
              src={assetUrl(orn.assetId)}
              alt=""
              aria-hidden="true"
              style={{
                transform: `translate3d(${(parallax.x * orn.parallaxDepth * 0.5).toFixed(1)}px, ${(parallax.y * orn.parallaxDepth * 0.4).toFixed(1)}px, 0)`,
              }}
              className={[
                "pointer-events-none select-none absolute z-10 transition-transform duration-500 ease-out",
                orn.className,
              ].join(" ")}
            />
          ))}
        </div>

        {/* DEPTH LAYER 3: Large Foreground Specimen Spanning Ivory Arch & Canopy */}
        <div
          key={template.foregroundAssetId}
          style={{
            transform: `translate3d(${(parallax.x * template.specimenParallax * 0.6).toFixed(1)}px, ${(parallax.y * template.specimenParallax * 0.45).toFixed(1)}px, 0)`,
            filter: template.foregroundShadow,
          }}
          className={[
            "pointer-events-none select-none hidden lg:block absolute z-30 transition-transform duration-500 ease-out animate-fade-in",
            template.foregroundClass,
          ].join(" ")}
        >
          <img
            src={assetUrl(template.foregroundAssetId)}
            alt={template.foregroundAlt}
            className="h-full w-auto object-contain"
          />
        </div>

        {/* DEPTH LAYER 4: Foreground Edge-Anchored Draping Botanicals & Section Bridge */}
        <div className="pointer-events-none select-none absolute inset-0 overflow-hidden z-20">
          {foreOrnaments
            .filter((o) => !o.id.includes("bridge"))
            .map((orn) => (
              <img
                key={orn.id}
                src={assetUrl(orn.assetId)}
                alt=""
                aria-hidden="true"
                style={{
                  transform: `translate3d(${(parallax.x * orn.parallaxDepth * 0.45).toFixed(1)}px, ${(parallax.y * orn.parallaxDepth * 0.35).toFixed(1)}px, 0)`,
                }}
                className={[
                  "absolute drop-shadow-[0_14px_22px_rgba(10,18,14,0.34)] transition-transform duration-500 ease-out",
                  orn.className,
                ].join(" ")}
              />
            ))}
        </div>

        {/* Section-Bridging Lower-Right Frond Overlapping Smoothly into The Living Cabinet */}
        {foreOrnaments
          .filter((o) => o.id.includes("bridge"))
          .map((orn) => (
            <img
              key={orn.id}
              src={assetUrl(orn.assetId)}
              alt=""
              aria-hidden="true"
              style={{
                transform: `translate3d(${(parallax.x * orn.parallaxDepth * 0.4).toFixed(1)}px, ${(parallax.y * orn.parallaxDepth * 0.3).toFixed(1)}px, 0)`,
              }}
              className={[
                "pointer-events-none select-none absolute z-20 drop-shadow-[0_12px_20px_rgba(16,24,20,0.22)] transition-transform duration-500 ease-out",
                orn.className,
              ].join(" ")}
            />
          ))}

        {/* CONTENT GRID: Unified max-w-[1440px] Editorial Alignment */}
        <div className="relative z-30 mx-auto max-w-[1440px] grid min-h-[26rem] sm:min-h-[30rem] lg:min-h-[33rem] grid-cols-1 lg:grid-cols-[1.06fr_1fr] items-center gap-6 px-6 py-10 sm:px-10 lg:px-14">
          {!isLeftCopy && <div className="hidden lg:block" />}

          <div className="flex flex-col items-start text-[#F2F0E6] max-w-lg lg:pl-4">
            <div className="flex items-center gap-3">
              <span className="text-[0.68rem] font-semibold uppercase tracking-[0.26em] text-[#E6E3D6]/85">
                {template.eyebrow}
              </span>
              <span className="h-px w-12 bg-[#E6E3D6]/40" />
            </div>

            <h1 className="mt-3 font-display text-[clamp(2.85rem,4.9vw,4.5rem)] font-medium leading-[1.01] tracking-[-0.02em] text-[#FAF8F2] drop-shadow-[0_4px_24px_rgba(0,0,0,0.42)]">
              {template.titleLine1}
              <br />
              {template.titleLine2}
            </h1>

            <p className="mt-3.5 max-w-md scientific-name text-[1.06rem] leading-relaxed text-[#E6E3D6]/92">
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

              {/* Restrained Dynamic Composition Switcher */}
              <div className="inline-flex items-center gap-1 rounded-full border border-white/18 bg-black/28 p-1 backdrop-blur-sm">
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

          {isLeftCopy && <div className="hidden lg:block" />}
        </div>
      </div>
    </section>
  );
}
