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
 * Renders a replaceable, non-evidentiary transparent artwork ornament from
 * Biblos Zoes Asset Pack v2 (via /asset-pack/manifest.json).
 * Pointer-transparent, aria-hidden, and silently omitted if missing/unreadable.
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
        entry.isEngraving
          ? "asset-engraving-ornament"
          : subtle
            ? "asset-alpha-ornament-subtle"
            : "asset-alpha-ornament",
        "pointer-events-none select-none",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
