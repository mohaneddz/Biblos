import { invoke } from "@tauri-apps/api/core";
import { getSettings } from "../cache";
import { asGlb } from "./modelDownload";
import { ModelError } from "./modelError";

type TripoTask = { status: string; progress: number | null; message: string | null };

const POLL_MS = 3000;
const GIVE_UP_MS = 10 * 60 * 1000;
const FINISHED_BADLY = ["failed", "cancelled", "banned", "expired"];

const inTauri = () => "__TAURI_INTERNALS__" in window;

export const tripoKey = () => (getSettings().tripoApiKey ?? "").trim();

/** Tripo refuses calls from web pages, so they go through the desktop side. */
async function call<T>(command: string, args: Record<string, unknown>): Promise<T> {
  if (!inTauri()) throw new ModelError("desktopOnly");
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    const message = String(error);
    if (/\b(401|403)\b/.test(message)) throw new ModelError("badToken", message);
    if (/\b429\b/.test(message)) throw new ModelError("busy", message);
    if (/credit|balance/i.test(message)) throw new ModelError("quota", message);
    throw new ModelError("failed", message);
  }
}

export async function checkTripoKey(apiKey: string): Promise<string> {
  const credits = await call<number>("tripo_balance", { apiKey });
  return `${credits} credits left`;
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new ModelError("cancelled"));
    }, { once: true });
  });

export async function modelWithTripo(picture: Blob, onProgress: (share: number | null) => void, signal: AbortSignal): Promise<Blob> {
  const apiKey = tripoKey();
  if (!apiKey) throw new ModelError("needsToken");
  const taskId = await call<string>("tripo_start", { apiKey, picture: [...new Uint8Array(await picture.arrayBuffer())] });
  const deadline = Date.now() + GIVE_UP_MS;
  while (Date.now() < deadline) {
    await pause(POLL_MS, signal);
    const task = await call<TripoTask>("tripo_task", { apiKey, taskId });
    if (task.status === "success") return asGlb(new Blob([await call<ArrayBuffer>("tripo_model", { apiKey, taskId })]));
    if (FINISHED_BADLY.includes(task.status)) throw new ModelError("failed", task.message ?? task.status);
    onProgress(task.progress === null ? null : task.progress / 100);
  }
  throw new ModelError("busy", `Tripo task ${taskId} did not finish in time.`);
}
