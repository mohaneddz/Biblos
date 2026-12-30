import { invoke } from "@tauri-apps/api/core";
import type { Animal } from "../types/animal";
import type { SpeciesImageAsset } from "../types/media";
import { measureSilhouetteMetrics, type CutoutIssue, type CutoutMetrics } from "../utils/cutoutMask";
import { cutoutRight } from "../utils/imageRights";
import { withPngText } from "../utils/pngText";
import type { CutoutProgressPhase, CutoutReply } from "../workers/cutoutWorker";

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

/* Cut-outs made inside the app --------------------------------------------- */

export type CutoutPhoto = {
  url: string;
  credit: string;
  license: string;
  sourceUrl?: string;
};

export type MadeCutout = {
  png: Blob;
  width: number;
  height: number;
  issues: CutoutIssue[];
  metrics: CutoutMetrics;
};

export type SavedCutout = Omit<MadeCutout, "metrics"> & {
  speciesId: string;
  photo: CutoutPhoto;
  /** The reader says it shows one whole animal, so it can stand in for a recorded length. */
  wholeAnimal: boolean;
  metrics?: CutoutMetrics;
};

export type CutoutStage = "fetchingPhoto" | CutoutProgressPhase;

export type CutoutFailure = "nothingFound" | "noModel" | "photoUnavailable" | "timedOut" | "cancelled" | "failed";

export class CutoutError extends Error {
  constructor(readonly reason: CutoutFailure, message: string = reason) {
    super(message);
  }
}

const MODEL_URL = "/models/birefnetLite.onnx";
const CUTOUT_TIMEOUT_MS = 60_000;
export const CUTOUTS_CHANGED = "biblos-cutouts-changed";

const inTauri = () => "__TAURI_INTERNALS__" in window;

let worker: Worker | null = null;
let nextJob = 0;
let activeReject: ((err: CutoutError) => void) | null = null;

/** Immediately aborts any stuck or in-flight cut-out job and resets the worker. */
export function cancelActiveCutout(): void {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  if (activeReject) {
    const reject = activeReject;
    activeReject = null;
    reject(new CutoutError("cancelled", "Cut-out cancelled"));
  }
}

function runWorker(
  photo: ImageBitmap,
  onProgress?: (stage: CutoutStage, engine?: "webgpu" | "wasm") => void,
): Promise<Exclude<CutoutReply, { status: "progress" }>> {
  // Never queue behind a previous in-flight job that may be stalled
  if (activeReject) cancelActiveCutout();

  worker ??= new Worker(new URL("../workers/cutoutWorker.ts", import.meta.url), { type: "module" });
  const engine = worker;
  const id = (nextJob += 1);
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      finish();
      if (worker === engine) {
        worker.terminate();
        worker = null;
      }
      reject(new CutoutError("timedOut", "Cut-out timed out after 60 seconds"));
    }, CUTOUT_TIMEOUT_MS);

    const finish = () => {
      window.clearTimeout(timer);
      if (activeReject === reject) activeReject = null;
      engine.removeEventListener("message", onMessage);
      engine.removeEventListener("error", onError);
      engine.removeEventListener("messageerror", onMessageError);
    };
    const onMessage = ({ data }: MessageEvent<CutoutReply>) => {
      if (data.id !== id) return;
      if (data.status === "progress") {
        onProgress?.(data.phase, data.engine);
        return;
      }
      finish();
      resolve(data);
    };
    const onError = (event: ErrorEvent) => {
      finish();
      if (worker === engine) {
        worker.terminate();
        worker = null;
      }
      reject(new CutoutError("failed", event.message || "Cut-out worker crashed"));
    };
    const onMessageError = () => {
      finish();
      if (worker === engine) {
        worker.terminate();
        worker = null;
      }
      reject(new CutoutError("failed", "Cut-out worker failed to serialize result"));
    };
    activeReject = reject;
    engine.addEventListener("message", onMessage);
    engine.addEventListener("error", onError);
    engine.addEventListener("messageerror", onMessageError);
    engine.postMessage({ id, photo, modelUrl: new URL(MODEL_URL, window.location.href).href }, [photo]);
  });
}

/** Photos whose licence allows an edited version, the main one first, and how many were left out. */
export function editablePhotos(animal: Animal, gallery: SpeciesImageAsset[]): { photos: CutoutPhoto[]; withheld: number } {
  const hero = animal.heroImage ?? animal.images[0];
  const all: CutoutPhoto[] = [
    ...(hero ? [{ url: hero, credit: animal.imageCredit ?? "", license: animal.imageLicense ?? "" }] : []),
    ...gallery.map((asset) => ({ url: asset.url, credit: asset.attribution ?? "", license: asset.license ?? "", sourceUrl: asset.sourceUrl })),
  ];
  const known = all.filter((photo, i) => all.findIndex(({ url }) => url === photo.url) === i);
  const usable = known.filter((photo) => cutoutRight(photo.license) === "allowed");
  return { photos: usable.slice(0, 12), withheld: known.length - usable.length };
}

/** iNaturalist keeps larger copies of the photo beside the medium one that is indexed. */
const sizesOf = (url: string) => (/inaturalist.*\/medium\.(jpe?g|png)/i.test(url) ? [url.replace("/medium.", "/large."), url] : [url]);

export async function loadPhoto(url: string): Promise<ImageBitmap> {
  for (const candidate of sizesOf(url)) {
    try {
      const source = inTauri() ? await invoke<string>("fetch_image_base64", { url: candidate }) : candidate;
      const response = await fetch(source);
      const blob = await response.blob();
      if (response.ok && blob.type.startsWith("image/")) return await createImageBitmap(blob);
    } catch {
      // Try the next size.
    }
  }
  throw new CutoutError("photoUnavailable");
}

/** Cuts the animal out on this computer. The bitmap is used up. */
export async function cutOutBitmap(
  bitmap: ImageBitmap,
  onProgress?: (stage: CutoutStage, engine?: "webgpu" | "wasm") => void,
): Promise<MadeCutout> {
  const reply = await runWorker(bitmap, onProgress);
  if (reply.status === "done") {
    const { png, width, height, issues, metrics } = reply;
    return { png, width, height, issues, metrics };
  }
  throw new CutoutError(reply.status, reply.status === "failed" ? reply.message : undefined);
}

/** Measures exact opaque silhouette bounds and body-axis span for a cutout PNG (used for legacy saved cutouts). */
export async function measureCutoutBlob(png: Blob, fallbackWidth: number, fallbackHeight: number): Promise<CutoutMetrics> {
  try {
    const bitmap = await createImageBitmap(png);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("2d context unavailable");
      ctx.drawImage(bitmap, 0, 0);
      const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      return measureSilhouetteMetrics(data, bitmap.width, bitmap.height, 128);
    } finally {
      bitmap.close();
    }
  } catch {
    return {
      contentLeft: 0,
      contentTop: 0,
      contentWidth: fallbackWidth,
      contentHeight: fallbackHeight,
      majorSpanPx: Math.max(fallbackWidth, fallbackHeight),
      minorSpanPx: Math.min(fallbackWidth, fallbackHeight),
    };
  }
}

/** Cuts the animal out of its photo. The photo is not sent anywhere. */
export async function makeCutout(
  photo: CutoutPhoto,
  onProgress?: (stage: CutoutStage, engine?: "webgpu" | "wasm") => void,
): Promise<MadeCutout> {
  onProgress?.("fetchingPhoto");
  const bitmap = await loadPhoto(photo.url);
  return cutOutBitmap(bitmap, onProgress);
}

function store<T>(mode: IDBTransactionMode, act: (cutouts: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("biblosCutouts", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("cutouts", { keyPath: "speciesId" });
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction("cutouts", mode);
      const request = act(transaction.objectStore("cutouts"));
      transaction.oncomplete = () => {
        database.close();
        resolve(request.result);
      };
      transaction.onerror = () => {
        database.close();
        reject(transaction.error);
      };
    };
  });
}

const announce = () => window.dispatchEvent(new Event(CUTOUTS_CHANGED));

export const getSavedCutout = (speciesId: string) => store<SavedCutout | undefined>("readonly", (cutouts) => cutouts.get(speciesId));

export async function saveCutout(cutout: SavedCutout) {
  await store("readwrite", (cutouts) => cutouts.put(cutout));
  announce();
}

export async function removeCutout(speciesId: string) {
  await store("readwrite", (cutouts) => cutouts.delete(speciesId));
  announce();
}

/** Credits from iNaturalist already name the licence, so it is only added when it is missing. */
export function creditLine({ credit, license }: CutoutPhoto): string {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const named = plain(credit).includes(plain(license.replace(/\s*\d\.\d$/, "")));
  return [credit, named ? "" : license].filter(Boolean).join(", ");
}

/** Saves the PNG with its credit and licence inside. Returns where it went, or null when the browser decides. */
export async function exportCutout(name: string, png: Blob, photo: CutoutPhoto): Promise<string | null> {
  const bytes = withPngText(new Uint8Array(await png.arrayBuffer()), {
    Title: name,
    Author: photo.credit,
    Copyright: [photo.credit, photo.license].filter(Boolean).join(", "),
    Source: photo.sourceUrl ?? photo.url,
    Comment: "Background removed with Biblos",
  });
  const fileName = `${name.replace(/[^\p{L}\p{N} ]/gu, "").trim() || "Specimen"} cutout.png`;
  const file = new Blob([bytes as BlobPart], { type: "image/png" });
  if (inTauri()) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return invoke<string>("save_cutout_png", { fileName, base64: dataUrl.slice(dataUrl.indexOf(",") + 1) });
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return null;
}
