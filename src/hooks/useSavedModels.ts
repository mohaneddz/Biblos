import { useEffect, useState } from "react";
import { MODELS_CHANGED, modelsOf } from "../services/models/modelStore";
import type { SavedModel } from "../types/model3d";

/** The 3D models kept for a species, or null while they are being read. */
export function useSavedModels(speciesId: string): SavedModel[] | null {
  const [models, setModels] = useState<SavedModel[] | null>(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      modelsOf(speciesId)
        .catch(() => [])
        .then((found) => {
          if (active) setModels(found);
        });
    setModels(null);
    void load();
    window.addEventListener(MODELS_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(MODELS_CHANGED, load);
    };
  }, [speciesId]);

  return models;
}
