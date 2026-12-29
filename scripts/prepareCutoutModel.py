"""
Builds the model behind the cut-out button: public/models/birefnetLite.onnx (115 MB).

Takes BiRefNet lite (MIT, Zheng et al. 2024) and rewrites two parts of the export that
a graphics card cannot run in the browser. The arithmetic stays the same:

- Each deformable convolution samples every kernel point at once, 3 GB for the largest.
  Here it goes a few points at a time.
- Photos are cut into up to 1024 separate tiles. Here one reshape does it.

    pip install onnx numpy
    python scripts/prepareCutoutModel.py
"""

import hashlib
import urllib.request
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "scripts" / "cache" / "birefnetLiteFp16.onnx"
TARGET = ROOT / "public" / "models" / "birefnetLite.onnx"
REVISION = "de15b22ba131738a16dff04aab8bdf8dc32e3ac1"
URL = f"https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/{REVISION}/onnx/model_fp16.onnx"
SHA256 = "d39b897ceb16ae654c1731f3dba0cf9b368d9cae74b5a57459b455cc8bfec402"

# Kernel points sampled together. Seven keeps the largest buffer under 60 MB.
POINTS = 7
# WebGPU allows 16 buffers per shader, so wider joins need rewriting.
MOST_INPUTS = 8


class Rewriter:
    def __init__(self, graph: onnx.GraphProto):
        self.graph = graph
        self.maker = {output: node for node in graph.node for output in node.output}
        self.named = {node.name: node for node in graph.node}
        self.constants = {item.name: numpy_helper.to_array(item) for item in graph.initializer}
        for node in graph.node:
            if node.op_type == "Constant":
                self.constants[node.output[0]] = numpy_helper.to_array(node.attribute[0].t)
        self.replacements: dict[str, list[onnx.NodeProto]] = {}
        self.count = 0

    def op(self, nodes: list, kind: str, *inputs: str, **attributes) -> str:
        self.count += 1
        output = f"biblos/{kind}{self.count}"
        nodes.append(helper.make_node(kind, list(inputs), [output], name=output, **attributes))
        return output

    def constant(self, value, dtype) -> str:
        self.count += 1
        name = f"biblos/constant{self.count}"
        self.graph.initializer.append(numpy_helper.from_array(np.asarray(value, dtype), name))
        return name

    def shape(self, *sizes: int) -> str:
        return self.constant(sizes, np.int64)

    def rewrite_deformable(self, prefix: str) -> None:
        convolutions = {node.input[1].rsplit(".", 2)[-2]: node for node in self.graph.node if node.op_type == "Conv" and node.name.startswith(f"{prefix}/")}
        weight = self.constants[convolutions["regular_conv"].input[1]]
        end = self.named[f"{prefix}/Add_3"]
        bias = next(name for name in end.input if name in self.constants)
        base = next(self.constants[name] for name in self.named[f"{prefix}/Add"].input if name in self.constants)
        padded_height, padded_width = (int(size) for size in self.constants[self.named[f"{prefix}/Reshape_5"].input[1]][-2:])
        made, channels, kernel_height, kernel_width = weight.shape
        points = kernel_height * kernel_width
        base = base.reshape(points, 2, *base.shape[-2:]).astype(np.float32)
        height, width = base.shape[-2:]

        nodes: list[onnx.NodeProto] = []
        op, constant, shape = (lambda *a, **k: self.op(nodes, *a, **k)), self.constant, self.shape
        photo = op("Reshape", self.named[f"{prefix}/Pad"].output[0], shape(channels, padded_height * padded_width))
        gate = op("Reshape", self.named[f"{prefix}/Mul"].output[0], shape(points, height, width))
        offsets = op("Cast", convolutions["offset_conv"].output[0], to=TensorProto.FLOAT)
        offsets = op("Reshape", offsets, shape(points, 2, height, width))
        zero, one = constant(0, np.float32), constant(1, np.float32)

        def corners(first: int, last: int, axis: int, limit: int):
            """The two whole positions around each sample along one axis, and how much each counts."""
            shift = op("Slice", offsets, shape(first, axis), shape(last, axis + 1), shape(0, 1))
            shift = op("Reshape", shift, shape(last - first, height, width))
            start = base[first:last, axis, :1, :1]
            steps = base[:1, axis] - base[0, axis, 0, 0]
            line = steps[:, :, :1] if axis == 0 else steps[:, :1, :]
            assert np.array_equal(start + line + np.zeros((1, height, width), np.float32), base[first:last, axis])
            at = op("Add", op("Add", shift, constant(line, np.float32)), constant(start, np.float32))
            low = op("Floor", at)
            far = op("Sub", at, low)
            top = constant(limit - 1, np.float32)
            return (
                (op("Clip", low, zero, top), op("Sub", one, far)),
                (op("Clip", op("Add", low, one), zero, top), far),
            )

        total = None
        for first in range(0, points, POINTS):
            last = min(points, first + POINTS)
            taken = last - first
            rows = corners(first, last, 0, padded_height)
            columns = corners(first, last, 1, padded_width)
            sample = None
            for row, row_share in rows:
                for column, column_share in columns:
                    index = op("Add", op("Mul", row, constant(padded_width, np.float32)), column)
                    index = op("Reshape", op("Cast", index, to=TensorProto.INT32), shape(taken * height * width))
                    value = op("Reshape", op("Gather", photo, index, axis=1), shape(channels, taken, height, width))
                    share = op("Cast", op("Mul", row_share, column_share), to=TensorProto.FLOAT16)
                    part = op("Mul", value, share)
                    sample = part if sample is None else op("Add", sample, part)
            gated = op("Mul", sample, op("Slice", gate, shape(first), shape(last), shape(0)))
            stacked = op("Reshape", gated, shape(1, channels * taken, height, width))
            slice_weight = weight.reshape(made, channels, points)[:, :, first:last].reshape(made, channels * taken, 1, 1)
            result = op("Conv", stacked, constant(slice_weight, weight.dtype), kernel_shape=[1, 1])
            total = result if total is None else op("Add", total, result)
        nodes.append(helper.make_node("Add", [total, bias], [end.output[0]], name=f"{prefix}/sliced"))
        self.replacements[end.name] = nodes

    def rewrite_tiles(self, concat: onnx.NodeProto) -> None:
        """Columns of rows of tiles, joined along the channels, become one reshape."""
        order = []
        for name in concat.input:
            tile = self.maker[self.maker[name].input[0]]
            strip = self.maker[tile.input[0]]
            order.append((list(strip.output).index(tile.input[0]), list(tile.output).index(self.maker[name].input[0])))
        grid = round(len(order) ** 0.5)
        assert order == [(column, row) for column in range(grid) for row in range(grid)], concat.name
        tile_height = int(self.constants[tile.input[1]][0])
        tile_width = int(self.constants[strip.input[1]][0])
        nodes: list[onnx.NodeProto] = []
        split = self.op(nodes, "Reshape", strip.input[0], self.shape(1, -1, grid, tile_height, grid, tile_width))
        turned = self.op(nodes, "Transpose", split, perm=[0, 4, 2, 1, 3, 5])
        nodes.append(helper.make_node("Reshape", [turned, self.shape(1, -1, tile_height, tile_width)], [concat.output[0]], name=f"{concat.name}/tiles"))
        self.replacements[concat.name] = nodes

    def apply(self) -> None:
        nodes = [new for node in self.graph.node for new in self.replacements.get(node.name, [node])]
        maker = {output: node for node in nodes for output in node.output}
        wanted = [output.name for output in self.graph.output]
        needed: set[str] = set()
        while wanted:
            name = wanted.pop()
            if name in needed:
                continue
            needed.add(name)
            if name in maker:
                wanted.extend(maker[name].input)
        kept = [node for node in nodes if needed.intersection(node.output)]
        weights = [item for item in self.graph.initializer if item.name in needed]
        del self.graph.node[:], self.graph.initializer[:], self.graph.value_info[:]
        self.graph.node.extend(kept)
        self.graph.initializer.extend(weights)


def fetch_source() -> None:
    if not SOURCE.exists():
        SOURCE.parent.mkdir(parents=True, exist_ok=True)
        partial = SOURCE.with_suffix(".part")
        urllib.request.urlretrieve(URL, partial)
        partial.replace(SOURCE)
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != SHA256:
        raise SystemExit(f"{SOURCE} is damaged. Delete it and run this again.")


def main() -> None:
    fetch_source()
    model = onnx.load(str(SOURCE))
    rewriter = Rewriter(model.graph)
    for prefix in sorted({node.name.rsplit("/", 1)[0] for node in model.graph.node if node.op_type == "GatherND"}):
        rewriter.rewrite_deformable(prefix)
    for node in list(model.graph.node):
        if node.op_type == "Concat" and len(node.input) > MOST_INPUTS:
            rewriter.rewrite_tiles(node)
    rewriter.apply()
    onnx.checker.check_model(model)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, str(TARGET))
    print(f"{TARGET} ({TARGET.stat().st_size / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
