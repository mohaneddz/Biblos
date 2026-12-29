import { Channel, invoke } from "@tauri-apps/api/core";
import { ModelError, type ModelFailure } from "./modelError";

/** Splats are kept as the standard 3D Gaussian PLY, which other splat programs open too. */
export const SPLATS_TYPE = "model/ply";

export type LocalModeller = {
  installed: boolean;
  installerFound: boolean;
  graphicsCard: { name: string; totalMegabytes: number; freeMegabytes: number } | null;
};

export type LocalChoices = { splats: number; steps: number };

export type LocalStep = { stage: "starting" } | { stage: "looking" | "shaping" | "detailing"; share: number };

export type InstallStep = { stage: "environment" } | { stage: "weights"; share: number };

/** How many splats a model is made of. Every level doubles the one before. */
export const DETAIL_LEVELS = [32_768, 65_536, 131_072, 262_144, 524_288, 1_048_576];
export const FULL_STEPS = 50;
export const DRAFT_STEPS = 20;
export const DEFAULT_LOCAL_CHOICES: LocalChoices = { splats: 262_144, steps: FULL_STEPS };

/** A splat is 17 numbers of four bytes. */
export const splatFileBytes = (splats: number) => splats * 68;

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

async function untilStopped<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  const stop = () => void invoke("stop_local_modeller");
  signal.addEventListener("abort", stop, { once: true });
  try {
    return await run();
  } catch (error) {
    throw failureOf(error);
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

export function installLocalModeller(onStep: (step: InstallStep) => void, signal: AbortSignal): Promise<void> {
  const progress = new Channel<InstallStep>(onStep);
  return untilStopped(signal, () => invoke("install_local_modeller", { progress }));
}

type Done = { stage: "done"; yaw: number };

/** Idol says where it thinks the photographer stood. Its world has z up, and the viewer's has y up. */
export const frontFromYaw = (yaw: number) => (((180 - yaw) % 360) + 360) % 360;

export async function modelLocally(picture: Blob, { splats, steps }: LocalChoices, onStep: (step: LocalStep) => void, signal: AbortSignal) {
  if (!inTauri()) throw new ModelError("desktopOnly");
  let front = 0;
  const progress = new Channel<LocalStep | Done>((message) => {
    if (message.stage === "done") front = frontFromYaw(message.yaw);
    else onStep(message);
  });
  onStep({ stage: "starting" });
  const bytes = new Uint8Array(await picture.arrayBuffer());
  const headers = { "x-splats": String(splats), "x-steps": String(steps), "x-progress": progress.toJSON() };
  const model = await untilStopped(signal, () => invoke<ArrayBuffer>("make_local_model", bytes, { headers }));
  return { file: new Blob([model], { type: SPLATS_TYPE }), front };
}
