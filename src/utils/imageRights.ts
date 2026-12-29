export type CutoutRight = "allowed" | "noDerivatives" | "unknown";

/** Removing a background makes an edited version, which no-derivatives licences do not let anyone share. */
export function cutoutRight(license?: string | null): CutoutRight {
  const text = (license ?? "").trim().toLowerCase();
  // The Wikipedia lookup fills this in without reading the file's own licence.
  if (!text || text === "wikimedia commons / cc by-sa") return "unknown";
  if (/\bnd\b|no.?deriv/.test(text)) return "noDerivatives";
  return /\bcc[ -]?(by|0)\b|cc-zero|publicdomain|public domain|^pd\b/.test(text) ? "allowed" : "unknown";
}
