"""
Builds the model behind the cut-out button: public/models/u2netInt8.onnx (44 MB).

Takes U2-Net (Apache-2.0, Qin et al. 2020) from rembg's cache in ~/.u2net, or lets
rembg download it (176 MB) on first use, and shrinks its weights to 8 bits.

    pip install rembg onnxruntime onnx
    python scripts/prepareCutoutModel.py
"""

from pathlib import Path

from onnxruntime.quantization import QuantType, quantize_dynamic

SOURCE = Path.home() / ".u2net" / "u2net.onnx"
TARGET = Path(__file__).resolve().parent.parent / "public" / "models" / "u2netInt8.onnx"


def main() -> None:
    if not SOURCE.exists():
        from rembg import new_session

        new_session("u2net")
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    quantize_dynamic(str(SOURCE), str(TARGET), weight_type=QuantType.QUInt8)
    print(f"{TARGET} ({TARGET.stat().st_size / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
