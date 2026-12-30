import { invoke } from "@tauri-apps/api/core";
import { ModelError, type ModelFailure } from "./modelError";

/** Splats are kept as the standard 3D Gaussian PLY, which other splat programs open too. */
export const SPLATS_TYPE = "model/ply";
export const GLB_TYPE = "model/gltf-binary";

export type LocalModeller = {
  installed: boolean;
  installerFound: boolean;
  graphicsCard: { name: string; totalMegabytes: number; freeMegabytes: number } | null;
};

export type LocalTrellis = {
  installed: boolean;
  highResReady: boolean;
  graphicsCard: { name: string; totalMegabytes: number; freeMegabytes: number } | null;
};

export type LocalChoices = { splats: number; steps: number };
export type LocalTrellisChoices = { res: 512 | 1024; steps: number };

export const TRELLIS_FULL_STEPS = 12;
export const TRELLIS_DRAFT_STEPS = 8;
export const DEFAULT_TRELLIS_CHOICES: LocalTrellisChoices = { res: 512, steps: TRELLIS_FULL_STEPS };

export type LocalStep = { stage: "starting" } | { stage: "looking" | "shaping" | "detailing"; share: number };

export type InstallStep = { stage: "environment" } | { stage: "weights"; share: number };

/** How many splats a model is made of. Every level doubles the one before. */
export const DETAIL_LEVELS = [32_768, 65_536, 131_072, 262_144, 524_288, 1_048_576];
export const FULL_STEPS = 50;
export const DRAFT_STEPS = 20;
export const DEFAULT_LOCAL_CHOICES: LocalChoices = { splats: 262_144, steps: FULL_STEPS };

/** A splat is 17 numbers of four bytes. */
export const splatFileBytes = (splats: number) => splats * 68;

const ASK_EVERY_MS = 400;

const KNOWN_FAILURES: ModelFailure[] = ["busy", "cancelled", "notInstalled", "outOfMemory", "noGraphicsCard"];

const inTauri = () => "__TAURI_INTERNALS__" in window;

function failureOf(error: unknown): ModelError {
  const message = String(error);
  return new ModelError(KNOWN_FAILURES.find((reason) => reason === message) ?? "failed", message);
}

/** Null in a plain browser, which cannot start programs. */
export async function localModellerStatus(): Promise<LocalModeller | null> {
  return inTauri() ? invoke<LocalModeller>("local_modeller_status") : null;
}

export async function localTrellisStatus(): Promise<LocalTrellis | null> {
  return inTauri() ? invoke<LocalTrellis>("local_trellis_status") : null;
}

export function installLocalTrellis(onStep: (step: InstallStep) => void, signal: AbortSignal): Promise<void> {
  return follow(signal, onStep, () => invoke("install_local_trellis"));
}

export async function modelLocallyWithTrellis(
  picture: Blob,
  { res, steps }: LocalTrellisChoices,
  onStep: (step: LocalStep) => void,
  signal: AbortSignal,
) {
  if (!inTauri()) throw new ModelError("desktopOnly");
  onStep({ stage: "starting" });
  const bytes = new Uint8Array(await picture.arrayBuffer());
  const headers = { "x-res": String(res), "x-steps": String(steps) };
  const model = await follow<ArrayBuffer, LocalStep>(
    signal,
    (step) => onStep(step),
    () => invoke("make_local_trellis_model", bytes, { headers }),
  );
  return { file: new Blob([model], { type: GLB_TYPE }), front: 0 };
}

/** What the running program last reported. The page asks, because messages sent to it depend on the Tauri version. */
const latest = <T>() => invoke<T | null>("local_modeller_progress");

async function follow<T, Step>(signal: AbortSignal, onStep: (step: Step) => void, run: () => Promise<T>): Promise<T> {
  let finished = false;
  const stop = () => void invoke("stop_local_modeller");
  const asking = window.setInterval(
    () => void latest<Step>().then((step) => !finished && !signal.aborted && step && onStep(step)),
    ASK_EVERY_MS,
  );
  signal.addEventListener("abort", stop, { once: true });
  try {
    return await run();
  } catch (error) {
    throw failureOf(error);
  } finally {
    finished = true;
    window.clearInterval(asking);
    signal.removeEventListener("abort", stop);
  }
}

export function installLocalModeller(onStep: (step: InstallStep) => void, signal: AbortSignal): Promise<void> {
  return follow(signal, onStep, () => invoke("install_local_modeller"));
}

type Done = { stage: "done"; yaw: number };

/** Idol says where it thinks the photographer stood. Its world has z up, and the viewer's has y up. */
export const frontFromYaw = (yaw: number) => (((180 - yaw) % 360) + 360) % 360;

export async function modelLocally(picture: Blob, { splats, steps }: LocalChoices, onStep: (step: LocalStep) => void, signal: AbortSignal) {
  if (!inTauri()) throw new ModelError("desktopOnly");
  onStep({ stage: "starting" });
  const bytes = new Uint8Array(await picture.arrayBuffer());
  const headers = { "x-splats": String(splats), "x-steps": String(steps) };
  const model = await follow<ArrayBuffer, LocalStep | Done>(
    signal,
    (step) => step.stage !== "done" && onStep(step),
    () => invoke("make_local_model", bytes, { headers }),
  );
  const done = await latest<Done>();
  return { file: new Blob([model], { type: SPLATS_TYPE }), front: frontFromYaw(done?.yaw ?? 180) };
}
