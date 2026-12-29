import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { judgeMask, type CutoutIssue } from "../utils/cutoutMask";

export type CutoutReply =
  | { id: number; status: "done"; png: Blob; width: number; height: number; issues: CutoutIssue[] }
  | { id: number; status: "nothingFound" }
  | { id: number; status: "noModel" }
  | { id: number; status: "failed"; message: string };

/** U²-Net sees every photo at this size. */
const INPUT = 320;
const MEAN = [0.485, 0.456, 0.406];
const SPREAD = [0.229, 0.224, 0.225];
const MARGIN = 6;

class MissingModel extends Error {}

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: wasmUrl };

let session: Promise<ort.InferenceSession> | null = null;

async function openSession(modelUrl: string) {
  const response = await fetch(modelUrl);
  // The dev server answers a missing file with the app's own page.
  if (!response.ok || (response.headers.get("content-type") ?? "").includes("text/html")) throw new MissingModel();
  return ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()), { executionProviders: ["wasm"] });
}

function context(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

async function maskOf(photo: ImageBitmap, modelUrl: string) {
  session ??= openSession(modelUrl);
  const model = await session.catch((error) => {
    session = null;
    throw error;
  });

  const { ctx } = context(INPUT, INPUT);
  ctx.drawImage(photo, 0, 0, INPUT, INPUT);
  const { data } = ctx.getImageData(0, 0, INPUT, INPUT);
  let peak = 1;
  for (let i = 0; i < data.length; i += 1) if (i % 4 !== 3) peak = Math.max(peak, data[i]);
  const area = INPUT * INPUT;
  const input = new Float32Array(area * 3);
  for (let i = 0; i < area; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * area + i] = (data[i * 4 + c] / peak - MEAN[c]) / SPREAD[c];
  }

  const output = await model.run({ [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, INPUT, INPUT]) });
  const raw = output[model.outputNames[0]].data as Float32Array;
  let low = Infinity;
  let high = -Infinity;
  for (const value of raw) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  // Stretching a flat answer to full range would turn noise into an animal.
  if (high < 0.5) return null;
  const verdict = judgeMask(raw.map((value) => (value - low) / (high - low)), INPUT);
  return verdict.found ? verdict : null;
}

async function cut(photo: ImageBitmap, modelUrl: string) {
  const verdict = await maskOf(photo, modelUrl);
  if (!verdict) return null;

  const stencil = context(INPUT, INPUT);
  const pixels = stencil.ctx.createImageData(INPUT, INPUT);
  verdict.mask.forEach((value, i) => {
    pixels.data[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, (value - 0.06) / 0.88)) * 255);
  });
  stencil.ctx.putImageData(pixels, 0, 0);

  const { width, height } = photo;
  const full = context(width, height);
  full.ctx.drawImage(stencil.canvas, 0, 0, width, height);
  full.ctx.globalCompositeOperation = "source-in";
  full.ctx.drawImage(photo, 0, 0);

  const { data } = full.ctx.getImageData(0, 0, width, height);
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 60) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  left = Math.max(0, left - MARGIN);
  top = Math.max(0, top - MARGIN);
  const outWidth = Math.min(width, right + MARGIN + 1) - left;
  const outHeight = Math.min(height, bottom + MARGIN + 1) - top;
  const trimmed = context(outWidth, outHeight);
  trimmed.ctx.drawImage(full.canvas, -left, -top);
  return { png: await trimmed.canvas.convertToBlob({ type: "image/png" }), width: outWidth, height: outHeight, issues: verdict.issues };
}

self.onmessage = async ({ data }: MessageEvent<{ id: number; photo: ImageBitmap; modelUrl: string }>) => {
  const reply = (message: CutoutReply) => self.postMessage(message);
  try {
    const result = await cut(data.photo, data.modelUrl);
    reply(result ? { id: data.id, status: "done", ...result } : { id: data.id, status: "nothingFound" });
  } catch (error) {
    if (error instanceof MissingModel) reply({ id: data.id, status: "noModel" });
    else reply({ id: data.id, status: "failed", message: error instanceof Error ? error.message : String(error) });
  } finally {
    data.photo.close();
  }
};
