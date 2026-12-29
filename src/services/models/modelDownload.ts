import { ModelError } from "./modelError";

/** The share is 0 to 1, or null when the server does not say how large the file is. */
export type OnProgress = (share: number | null, received: number) => void;

const GLB_MAGIC = "glTF";

export async function asGlb(file: Blob): Promise<Blob> {
  const start = await file.slice(0, 4).text();
  if (start !== GLB_MAGIC) throw new ModelError("failed", "The file is not a GLB model.");
  return new Blob([file], { type: "model/gltf-binary" });
}

export async function downloadGlb(url: string, onProgress: OnProgress, signal: AbortSignal, knownBytes?: number | null): Promise<Blob> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new ModelError("failed", `The download answered ${response.status}.`);
  const total = Number(response.headers.get("content-length")) || knownBytes || 0;
  const reader = response.body.getReader();
  const parts: BlobPart[] = [];
  let received = 0;
  for (let step = await reader.read(); !step.done; step = await reader.read()) {
    parts.push(step.value as BlobPart);
    received += step.value.byteLength;
    onProgress(total > 0 ? Math.min(1, received / total) : null, received);
  }
  return asGlb(new Blob(parts));
}
