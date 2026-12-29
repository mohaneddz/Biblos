export type ModelFailure = "needsToken" | "badToken" | "notOffered" | "busy" | "quota" | "nothingFound" | "desktopOnly" | "notInstalled" | "outOfMemory" | "noGraphicsCard" | "cancelled" | "failed";

export class ModelError extends Error {
  constructor(readonly reason: ModelFailure, message: string = reason) {
    super(message);
  }
}

export function reasonOf(error: unknown): ModelFailure {
  if (error instanceof ModelError) return error.reason;
  return error instanceof DOMException && error.name === "AbortError" ? "cancelled" : "failed";
}
