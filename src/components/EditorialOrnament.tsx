import { useEffect, useState } from "react";
import {
  loadExternalAssetPack,
  resolveEditorialAsset,
  subscribeAssetPack,
  type EditorialSlot,
} from "../services/assetPackLoader";

type EditorialOrnamentProps = {
  slot: EditorialSlot;
  context?: { realm?: string; isExtinct?: boolean; habitat?: string[] };
  className?: string;
  subtle?: boolean;
};

/**
 * Renders a replaceable, non-evidentiary editorial ornament from the active
 * asset manifest (supporting drop-in overrides from Biblos_Zoes_Asset_Pack.zip).
 * Silently hides itself if the underlying asset is absent or fails to decode.
 */
export function EditorialOrnament({
  slot,
  context,
  className = "",
  subtle = true,
}: EditorialOrnamentProps) {
  const [, setVersion] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void loadExternalAssetPack();
    return subscribeAssetPack(() => {
      setFailed(false);
      setVersion((v) => v + 1);
    });
  }, []);

  const entry = resolveEditorialAsset(slot, context);

  useEffect(() => {
    setFailed(false);
  }, [entry.filepath]);

  if (failed || !entry.filepath) {
    return null;
  }

  return (
    <img
      src={entry.filepath}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={[
        subtle ? "botanical-plate-subtle" : "botanical-plate",
        "pointer-events-none select-none",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
