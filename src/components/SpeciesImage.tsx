import { useEffect, useRef, useState } from "react";
import { useSpeciesMedia } from "../hooks/useSpeciesMedia";
import type { Animal } from "../types/animal";
import { assetUrl } from "../services/assetPackLoader";
import {
  getImageFraming,
  getPreferredHeroImage,
  isDefaultFraming,
  type SpeciesImageFraming,
} from "../services/speciesMedia";
import { lineageOf } from "../utils/lineage";

type SpeciesImageProps = {
  animal: Animal;
  className?: string;
  fitClassName?: string;
  imageUrl?: string | null;
  allowLiveFetch?: boolean;
};

/** Lazily flips to true once the element scrolls near the viewport, then
 * stays true. Keeps off-screen cards from firing cover-image requests. */
function useNearViewport<T extends HTMLElement>(rootMargin = "400px") {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || inView) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return [ref, inView] as const;
}

export function SpeciesImage({
  animal,
  className = "",
  fitClassName = "h-full w-full object-cover",
  imageUrl,
  allowLiveFetch = false,
}: SpeciesImageProps) {
  const [containerRef, inView] = useNearViewport<HTMLDivElement>();
  const [errorIndex, setErrorIndex] = useState(0);
  const [exhausted, setExhausted] = useState(false);
  const [preferredUrl, setPreferredUrl] = useState<string | null>(
    () => getPreferredHeroImage(animal.id)?.url ?? null,
  );
  const [cacheTick, setCacheTick] = useState(0);

  useEffect(() => {
    setPreferredUrl(getPreferredHeroImage(animal.id)?.url ?? null);
    const sync = () => {
      setPreferredUrl(getPreferredHeroImage(animal.id)?.url ?? null);
      setCacheTick((t) => t + 1);
    };
    window.addEventListener("biblos-cache-updated", sync);
    return () => window.removeEventListener("biblos-cache-updated", sync);
  }, [animal.id]);

  const knownImage = imageUrl || preferredUrl || animal.heroImage || animal.images[0] || null;
  // Never fire live API waterfalls from grid cards; only fetch live when
  // explicitly enabled (e.g. detail view) and no checked DB image exists.
  const { primaryImage, loading } = useSpeciesMedia(
    animal,
    "primary",
    allowLiveFetch && inView && !knownImage,
  );

  useEffect(() => {
    setErrorIndex(0);
    setExhausted(false);
  }, [animal.id, imageUrl, preferredUrl, animal.heroImage]);

  const realImages = [
    ...(imageUrl ? [imageUrl] : []),
    ...(preferredUrl ? [preferredUrl] : []),
    ...(animal.heroImage ? [animal.heroImage] : []),
    ...animal.images,
    ...(primaryImage?.url ? [primaryImage.url] : []),
    ...(primaryImage?.thumbnailUrl ? [primaryImage.thumbnailUrl] : []),
  ].filter((url, index, self): url is string => Boolean(url) && self.indexOf(url) === index);

  const lineage = lineageOf(animal);
  const currentUrl = realImages[errorIndex] ?? null;
  const framing: SpeciesImageFraming | null =
    currentUrl && cacheTick >= 0 ? getImageFraming(animal.id, currentUrl) : null;
  const hasCustomFraming = Boolean(framing && !isDefaultFraming(framing));
  const flipTransform =
    framing && (framing.flipX || framing.flipY)
      ? `scale(${framing.flipX ? -1 : 1}, ${framing.flipY ? -1 : 1})`
      : undefined;
  const imgStyle =
    framing && hasCustomFraming
      ? {
          objectPosition: `${framing.x}% ${framing.y}%`,
          transformOrigin: `${framing.x}% ${framing.y}%`,
          transform: framing.zoom > 1 ? `scale(${framing.zoom})` : undefined,
        }
      : undefined;
  const resolvedFitClass =
    lineage.shape === "fossil" && !hasCustomFraming
      ? fitClassName.replace("object-cover", "bg-white object-contain")
      : fitClassName;

  const handleImageError = () => {
    if (errorIndex < realImages.length - 1) {
      setErrorIndex((prev) => prev + 1);
    } else {
      setExhausted(true);
    }
  };

  const isPlaceholder = realImages.length === 0 || exhausted || !currentUrl;

  const showLoadingIndicator = allowLiveFetch && inView && loading && isPlaceholder && !exhausted;

  const isAbsolute = className.includes("absolute") || className.includes("fixed");
  const containerClass = `${isAbsolute ? "" : "relative "}overflow-hidden ${className}`.trim();

  return (
    <div ref={containerRef} className={containerClass}>
      {isPlaceholder ? (
        <div
          role="img"
          aria-label={`No photograph of ${animal.commonName} yet`}
          className={`flex items-center justify-center ${fitClassName}`}
          style={{ backgroundColor: `color-mix(in srgb, ${lineage.tint} 34%, var(--bg-surface-muted))` }}
        >
          <img src={assetUrl(lineage.engraving)} alt="" className="engraving-ink h-[64%] w-[64%] object-contain" />
        </div>
      ) : flipTransform ? (
        <div className="h-full w-full" style={{ transform: flipTransform }}>
          <img
            src={currentUrl}
            alt={animal.commonName}
            loading="lazy"
            decoding="async"
            style={imgStyle}
            className={resolvedFitClass}
            onError={handleImageError}
          />
        </div>
      ) : (
        <img
          src={currentUrl}
          alt={animal.commonName}
          loading="lazy"
          decoding="async"
          style={imgStyle}
          className={resolvedFitClass}
          onError={handleImageError}
        />
      )}
      {showLoadingIndicator && (
        <div
          className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1.5 text-white/80 backdrop-blur-sm"
          title="Downloading cover image…"
        >
          <span className="spinner-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </div>
      )}
    </div>
  );
}
