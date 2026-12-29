import { openUrl } from "@tauri-apps/plugin-opener";

export async function openExternal(url: string) {
  try {
    if ("__TAURI_INTERNALS__" in window) await openUrl(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
