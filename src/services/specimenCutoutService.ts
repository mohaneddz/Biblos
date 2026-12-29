export type CachedSpecimenCutout = {
  species_id: string;
  source_url: string;
  filepath: string;
  model: string;
  width: number;
  height: number;
  attribution?: string;
  license?: string;
};

const CUTOUT_MANIFEST_URL = "/cache/cutouts/cutouts_manifest.json";
const CUTOUTS_ENABLED_KEY = "biblos.cutouts.enabled";

let manifestCache: Record<string, CachedSpecimenCutout> | null = null;
let loaded = false;

export function areExtractedCutoutsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(CUTOUTS_ENABLED_KEY) !== "false";
}

export function setExtractedCutoutsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CUTOUTS_ENABLED_KEY, String(enabled));
}

export async function loadCachedCutoutsManifest(): Promise<Record<string, CachedSpecimenCutout>> {
  if (loaded) return manifestCache ?? {};
  loaded = true;
  if (typeof window === "undefined") return {};

  try {
    const res = await fetch(CUTOUT_MANIFEST_URL, { cache: "no-store" });
    if (res.ok) {
      manifestCache = (await res.json()) as Record<string, CachedSpecimenCutout>;
      return manifestCache;
    }
  } catch {
    // No local cutouts generated yet — gracefully fall back to authentic photographs
  }
  manifestCache = {};
  return {};
}

export function getCachedCutoutForSpecies(speciesId: string): CachedSpecimenCutout | null {
  if (!areExtractedCutoutsEnabled() || !manifestCache) return null;
  return manifestCache[speciesId] ?? null;
}
