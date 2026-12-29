import { useEffect, useState } from "react";
import { CUTOUTS_CHANGED, getSavedCutout, measureCutoutBlob, type SavedCutout } from "../services/specimenCutoutService";
import type { CutoutMetrics } from "../utils/cutoutMask";

export type ShownCutout = SavedCutout & { url: string; metrics: CutoutMetrics };

/** Loads the reader's cut-out and ensures its exact silhouette metrics are measured before reporting ready. */
export function useCutoutState(speciesId: string | null): { cutout: ShownCutout | null; ready: boolean } {
  const [state, setState] = useState<{ cutout: ShownCutout | null; ready: boolean }>(() => ({
    cutout: null,
    ready: speciesId === null,
  }));

  useEffect(() => {
    if (!speciesId) {
      setState({ cutout: null, ready: true });
      return;
    }
    let active = true;
    let url = "";
    const load = async () => {
      const saved = await getSavedCutout(speciesId).catch(() => undefined);
      if (!active) return;
      if (!saved) {
        const previous = url;
        url = "";
        setState({ cutout: null, ready: true });
        if (previous) URL.revokeObjectURL(previous);
        return;
      }
      const metrics = saved.metrics ?? (await measureCutoutBlob(saved.png, saved.width, saved.height));
      if (!active) return;
      const previous = url;
      url = URL.createObjectURL(saved.png);
      setState({ cutout: { ...saved, metrics, url }, ready: true });
      if (previous) URL.revokeObjectURL(previous);
    };
    setState({ cutout: null, ready: false });
    void load();
    window.addEventListener(CUTOUTS_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(CUTOUTS_CHANGED, load);
      if (url) URL.revokeObjectURL(url);
    };
  }, [speciesId]);

  return state;
}

/** The reader's cut-out of a species, if one was made. */
export function useCutout(speciesId: string): ShownCutout | null {
  return useCutoutState(speciesId).cutout;
}
