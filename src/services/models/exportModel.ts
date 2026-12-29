import { invoke } from "@tauri-apps/api/core";
import { SPLATS_TYPE } from "./localModeller";

/** Models are meshes in a GLB file, or splats in a PLY file. */
export const formatOf = (file: Blob) => (file.type === SPLATS_TYPE ? "PLY" : "GLB");

/** Saves a model to Downloads. Returns where it went, or null when the browser decides. */
export async function exportModel(title: string, file: Blob): Promise<string | null> {
  const fileName = `${title.replace(/[^\p{L}\p{N} ]/gu, "").trim() || "Specimen"}.${formatOf(file).toLowerCase()}`;
  if ("__TAURI_INTERNALS__" in window) {
    return invoke<string>("save_model", new Uint8Array(await file.arrayBuffer()), { headers: { "x-file-name": encodeURIComponent(fileName) } });
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return null;
}
