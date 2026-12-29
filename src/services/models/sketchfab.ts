import type { ModelHit, ModelPage } from "../../types/model3d";
import { getSettings } from "../cache";
import { downloadGlb, type OnProgress } from "./modelDownload";
import { ModelError } from "./modelError";

const API = "https://api.sketchfab.com/v3";
const PAGE_SIZE = 24;
const THUMBNAIL_WIDTH = 400;

type SketchfabModel = {
  uid: string;
  name: string;
  viewerUrl: string;
  animationCount?: number;
  faceCount?: number;
  isAgeRestricted?: boolean;
  user?: { displayName?: string; username?: string };
  license?: { label?: string } | null;
  thumbnails?: { images?: { url: string; width: number }[] };
  archives?: { glb?: { size?: number | null; faceCount?: number | null } };
};

function hitOf(model: SketchfabModel): ModelHit {
  const images = [...(model.thumbnails?.images ?? [])].sort((a, b) => a.width - b.width);
  return {
    uid: model.uid,
    origin: "sketchfab",
    title: model.name.trim() || "Untitled model",
    author: model.user?.displayName || model.user?.username || "Unknown author",
    license: model.license?.label ?? "",
    sourceUrl: model.viewerUrl,
    thumbnailUrl: (images.find(({ width }) => width >= THUMBNAIL_WIDTH) ?? images[images.length - 1])?.url ?? "",
    bytes: model.archives?.glb?.size ?? null,
    faces: model.archives?.glb?.faceCount ?? model.faceCount ?? null,
    animated: (model.animationCount ?? 0) > 0,
  };
}

export const sketchfabToken = () => (getSettings().sketchfabToken ?? "").trim();

/** Sketchfab's own viewer. It needs no token. */
export const sketchfabEmbedUrl = (uid: string) => `https://sketchfab.com/models/${encodeURIComponent(uid)}/embed?autostart=1&ui_theme=dark&dnt=1`;

export async function searchSketchfab(query: string, next: string | null, signal: AbortSignal): Promise<ModelPage> {
  const first = `${API}/search?${new URLSearchParams({ type: "models", q: query, downloadable: "true", count: String(PAGE_SIZE) })}`;
  const response = await fetch(next ?? first, { signal });
  if (response.status === 429) throw new ModelError("busy");
  if (!response.ok) throw new ModelError("failed", `Sketchfab answered ${response.status}.`);
  const page = (await response.json()) as { results: SketchfabModel[]; next: string | null };
  return { hits: page.results.filter((model) => !model.isAgeRestricted).map(hitOf), next: page.next };
}

function authorised(path: string, token: string, signal?: AbortSignal) {
  return fetch(`${API}${path}`, { headers: { Authorization: `Token ${token}` }, signal });
}

/** The name on the account a token belongs to. */
export async function checkSketchfabToken(token: string): Promise<string> {
  const response = await authorised("/me", token);
  if (response.status === 401 || response.status === 403) throw new ModelError("badToken");
  if (!response.ok) throw new ModelError("failed", `Sketchfab answered ${response.status}.`);
  const account = (await response.json()) as { displayName?: string; username?: string };
  return account.displayName || account.username || "your account";
}

export async function downloadFromSketchfab(hit: ModelHit, onProgress: OnProgress, signal: AbortSignal): Promise<Blob> {
  const token = sketchfabToken();
  if (!token) throw new ModelError("needsToken");
  const response = await authorised(`/models/${encodeURIComponent(hit.uid)}/download`, token, signal);
  if (response.status === 401) throw new ModelError("badToken");
  if (response.status === 429) throw new ModelError("busy");
  if ([400, 403, 404].includes(response.status)) throw new ModelError("notOffered");
  if (!response.ok) throw new ModelError("failed", `Sketchfab answered ${response.status}.`);
  const archives = (await response.json()) as { glb?: { url: string; size?: number } };
  if (!archives.glb) throw new ModelError("notOffered");
  return downloadGlb(archives.glb.url, onProgress, signal, archives.glb.size);
}
