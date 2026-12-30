import { getSettings } from "../cache";
import { downloadGlb } from "./modelDownload";
import { glbIn, visitSpace } from "./gradioSpace";
import {
  DEFAULT_LOCAL_CHOICES,
  DEFAULT_TRELLIS_CHOICES,
  modelLocally,
  modelLocallyWithTrellis,
  type LocalChoices,
  type LocalStep,
  type LocalTrellisChoices,
} from "./localModeller";
import { ModelError } from "./modelError";
import { modelWithTripo } from "./tripo";

export type EngineId = "localTrellis" | "local" | "quick" | "detailed" | "tripo";

export type Engine = { id: EngineId; name: string; maker: string; note: string; /** Degrees around the result at which it matches the photo. */ front: number };

/** A finished model, and the degrees around it at which it matches the photo. */
export type MadeModel = { file: Blob; front: number };

export const ENGINES: Engine[] = [
  { id: "localTrellis", name: "TRELLIS.2 (Local)", maker: "TRELLIS.2", note: "Watertight PBR mesh. Free, offline on your GPU.", front: 0 },
  { id: "local", name: "Idol (Local)", maker: "Idol", note: "You choose the detail, up to a million splats. Free, works offline.", front: 0 },
  { id: "quick", name: "Quick", maker: "Stable Fast 3D", note: "About ten seconds. Free, no account.", front: 180 },
  { id: "detailed", name: "Detailed", maker: "TRELLIS", note: "A minute or two. Free, but it needs a Hugging Face token most days.", front: 0 },
  { id: "tripo", name: "Tripo", maker: "Tripo H3.5", note: "The finest result. Uses credits from your own Tripo account.", front: 0 },
];

export type MakingStep =
  | LocalStep
  | { stage: "sending" }
  | { stage: "waiting"; ahead: number }
  | { stage: "building"; share: number | null }
  | { stage: "fetching"; share: number | null };

/** The longest side sent. The engines work from smaller copies than this. */
const PICTURE_SIDE = 1024;
const PICTURE_MARGIN = 0.06;

export const huggingFaceToken = () => (getSettings().huggingFaceToken ?? "").trim();

export async function checkHuggingFaceToken(token: string): Promise<string> {
  const response = await fetch("https://huggingface.co/api/whoami-v2", { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401 || response.status === 403) throw new ModelError("badToken");
  if (!response.ok) throw new ModelError("failed", `Hugging Face answered ${response.status}.`);
  return ((await response.json()) as { name?: string }).name ?? "your account";
}

/** Centres the cut-out on a clear square, so no part of the animal touches the edge. */
async function onClearSquare(cutout: Blob): Promise<Blob> {
  const image = await createImageBitmap(cutout);
  const inner = PICTURE_SIDE * (1 - PICTURE_MARGIN * 2);
  const scale = Math.min(inner / image.width, inner / image.height);
  const canvas = new OffscreenCanvas(PICTURE_SIDE, PICTURE_SIDE);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  const [width, height] = [image.width * scale, image.height * scale];
  context.drawImage(image, (PICTURE_SIDE - width) / 2, (PICTURE_SIDE - height) / 2, width, height);
  image.close();
  return canvas.convertToBlob({ type: "image/png" });
}

export async function makeModel(
  engine: EngineId,
  cutout: Blob,
  onStep: (step: MakingStep) => void,
  signal: AbortSignal,
  choices: LocalChoices = DEFAULT_LOCAL_CHOICES,
  trellisChoices: LocalTrellisChoices = DEFAULT_TRELLIS_CHOICES,
): Promise<MadeModel> {
  if (engine === "localTrellis") return modelLocallyWithTrellis(await onClearSquare(cutout), trellisChoices, onStep, signal);
  if (engine === "local") return modelLocally(await onClearSquare(cutout), choices, onStep, signal);
  const file = await modelOnline(engine, cutout, onStep, signal);
  return { file, front: ENGINES.find(({ id }) => id === engine)!.front };
}

async function modelOnline(engine: Exclude<EngineId, "local" | "localTrellis">, cutout: Blob, onStep: (step: MakingStep) => void, signal: AbortSignal): Promise<Blob> {
  onStep({ stage: "sending" });
  const picture = await onClearSquare(cutout);
  if (engine === "tripo") return modelWithTripo(picture, (share) => onStep({ stage: "building", share }), signal);

  const onQueue = (ahead: number | null) => onStep(ahead ? { stage: "waiting", ahead } : { stage: "building", share: null });
  let outputs: unknown[];
  if (engine === "quick") {
    const space = await visitSpace("stabilityai-stable-fast-3d", huggingFaceToken(), signal);
    const image = await space.upload(picture);
    // The first call keeps the picture in the session, and the second one reads it from there.
    await space.run("requires_bg_remove", [image, 0.85]);
    outputs = await space.run("run_button", ["Run", image, null, 0.85, "None", -1, 1024], onQueue);
  } else {
    const space = await visitSpace("trellis-community-trellis", huggingFaceToken(), signal);
    await space.run("start_session", []);
    const [image] = await space.run("preprocess_image", [await space.upload(picture)]);
    outputs = await space.run("generate_and_extract_glb", [image, [], null, 0, 7.5, 12, 3, 12, "stochastic", 0.95, 1024], onQueue);
  }
  return downloadGlb(glbIn(outputs), (share) => onStep({ stage: "fetching", share }), signal);
}
