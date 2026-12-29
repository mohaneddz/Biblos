import {
  EDITORIAL_ASSETS,
  selectContextualOrnament,
  type AssetManifestEntry,
} from "../data/assetManifest";

export type EditorialSlot =
  | "discover-taxonomy-margin"
  | "discover-featured-corner"
  | "discover-habitats-margin"
  | "catalogue-header-corner"
  | "profile-context-margin"
  | "compare-header-margin"
  | "collection-journal-margin"
  | "deeptime-mural"
  | "deeptime-fossil-corner";

export type ExternalAssetPackManifest = {
  version: string;
  baseUrl?: string;
  slots: Partial<Record<EditorialSlot, Partial<AssetManifestEntry> & { filepath: string }>>;
};

const SLOT_DEFAULTS: Record<EditorialSlot, AssetManifestEntry> = {
  "discover-taxonomy-margin": EDITORIAL_ASSETS.leafSkeleton,
  "discover-featured-corner": EDITORIAL_ASSETS.fernFrond,
  "discover-habitats-margin": EDITORIAL_ASSETS.diatomCells,
  "catalogue-header-corner": EDITORIAL_ASSETS.fernFrond,
  "profile-context-margin": EDITORIAL_ASSETS.leafSkeleton,
  "compare-header-margin": EDITORIAL_ASSETS.botanicalBranch,
  "collection-journal-margin": EDITORIAL_ASSETS.ammoniteEtching,
  "deeptime-mural": EDITORIAL_ASSETS.deepTimeMesozoic,
  "deeptime-fossil-corner": EDITORIAL_ASSETS.ammoniteEtching,
};

const PACK_MANIFEST_URL = "/asset-pack/manifest.json";
const PACK_EVENT = "biblos-asset-pack-loaded";

let externalManifest: ExternalAssetPackManifest | null = null;
let loadAttempted = false;

/**
 * Attempts to load an external Biblos_Zoes_Asset_Pack manifest if dropped into
 * `public/asset-pack/manifest.json`. Fails silently and falls back to built-in
 * pilot entries or clean empty slots.
 */
export async function loadExternalAssetPack(): Promise<ExternalAssetPackManifest | null> {
  if (loadAttempted) return externalManifest;
  loadAttempted = true;
  if (typeof window === "undefined") return null;

  try {
    const res = await fetch(PACK_MANIFEST_URL, { cache: "no-store" });
    if (!res.ok) return null;
    const parsed = (await res.json()) as ExternalAssetPackManifest;
    if (parsed && typeof parsed === "object" && parsed.slots) {
      externalManifest = parsed;
      window.dispatchEvent(new CustomEvent(PACK_EVENT));
      return parsed;
    }
  } catch {
    // External asset pack not installed yet — graceful fallback
  }
  return null;
}

export function subscribeAssetPack(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PACK_EVENT, listener);
  return () => window.removeEventListener(PACK_EVENT, listener);
}

export function resolveEditorialAsset(
  slot: EditorialSlot,
  context?: { realm?: string; isExtinct?: boolean; habitat?: string[] },
): AssetManifestEntry {
  const override = externalManifest?.slots?.[slot];
  if (override) {
    const base = SLOT_DEFAULTS[slot];
    const baseUrl = externalManifest?.baseUrl ?? "/asset-pack/";
    const resolvedPath =
      override.filepath.startsWith("/") || override.filepath.startsWith("http")
        ? override.filepath
        : `${baseUrl.replace(/\/$/, "")}/${override.filepath.replace(/^\//, "")}`;
    return {
      ...base,
      ...override,
      filepath: resolvedPath,
      isEvidentiary: override.isEvidentiary ?? false,
    };
  }

  if (slot === "profile-context-margin" && context) {
    return selectContextualOrnament(context);
  }

  return SLOT_DEFAULTS[slot];
}
