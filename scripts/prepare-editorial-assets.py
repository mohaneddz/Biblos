"""
Biblos Zoes — Editorial Asset Preprocessing Pipeline
Converts generated non-evidentiary botanical/paleoart plates into
alpha-transparent, trimmed, compressed WebP assets under public/images/editorial/.
"""

from pathlib import Path
from PIL import Image
import numpy as np

ARTIFACT_DIR = Path(
    r"C:\Users\Mohaned\.gemini\antigravity\brain\5cc4fa6c-d054-4cd2-94a1-cf47b5ca47d4"
)
OUT_DIR = Path(r"D:\Programming\Desktop\Tauri\Personal\Biblos\public\images\editorial")
OUT_DIR.mkdir(parents=True, exist_ok=True)

KEYED_ORNAMENTS = [
    ("leaf_skeleton_1798502409531.jpg", "leaf-skeleton.webp", 960, 14.0, 48.0),
    ("fern_frond_1798502406365.jpg", "fern-frond.webp", 960, 14.0, 46.0),
    ("ammonite_etching_1798502403278.jpg", "ammonite-etching.webp", 840, 14.0, 52.0),
    ("diatom_cells_1798502417362.jpg", "diatom-cells.webp", 900, 12.0, 42.0),
    ("botanical_branch_1798502406353.jpg", "botanical-branch.webp", 960, 14.0, 46.0),
]

SCENES = [
    ("deeptime_mesozoic_1798502402813.jpg", "deeptime-mesozoic.webp", 1440),
]


def process_keyed_ornament(
    src_name: str,
    dst_name: str,
    max_dim: int,
    low_dist: float,
    high_dist: float,
) -> dict:
    src_path = ARTIFACT_DIR / src_name
    img = Image.open(src_path).convert("RGBA")
    arr = np.asarray(img, dtype=np.float32)

    # Sample the 4 corners to determine exact warm-paper background color
    corners = np.concatenate(
        [
            arr[:16, :16, :3].reshape(-1, 3),
            arr[:16, -16:, :3].reshape(-1, 3),
            arr[-16:, :16, :3].reshape(-1, 3),
            arr[-16:, -16:, :3].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_rgb = np.median(corners, axis=0)

    rgb = arr[:, :, :3]
    dist = np.linalg.norm(rgb - bg_rgb, axis=2)

    # Smooth alpha ramp from background distance
    alpha = np.clip((dist - low_dist) / max(1.0, (high_dist - low_dist)), 0.0, 1.0)
    # Slightly boost mid-opacity ink strokes so delicate lines stay crisp
    alpha = np.power(alpha, 0.85)
    alpha_u8 = (alpha * 255.0).astype(np.uint8)

    out_arr = arr.astype(np.uint8)
    out_arr[:, :, 3] = alpha_u8

    rgba = Image.fromarray(out_arr, mode="RGBA")

    # Trim fully transparent padding with small breathing margin
    bbox = rgba.getbbox()
    if bbox:
        pad = 12
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(rgba.width, bbox[2] + pad)
        y1 = min(rgba.height, bbox[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))

    rgba.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    dst_path = OUT_DIR / dst_name
    rgba.save(dst_path, format="WEBP", quality=88, method=6)
    return {
        "file": dst_name,
        "width": rgba.width,
        "height": rgba.height,
        "size_kb": round(dst_path.stat().st_size / 1024, 1),
    }


def process_scene(src_name: str, dst_name: str, max_width: int) -> dict:
    src_path = ARTIFACT_DIR / src_name
    img = Image.open(src_path).convert("RGB")
    if img.width > max_width:
        ratio = max_width / img.width
        img = img.resize((max_width, int(img.height * ratio)), Image.Resampling.LANCZOS)
    dst_path = OUT_DIR / dst_name
    img.save(dst_path, format="WEBP", quality=86, method=6)
    return {
        "file": dst_name,
        "width": img.width,
        "height": img.height,
        "size_kb": round(dst_path.stat().st_size / 1024, 1),
    }


if __name__ == "__main__":
    results = []
    for item in KEYED_ORNAMENTS:
        results.append(process_keyed_ornament(*item))
    for item in SCENES:
        results.append(process_scene(*item))
    for r in results:
        print(f"{r['file']}: {r['width']}x{r['height']} ({r['size_kb']} KB)")
