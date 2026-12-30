import type { Animal } from "../types/animal";
import type { SpeciesImageAsset, SpeciesMediaBundle } from "../types/media";
import { canonicalBinomial, isExtinctAnimal, isRejectedMedia, mediaScore, namesAnimal, searchTaxonOf, showsLifeReconstruction } from "../utils/mediaRelevance";
import { fetchWithRetry, type FetchRetryOptions } from "./httpClient";

const MEDIA_CACHE_PREFIX = "biblos.media.";
const MEDIA_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
/** Results cached before the search last changed are looked up again. */
const SEARCH_CHANGED_AT = Date.parse("2026-12-29T22:20:00Z");
const GALLERY_LIMIT = 40;
/** GBIF takes 20 seconds or more over a common animal, so it is only asked when the other sources find fewer than this. */
const ENOUGH_WITHOUT_GBIF = 12;
const memoryCache = new Map<string, Promise<SpeciesMediaBundle>>();
export type SpeciesMediaMode = "primary" | "full";

// ─── Concurrency Limiter ──────────────────────────────────────────────────────
// Cards resolve their cover art independently, and without a cap, scrolling
// through a grid of dozens of cards fires dozens of parallel Wikipedia/iNat
// requests at once. Browsers only allow ~6 concurrent connections per host,
// so unthrottled bursts just queue behind each other and everything gets slow.
// Capping in-flight resolutions keeps requests flowing steadily instead.
const MAX_CONCURRENT_RESOLUTIONS = 6;
let activeResolutions = 0;
const resolutionQueue: Array<() => void> = [];

function acquireResolutionSlot(): Promise<() => void> {
  return new Promise((resolve) => {
    const tryAcquire = () => {
      if (activeResolutions < MAX_CONCURRENT_RESOLUTIONS) {
        activeResolutions += 1;
        resolve(() => {
          activeResolutions -= 1;
          const next = resolutionQueue.shift();
          if (next) next();
        });
      } else {
        resolutionQueue.push(tryAcquire);
      }
    };
    tryAcquire();
  });
}

// ─── API Response Types ─────────────────────────────────────────────────────

type WikipediaSummary = {
  title?: string;
  thumbnail?: { source?: string };
  originalimage?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
};

type WikimediaCommonsPage = {
  title?: string;
  index?: number;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    width?: number;
    extmetadata?: {
      Categories?: { value?: string };
      Assessments?: { value?: string };
      License?: { value?: string };
      LicenseUrl?: { value?: string };
      Artist?: { value?: string };
      ImageDescription?: { value?: string };
    };
  }>;
};

type WikimediaCommonsResponse = {
  query?: { pages?: Record<string, WikimediaCommonsPage> };
};

type INaturalistSearchResult = {
  id: number;
  name: string;
  preferred_common_name?: string;
  default_photo?: {
    medium_url?: string;
    original_url?: string;
    license_code?: string | null;
    attribution?: string;
  };
};

type INaturalistObservation = {
  taxon?: {
    id?: number;
    name?: string;
    preferred_common_name?: string;
  };
  photos?: Array<{
    url?: string;
    license_code?: string | null;
    attribution?: string;
  }>;
};

type INaturalistTaxonDetails = {
  results?: Array<{
    taxon_photos?: Array<{
      photo?: {
        medium_url?: string;
        large_url?: string;
        original_url?: string;
        square_url?: string;
        license_code?: string | null;
        attribution?: string;
      };
    }>;
  }>;
};

type GBIFOccurrence = {
  basisOfRecord?: string;
  occurrenceID?: string;
  media?: Array<{
    identifier?: string;
    references?: string;
    license?: string;
    creator?: string;
    rightsHolder?: string;
    publisher?: string;
  }>;
};

type GBIFSearchResponse = {
  results?: GBIFOccurrence[];
};

type GBIFSpeciesMedia = {
  identifier?: string;
  references?: string;
  license?: string;
  creator?: string;
  rightsHolder?: string;
  publisher?: string;
  type?: string;
};

type GBIFSpeciesMediaPayload = GBIFSpeciesMedia[] | { results?: GBIFSpeciesMedia[] };

/**
 * Unwraps GBIF `/v1/species/{taxonKey}/media` payloads, which return a paginated
 * `{ offset, limit, endOfRecords, results: [...] }` object (not a bare JSON array).
 */
export function extractGbifSpeciesMediaItems(
  payload: GBIFSpeciesMediaPayload | null | undefined,
): GBIFSpeciesMedia[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  return Array.isArray(payload.results) ? payload.results : [];
}

// ─── Utilities ──────────────────────────────────────────────────────────────

function hasStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function normalize(value: string | null | undefined) {
  return (value ?? "").toLowerCase().trim();
}

function cacheKey(animalId: string, mode: SpeciesMediaMode) {
  return `${MEDIA_CACHE_PREFIX}${mode}.${animalId}`;
}

function isReusable(cache: SpeciesMediaBundle | null) {
  if (!cache) return false;
  const resolvedAt = Date.parse(cache.resolvedAt);
  return Number.isFinite(resolvedAt) && resolvedAt >= SEARCH_CHANGED_AT && Date.now() - resolvedAt < MEDIA_CACHE_TTL_MS;
}

function readCache(animalId: string, mode: SpeciesMediaMode) {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(cacheKey(animalId, mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SpeciesMediaBundle;
    if (!isReusable(parsed)) return null;
    return {
      ...parsed,
      gallery: dedupeAssets(parsed.gallery || []),
    };
  } catch {
    return null;
  }
}

function writeCache(animalId: string, mode: SpeciesMediaMode, value: SpeciesMediaBundle) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(cacheKey(animalId, mode), JSON.stringify(value));
  } catch {
    // Storage quota exceeded — silently skip caching
  }
}

async function fetchJson<T>(url: string, options?: FetchRetryOptions): Promise<T | null> {
  try {
    const response = await fetchWithRetry(url, { headers: { Accept: "application/json" } }, options);
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function makeAlt(animal: Animal, source: SpeciesImageAsset["source"]) {
  return `${animal.commonName} reference photo from ${source}`;
}

function isOpenLicense(value: string | null | undefined): boolean {
  if (!value) return false;
  const low = value.toLowerCase().trim();
  if (!low || low.includes("all rights reserved") || low === "none") {
    return false;
  }
  return (
    low.includes("cc0") ||
    low.includes("cc-by") ||
    low.includes("cc by") ||
    low.includes("public domain") ||
    low === "pd" ||
    low.startsWith("pd-") ||
    low.includes("wikimedia")
  );
}

export function getAssetFingerprint(url: string): string {
  const normalized = url.toLowerCase().trim();

  // 1. iNaturalist photo ID extraction (e.g., /photos/123456/)
  const iNatMatch = normalized.match(/\/photos\/(\d+)\//);
  if (iNatMatch) {
    return `inat-${iNatMatch[1]}`;
  }

  // 2. Wikimedia Commons filename extraction
  if (normalized.includes("wikipedia") || normalized.includes("wikimedia")) {
    try {
      const pathname = new URL(url).pathname.toLowerCase();
      const parts = pathname.split("/");
      const filenameSegment = parts.find(
        (p) => p.includes(".") && !p.startsWith("px-") && !p.match(/^\d+px-/)
      );
      if (filenameSegment) {
        return `wiki-${filenameSegment}`;
      }
    } catch {
      // Fallback if URL parsing fails
    }
  }

  // 3. Fallback generic filename cleanup (ignores size suffixes and extensions)
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const lastSegment = pathname.substring(pathname.lastIndexOf("/") + 1);
    return lastSegment
      .replace(/\.(jpg|jpeg|png|webp|gif|svg)$/, "")
      .replace(/[_-](medium|large|small|thumb|thumbnail|original|square|card|hero|rect|sq)$/, "")
      .replace(/\/(medium|large|small|thumb|thumbnail|original|square)$/, "") || normalized;
  } catch {
    return normalized;
  }
}

export function dedupeAssets(assets: SpeciesImageAsset[]) {
  const seen = new Set<string>();
  return assets.filter((asset) => {
    const fingerprint = getAssetFingerprint(asset.url);
    if (seen.has(fingerprint)) {
      return false;
    }
    seen.add(fingerprint);
    return true;
  });
}

/** Strip HTML tags from Wikimedia attribution strings */
function stripHtml(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value.replace(/<[^>]+>/g, "").trim() || undefined;
}

// ─── Wikipedia Primary Image ─────────────────────────────────────────────────

async function fetchWikipediaPrimary(animal: Animal): Promise<SpeciesImageAsset | null> {
  // Wikipedia page titles use the canonical binomial, NOT the full GBIF scientific name
  // which includes author+year (e.g. "Equus quagga Boddaert, 1785" → 404 on Wikipedia).
  const canonical = canonicalBinomial(animal.scientificName);
  // Try canonical scientific name first (most precise), then common name
  const candidates = [canonical, animal.commonName];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const title = encodeURIComponent(candidate.replace(/\s+/g, "_"));
    const summary = await fetchJson<WikipediaSummary>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${title}`,
    );
    // Prefer medium-sized thumbnail over multi-megabyte original image
    const url = summary?.thumbnail?.source ?? summary?.originalimage?.source;
    if (!url) continue;
    if (isRejectedMedia({ title: url }, isExtinctAnimal(animal))) continue;
    if (isExtinctAnimal(animal) && !showsLifeReconstruction({ title: url })) {
      continue;
    }

    return {
      url,
      thumbnailUrl: summary?.thumbnail?.source ?? url,
      source: "Wikipedia" as const,
      sourceUrl: summary?.content_urls?.desktop?.page,
      license: "Wikimedia Commons / CC BY-SA",
      attribution: summary?.title ?? candidate,
      alt: makeAlt(animal, "Wikipedia"),
    };
  }

  return null;
}

// ─── Wikimedia Commons ──────────────────────────────────────────────────────

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php";
const MIN_IMAGE_WIDTH = 320;

async function fetchImagePages(api: string, generator: Record<string, string>): Promise<WikimediaCommonsPage[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiextmetadatafilter: "License|LicenseUrl|Artist|ImageDescription|Categories|Assessments",
    iiurlwidth: "640",
    ...generator,
  });
  const data = await fetchJson<WikimediaCommonsResponse>(`${api}?${params}`);
  return Object.values(data?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}

const searchCommons = (search: string) =>
  fetchImagePages(COMMONS_API, { generator: "search", gsrnamespace: "6", gsrlimit: "50", gsrsearch: `${search} filetype:bitmap` });

/**
 * Pictures from three views of the same library: files naming the animal, files anywhere under its category,
 * and files its Wikipedia article uses. Commons and the article only hold freely licensed or public domain files,
 * apart from fair-use uploads kept on Wikipedia itself, which have no Commons page.
 */
async function fetchWikimediaCommonsAssets(animal: Animal): Promise<SpeciesImageAsset[]> {
  const taxon = searchTaxonOf(animal);
  const extinct = isExtinctAnimal(animal);

  const [named, categorised, inArticle] = await Promise.all([
    searchCommons(`"${taxon}"`),
    searchCommons(`deepcat:"${taxon}"`),
    fetchImagePages(WIKIPEDIA_API, { generator: "images", gimlimit: "50", redirects: "1", titles: taxon }),
  ]);
  let pages = [...inArticle, ...named, ...categorised];
  // The search index refuses requests when busy. Plain category listings still answer.
  if (named.length === 0 && categorised.length === 0) {
    pages = [...pages, ...(await fetchImagePages(COMMONS_API, { generator: "categorymembers", gcmtype: "file", gcmlimit: "50", gcmtitle: `Category:${taxon}` }))];
  }

  const articleTitles = new Set(inArticle.map((page) => page.title));
  const seen = new Set<string>();
  const ranked: { asset: SpeciesImageAsset; score: number }[] = [];

  for (const { title = "", imageinfo } of pages) {
    const info = imageinfo?.[0];
    if (!info?.url || seen.has(title)) continue;
    seen.add(title);
    if (!info.descriptionurl?.startsWith("https://commons.wikimedia.org/")) continue;
    if ((info.width ?? MIN_IMAGE_WIDTH) < MIN_IMAGE_WIDTH) continue;

    const meta = info.extmetadata ?? {};
    const media = { title, description: stripHtml(meta.ImageDescription?.value), categories: meta.Categories?.value };
    if (isRejectedMedia(media, extinct) || !namesAnimal(media, animal)) continue;

    const url = info.thumburl ?? info.url;
    ranked.push({
      score: mediaScore(media, animal) + (articleTitles.has(title) ? 2 : 0) + (meta.Assessments?.value ? 2 : 0),
      asset: {
        url,
        thumbnailUrl: url,
        source: "Wikimedia",
        sourceUrl: info.descriptionurl,
        license: meta.License?.value ?? meta.LicenseUrl?.value,
        attribution: stripHtml(meta.Artist?.value) ?? title,
        alt: makeAlt(animal, "Wikimedia"),
      },
    });
  }

  return ranked.sort((a, b) => b.score - a.score).map(({ asset }) => asset);
}

// ─── iNaturalist ─────────────────────────────────────────────────────────────

async function findINaturalistTaxonId(animal: Animal): Promise<number | null> {
  // Use the canonical binomial for iNaturalist queries. The full GBIF scientific name
  // includes author+year (e.g. "Equus quagga Boddaert, 1785") which iNat doesn't store,
  // causing the query to return 0 results and the exact-match check to always fail.
  const canonical = canonicalBinomial(animal.scientificName);
  const candidates = [canonical, animal.commonName].filter(Boolean);

  for (const candidate of candidates) {
    const data = await fetchJson<{ results?: INaturalistSearchResult[] }>(
      `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(candidate)}&per_page=10`,
    );

    const results = data?.results ?? [];

    // Match against both the canonical binomial AND the full scientific name, and common name
    const match =
      results.find((r) => normalize(r.name) === normalize(canonical)) ??
      results.find((r) => normalize(r.name) === normalize(animal.scientificName)) ??
      results.find((r) => normalize(r.preferred_common_name) === normalize(animal.commonName));

    if (match?.id) return match.id;
  }

  return null;
}

async function fetchINaturalistPrimary(animal: Animal): Promise<SpeciesImageAsset | null> {
  // Use canonical binomial for iNat queries — full GBIF names include author+year
  const canonical = canonicalBinomial(animal.scientificName);
  const candidates = [canonical, animal.commonName].filter(Boolean);
  for (const candidate of candidates) {
    const data = await fetchJson<{ results?: INaturalistSearchResult[] }>(
      `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(candidate)}&per_page=10`,
    );
    const results = data?.results ?? [];
    const match =
      results.find((r) => normalize(r.name) === normalize(canonical)) ??
      results.find((r) => normalize(r.name) === normalize(animal.scientificName)) ??
      results.find((r) => normalize(r.preferred_common_name) === normalize(animal.commonName));

    if (!match?.default_photo) continue;
    const photo = match.default_photo;
    if (!isOpenLicense(photo.license_code)) continue;

    // Prefer medium_url (~500px) instead of multi-megabyte original_url
    const url = photo.medium_url ?? photo.original_url ?? "";
    if (!url) continue;

    return {
      url,
      thumbnailUrl: photo.medium_url ?? url,
      source: "iNaturalist" as const,
      sourceUrl: `https://www.inaturalist.org/taxa/${match.id}`,
      license: photo.license_code ?? undefined,
      attribution: photo.attribution ?? undefined,
      alt: makeAlt(animal, "iNaturalist"),
    };
  }
  return null;
}

async function fetchINaturalistAssets(animal: Animal): Promise<SpeciesImageAsset[]> {
  const taxonId = await findINaturalistTaxonId(animal);
  if (!taxonId) return [];

  // Pull taxon-level curated photos
  const details = await fetchJson<INaturalistTaxonDetails>(
    `https://api.inaturalist.org/v1/taxa/${taxonId}`,
  );
  const taxonPhotos: SpeciesImageAsset[] = (details?.results?.[0]?.taxon_photos ?? [])
    .map((entry) => entry.photo)
    .filter((photo) => Boolean(photo?.medium_url || photo?.large_url || photo?.original_url))
    .filter((photo) => isOpenLicense(photo?.license_code))
    .map((photo): SpeciesImageAsset => ({
      url: photo?.medium_url ?? photo?.large_url ?? photo?.original_url ?? "",
      thumbnailUrl: photo?.medium_url ?? photo?.square_url ?? photo?.large_url ?? undefined,
      source: "iNaturalist" as const,
      sourceUrl: `https://www.inaturalist.org/taxa/${taxonId}`,
      license: photo?.license_code ?? undefined,
      attribution: photo?.attribution ?? undefined,
      alt: makeAlt(animal, "iNaturalist"),
    }))
    .filter((a) => Boolean(a.url));

  // Also pull observation-level photos (much richer for obscure species)
  const obsData = await fetchJson<{ results?: INaturalistObservation[] }>(
    `https://api.inaturalist.org/v1/observations?taxon_id=${taxonId}&photos=true&photo_license=cc0,cc-by,cc-by-sa,cc-by-nd,cc-by-nc,cc-by-nc-sa,cc-by-nc-nd&quality_grade=research&per_page=40&order_by=votes`,
  );
  const obsPhotos: SpeciesImageAsset[] = (obsData?.results ?? [])
    .flatMap((obs) => {
      const photos = obs.photos ?? [];
      const firstPhoto = photos[0];
      if (!firstPhoto) return [];
      return [firstPhoto];
    })
    .filter((photo) => isOpenLicense(photo.license_code))
    .map((photo): SpeciesImageAsset => {
      // iNaturalist photo URLs use /square.jpg suffix — use /medium.jpg for fast loads
      const url = (photo.url ?? "").replace("/square.", "/medium.").replace("/original.", "/medium.").replace("/large.", "/medium.");
      return {
        url,
        thumbnailUrl: url,
        source: "iNaturalist" as const,
        sourceUrl: `https://www.inaturalist.org/taxa/${taxonId}`,
        license: photo.license_code ?? undefined,
        attribution: photo.attribution ?? undefined,
        alt: makeAlt(animal, "iNaturalist"),
      };
    })
    .filter((a) => Boolean(a.url));

  return [...taxonPhotos, ...obsPhotos];
}

// ─── GBIF ────────────────────────────────────────────────────────────────────

async function fetchGBIFAssets(animal: Animal): Promise<SpeciesImageAsset[]> {
  const assets: SpeciesImageAsset[] = [];

  // Strategy 1: taxon-level species media (checklist-attached images)
  if (animal.gbifTaxonKey && animal.gbifTaxonKey > 0) {
    const speciesMediaPayload = await fetchJson<GBIFSpeciesMediaPayload>(
      `https://api.gbif.org/v1/species/${animal.gbifTaxonKey}/media`,
    );
    const speciesMedia = extractGbifSpeciesMediaItems(speciesMediaPayload);
    if (speciesMedia.length > 0) {
      const speciesAssets = speciesMedia
        .filter((m) => m.type === "StillImage" || !m.type)
        .filter((m) => isOpenLicense(m.license))
        .map((m): SpeciesImageAsset => ({
          url: m.identifier ?? "",
          thumbnailUrl: m.identifier ?? undefined,
          source: "GBIF" as const,
          sourceUrl: m.references,
          license: m.license,
          attribution: m.creator ?? m.rightsHolder ?? m.publisher ?? "GBIF species media",
          alt: makeAlt(animal, "GBIF"),
        }))
        .filter((a) => Boolean(a.url));
      assets.push(...speciesAssets);
    }
  }

  // Strategy 2: occurrence-based media (main bulk source)
  const queryParam =
    animal.gbifTaxonKey && animal.gbifTaxonKey > 0
      ? `taxonKey=${animal.gbifTaxonKey}`
      : `scientificName=${encodeURIComponent(animal.scientificName)}`;

  const data = await fetchJson<GBIFSearchResponse>(
    `https://api.gbif.org/v1/occurrence/search?${queryParam}&mediaType=StillImage&limit=50`,
    { maxAttempts: 1, timeoutMs: 10_000 },
  );

  // Field photographs before museum drawers.
  const inTheField = (occurrence: GBIFOccurrence) => Number(occurrence.basisOfRecord === "HUMAN_OBSERVATION");
  const occurrenceAssets = [...(data?.results ?? [])]
    .sort((a, b) => inTheField(b) - inTheField(a))
    .flatMap((occurrence) => {
      const mediaList = occurrence.media ?? [];
      const firstMedia = mediaList[0];
      if (!firstMedia) return [];
      return [{
        url: firstMedia.identifier ?? "",
        thumbnailUrl: firstMedia.identifier ?? undefined,
        source: "GBIF" as const,
        sourceUrl: firstMedia.references ?? occurrence.occurrenceID,
        license: firstMedia.license,
        attribution: firstMedia.creator ?? firstMedia.rightsHolder ?? firstMedia.publisher ?? "GBIF occurrence media",
        alt: makeAlt(animal, "GBIF"),
      }];
    })
    .filter((a) => Boolean(a.url))
    .filter((a) => isOpenLicense(a.license));

  assets.push(...occurrenceAssets);
  return assets;
}

// ─── Primary Image Resolution ─────────────────────────────────────────────────

async function resolvePrimaryMedia(
  animal: Animal,
  skipFallback = false,
  acquireSlot = true,
): Promise<SpeciesMediaBundle> {
  const cached = readCache(animal.id, "primary");
  if (cached) return cached;

  // Fallback: check if we already have full media cached!
  const cachedFull = readCache(animal.id, "full");
  if (cachedFull && cachedFull.primary) {
    const bundle = {
      primary: cachedFull.primary,
      gallery: cachedFull.primary ? [cachedFull.primary] : [],
      resolvedAt: cachedFull.resolvedAt,
    };
    writeCache(animal.id, "primary", bundle);
    return bundle;
  }

  // When called from resolveFullMedia, the caller already holds a slot for
  // this resolution — acquiring a second one here would deadlock once all
  // slots are held by outer calls waiting on their own inner call.
  const releaseSlot = acquireSlot ? await acquireResolutionSlot() : null;
  let primary: SpeciesImageAsset | null;
  try {
    // Run all primary sources in parallel — first non-null wins
    const [wikipediaPrimary, iNaturalistPrimary] = await Promise.all([
      fetchWikipediaPrimary(animal),
      fetchINaturalistPrimary(animal),
    ]);

    // iNaturalist can only show the remains of an extinct animal, so the ranked Commons results lead instead.
    primary = (isExtinctAnimal(animal) ? null : iNaturalistPrimary) ?? wikipediaPrimary;

    // If still null, try checked Wikimedia Commons (skipping noisy GBIF specimen fallbacks)
    if (!primary && !skipFallback) {
      const wikiAssets = await fetchWikimediaCommonsAssets(animal);
      if (wikiAssets.length > 0) {
        primary = wikiAssets[0];
      }
    }
  } finally {
    releaseSlot?.();
  }

  const bundle: SpeciesMediaBundle = {
    primary,
    gallery: primary ? [primary] : [],
    resolvedAt: new Date().toISOString(),
  };

  if (!skipFallback || primary) {
    writeCache(animal.id, "primary", bundle);
  }
  return bundle;
}

// ─── Full Media Resolution ────────────────────────────────────────────────────

async function resolveFullMedia(animal: Animal): Promise<SpeciesMediaBundle> {
  const cached = readCache(animal.id, "full");
  if (cached) return cached;

  // Fetch all sources in parallel (resolvePrimaryMedia acquires its own slot,
  // so only guard the three calls made directly by this function)
  const releaseSlot = await acquireResolutionSlot();
  let wikiCommonsAssets: SpeciesImageAsset[];
  let inatAssets: SpeciesImageAsset[];
  let gbifAssets: SpeciesImageAsset[];
  let primaryBundle: SpeciesMediaBundle;
  try {
    [primaryBundle, wikiCommonsAssets, inatAssets] = await Promise.all([
      resolvePrimaryMedia(animal, true, false),
      fetchWikimediaCommonsAssets(animal),
      fetchINaturalistAssets(animal),
    ]);
    gbifAssets = wikiCommonsAssets.length + inatAssets.length < ENOUGH_WITHOUT_GBIF ? await fetchGBIFAssets(animal) : [];
  } finally {
    releaseSlot();
  }

  // iNaturalist has no living sightings of extinct animals, and GBIF mostly holds drawers of fragments.
  const bySource = isExtinctAnimal(animal)
    ? [wikiCommonsAssets, inatAssets]
    : [inatAssets.slice(0, 16), wikiCommonsAssets.slice(0, 16), inatAssets.slice(16), wikiCommonsAssets.slice(16)];
  const allAssets = dedupeAssets([
    ...(primaryBundle.primary ? [primaryBundle.primary] : []),
    ...bySource.flat(),
    ...gbifAssets,
  ]).slice(0, GALLERY_LIMIT);

  // Best primary: prefer iNat/Wikimedia over bare Wikipedia thumbnails
  const primary = primaryBundle.primary ?? allAssets[0] ?? null;

  const bundle: SpeciesMediaBundle = {
    primary,
    gallery: allAssets,
    resolvedAt: new Date().toISOString(),
  };

  // An empty result is as likely a lost connection as a species nobody photographed, so it is not kept.
  if (allAssets.length > 0) writeCache(animal.id, "full", bundle);
  return bundle;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export async function getSpeciesMedia(animal: Animal, mode: SpeciesMediaMode = "full") {
  const key = `${mode}:${animal.id}`;
  if (!memoryCache.has(key)) {
    memoryCache.set(key, mode === "primary" ? resolvePrimaryMedia(animal) : resolveFullMedia(animal));
  }
  return memoryCache.get(key)!;
}

export function clearSpeciesMediaMemoryCache() {
  memoryCache.clear();
}

const PREFERRED_HERO_PREFIX = "biblos.preferred_hero.";
const IMAGE_FRAMING_PREFIX = "biblos.image_framing.";

export type SpeciesImageFraming = {
  /** Horizontal focal point 0..100 (50 = center) */
  x: number;
  /** Vertical focal point 0..100 (50 = center) */
  y: number;
  /** Zoom scale 1..3.5 (1 = natural cover fit) */
  zoom: number;
  /** Mirror horizontally */
  flipX: boolean;
  /** Mirror vertically */
  flipY: boolean;
};

export const DEFAULT_IMAGE_FRAMING: SpeciesImageFraming = {
  x: 50,
  y: 50,
  zoom: 1,
  flipX: false,
  flipY: false,
};

export function isDefaultFraming(f: SpeciesImageFraming | null | undefined): boolean {
  if (!f) return true;
  return (
    Math.abs(f.x - 50) < 0.1 &&
    Math.abs(f.y - 50) < 0.1 &&
    Math.abs(f.zoom - 1) < 0.01 &&
    !f.flipX &&
    !f.flipY
  );
}

function clampFraming(f: SpeciesImageFraming): SpeciesImageFraming {
  return {
    x: Math.round(Math.max(0, Math.min(100, f.x)) * 10) / 10,
    y: Math.round(Math.max(0, Math.min(100, f.y)) * 10) / 10,
    zoom: Math.round(Math.max(1, Math.min(3.5, f.zoom)) * 100) / 100,
    flipX: Boolean(f.flipX),
    flipY: Boolean(f.flipY),
  };
}

export function getImageFraming(animalId: string, url: string | null | undefined): SpeciesImageFraming | null {
  if (!hasStorage() || !animalId || !url) return null;
  try {
    const raw = window.localStorage.getItem(`${IMAGE_FRAMING_PREFIX}${animalId}`);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SpeciesImageFraming>;
    const fp = getAssetFingerprint(url);
    const entry = map[fp] ?? map[url];
    if (!entry) return null;
    return clampFraming(entry);
  } catch {
    return null;
  }
}

export function setImageFraming(animalId: string, url: string, framing: SpeciesImageFraming): void {
  if (!hasStorage() || !animalId || !url) return;
  try {
    const key = `${IMAGE_FRAMING_PREFIX}${animalId}`;
    const raw = window.localStorage.getItem(key);
    const map = raw ? (JSON.parse(raw) as Record<string, SpeciesImageFraming>) : {};
    const fp = getAssetFingerprint(url);
    const clean = clampFraming(framing);
    if (isDefaultFraming(clean)) {
      delete map[fp];
      delete map[url];
    } else {
      map[fp] = clean;
    }
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(map));
    }
    window.dispatchEvent(new Event("biblos-cache-updated"));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearImageFraming(animalId: string, url: string): void {
  setImageFraming(animalId, url, DEFAULT_IMAGE_FRAMING);
}

export function getPreferredHeroImage(animalId: string): SpeciesImageAsset | null {
  if (!hasStorage() || !animalId) return null;
  try {
    const raw = window.localStorage.getItem(`${PREFERRED_HERO_PREFIX}${animalId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SpeciesImageAsset;
    return parsed?.url ? parsed : null;
  } catch {
    return null;
  }
}

export function setPreferredHeroImage(animalId: string, asset: SpeciesImageAsset): void {
  if (!hasStorage() || !animalId || !asset?.url) return;
  try {
    window.localStorage.setItem(`${PREFERRED_HERO_PREFIX}${animalId}`, JSON.stringify(asset));
    window.dispatchEvent(new Event("biblos-cache-updated"));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearAnimalMediaCache(animalId: string) {
  if (hasStorage()) {
    window.localStorage.removeItem(cacheKey(animalId, "primary"));
    window.localStorage.removeItem(cacheKey(animalId, "full"));
  }
  memoryCache.delete(`primary:${animalId}`);
  memoryCache.delete(`full:${animalId}`);
}
