"""
Biblos Zoes — Optional Local Dynamic Specimen Extraction Pipeline
Removes backgrounds from verified, appropriately licensed species photographs
locally (using rembg / isnet-general-use or birefnet-general with CPU/CUDA
fallback), validates alpha mask quality, trims transparent margins, and saves
optimized WebP cutouts keyed by SHA-256(image_url) + model_version.

Never generates or reconstructs missing anatomy; preserves original photo.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image
import numpy as np

CACHE_DIR = Path(__file__).resolve().parent.parent / "public" / "cache" / "cutouts"
MANIFEST_PATH = CACHE_DIR / "cutouts_manifest.json"
DEFAULT_MODEL = "isnet-general-use"


def cache_key(source_url: str, model: str) -> str:
    digest = hashlib.sha256(f"{model}::{source_url}".encode("utf-8")).hexdigest()[:16]
    return f"{digest}"


def validate_alpha_mask(rgba: Image.Image) -> tuple[bool, str, dict[str, float]]:
    arr = np.asarray(rgba, dtype=np.uint8)
    alpha = arr[:, :, 3]
    total = alpha.size
    fg_fraction = float(np.count_nonzero(alpha > 24)) / max(1, total)

    if fg_fraction < 0.04:
        return False, "empty_or_tiny_mask", {"fg_fraction": round(fg_fraction, 4)}
    if fg_fraction > 0.94:
        return False, "excessive_background_retention", {"fg_fraction": round(fg_fraction, 4)}

    # Check if all 4 border edges are heavily clipped (likely a full-frame landscape photo)
    top_edge = float(np.mean(alpha[0, :] > 24))
    bottom_edge = float(np.mean(alpha[-1, :] > 24))
    left_edge = float(np.mean(alpha[:, 0] > 24))
    right_edge = float(np.mean(alpha[:, -1] > 24))
    edges_touching = sum(e > 0.72 for e in (top_edge, bottom_edge, left_edge, right_edge))
    if edges_touching >= 3:
        return False, "subject_heavily_clipped", {"fg_fraction": round(fg_fraction, 4)}

    return True, "ok", {"fg_fraction": round(fg_fraction, 4)}


def extract_single(
    species_id: str,
    source_url: str,
    attribution: str = "",
    license_name: str = "",
    model: str = DEFAULT_MODEL,
) -> dict[str, Any]:
    try:
        from rembg import new_session, remove
    except ImportError as exc:
        raise RuntimeError(
            "rembg is not installed. Run `pip install rembg[gpu]` (CUDA) or `pip install rembg` (CPU)."
        ) from exc

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    key = cache_key(source_url, model)
    out_path = CACHE_DIR / f"{species_id}_{key}.webp"

    t0 = time.perf_counter()
    req = urllib.request.Request(source_url, headers={"User-Agent": "BiblosZoes/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        raw_bytes = resp.read()

    session = new_session(model)
    cutout_bytes = remove(raw_bytes, session=session, alpha_matting=True)
    from io import BytesIO

    rgba = Image.open(BytesIO(cutout_bytes)).convert("RGBA")
    ok, reason, metrics = validate_alpha_mask(rgba)
    if not ok:
        return {
            "status": "rejected",
            "reason": reason,
            "species_id": species_id,
            "source_url": source_url,
            "metrics": metrics,
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    bbox = rgba.getbbox()
    if bbox:
        pad = 8
        rgba = rgba.crop(
            (
                max(0, bbox[0] - pad),
                max(0, bbox[1] - pad),
                min(rgba.width, bbox[2] + pad),
                min(rgba.height, bbox[3] + pad),
            )
        )

    rgba.thumbnail((960, 960), Image.Resampling.LANCZOS)
    rgba.save(out_path, format="WEBP", quality=88, method=5)

    entry = {
        "species_id": species_id,
        "source_url": source_url,
        "filepath": f"/cache/cutouts/{out_path.name}",
        "model": model,
        "width": rgba.width,
        "height": rgba.height,
        "attribution": attribution,
        "license": license_name,
        "quality": metrics,
        "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
    }

    manifest: dict[str, Any] = {}
    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    manifest[species_id] = entry
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return {"status": "ok", **entry}


def main() -> int:
    parser = argparse.ArgumentParser(description="Biblos Zoes local specimen cutout extractor")
    parser.add_argument("--species-id", required=True)
    parser.add_argument("--url", required=True)
    parser.add_argument("--attribution", default="")
    parser.add_argument("--license", default="")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    args = parser.parse_args()

    result = extract_single(
        species_id=args.species_id,
        source_url=args.url,
        attribution=args.attribution,
        license_name=args.license,
        model=args.model,
    )
    print(json.dumps(result, indent=2))
    return 0 if result["status"] == "ok" else 1


if __name__ == "__main__":
    sys.exit(main())
