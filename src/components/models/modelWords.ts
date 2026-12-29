import type { ModelFailure } from "../../services/models/modelError";
import type { MakingStep } from "../../services/models/modelMaker";
import type { ModelOrigin } from "../../types/model3d";

export const ORIGIN_NAMES: Record<ModelOrigin, string> = {
  sketchfab: "Sketchfab",
  smithsonian: "Smithsonian",
  photo: "Made from a photo",
};

export const MODEL_FAILURES: Record<ModelFailure, string> = {
  needsToken: "This needs a key first. Add it below.",
  badToken: "The key was refused. Check it below.",
  notOffered: "The author does not offer this model as a download. You can still turn it around here.",
  busy: "The service is busy. Try again in a minute.",
  quota: "The allowance is used up. Free runs come back 24 hours after the first one. A key, or another method, gets you going sooner.",
  nothingFound: "No animal stands out in that part of the photo. Draw the frame closer around it, or pick another photo.",
  desktopOnly: "Tripo works only in the desktop app.",
  notInstalled: "The local modeller is not installed yet.",
  outOfMemory: "The graphics card ran out of memory. Close games, browsers or other heavy apps, or choose less detail.",
  noGraphicsCard: "No NVIDIA graphics card answered. Check its driver, or use an online method.",
  cancelled: "Stopped.",
  failed: "That did not work. Check the connection and try again.",
};

const percent = (share: number | null) => (share === null ? "" : `, ${Math.round(share * 100)}%`);

export function stepWords(step: MakingStep): string {
  switch (step.stage) {
    case "starting":
      return "Waking the model";
    case "looking":
      return "Studying the photo";
    case "shaping":
      return `Finding the shape${percent(step.share)}`;
    case "detailing":
      return "Adding the detail";
    case "sending":
      return "Sending the cut-out";
    case "waiting":
      return `In the queue, ${step.ahead} ahead`;
    case "building":
      return `Building the model${percent(step.share)}`;
    case "fetching":
      return `Fetching the model${percent(step.share)}`;
  }
}

export function sizeWords(bytes: number): string {
  const megabytes = bytes / 1_048_576;
  return megabytes < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${megabytes.toFixed(megabytes < 10 ? 1 : 0)} MB`;
}
