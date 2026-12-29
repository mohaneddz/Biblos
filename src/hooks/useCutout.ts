import { useEffect, useState } from "react";
import { CUTOUTS_CHANGED, getSavedCutout, type SavedCutout } from "../services/specimenCutoutService";

export type ShownCutout = SavedCutout & { url: string };

/** The reader's cut-out of a species, if one was made. */
export function useCutout(speciesId: string): ShownCutout | null {
  const [cutout, setCutout] = useState<ShownCutout | null>(null);

  useEffect(() => {
    let active = true;
    let url = "";
    const load = async () => {
      const saved = await getSavedCutout(speciesId).catch(() => undefined);
      if (!active) return;
      const previous = url;
      url = saved ? URL.createObjectURL(saved.png) : "";
      setCutout(saved ? { ...saved, url } : null);
      if (previous) URL.revokeObjectURL(previous);
    };
    setCutout(null);
    void load();
    window.addEventListener(CUTOUTS_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(CUTOUTS_CHANGED, load);
      if (url) URL.revokeObjectURL(url);
    };
  }, [speciesId]);

  return cutout;
}
