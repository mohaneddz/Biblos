"""Turns a cut-out picture into 3D Gaussian splats with Idol, on a graphics card with 8 GB.

Idol's own pipeline keeps every network on the card at once and needs 7.2 GB. They only ever run one after
another, so here each is loaded, used and dropped. Progress goes to stdout, one JSON object per line.
"""

import argparse
import gc
import hashlib
import json
import math
import os
import sys
import time
from contextlib import contextmanager

LATENTS_KEPT = 24


def say(**message):
    print(json.dumps(message), flush=True)


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--image", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--weights", required=True)
    parser.add_argument("--latents", required=True, help="folder that keeps finished shapes, to redo them at another detail")
    parser.add_argument("--splats", type=int, default=262_144)
    parser.add_argument("--steps", type=int, default=50)
    parser.add_argument("--seed", type=int, default=42)
    return parser.parse_args()


args = arguments()
say(stage="starting")

import numpy as np  # noqa: E402
import torch  # noqa: E402
from idol.camera import decode_camera  # noqa: E402
from idol.conditioning import ImageEncoder  # noqa: E402
from idol.models import GaussianFixedlenDecoder, LatentSeqMMFlowModel, OctreeProbabilityFixedlenDecoder, layers  # noqa: E402
from idol.preprocess import CROP_MARGIN, has_real_alpha, preprocess_image  # noqa: E402
from PIL import Image  # noqa: E402
from safetensors.torch import load_file, save_file  # noqa: E402
from tensordict import TensorDict  # noqa: E402

from weights import WEIGHTS, path_of  # noqa: E402

CONFIGS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "configs")
GUIDANCE = 3.0
TIME_SHIFT = 3.0
SPLATS_PER_ANCHOR = 32


def weights_of(name):
    return load_file(path_of(args.weights, name))


def config_of(name):
    with open(os.path.join(CONFIGS, f"{name}.json")) as file:
        return json.load(file)


def free():
    gc.collect()
    torch.cuda.empty_cache()


@contextmanager
def on_card(build):
    """Holds a network on the graphics card only while it is in use."""
    network = build().eval().requires_grad_(False).to("cuda")
    try:
        yield network
    finally:
        network.to("meta")
        free()


def idol_network(kind, name, config):
    network = kind(**config[name]["args"])
    network.load_state_dict(weights_of(name), strict=True)
    return network


def dinov3():
    from transformers import DINOv3ViTConfig, DINOv3ViTModel

    shape = DINOv3ViTConfig(
        hidden_size=1280, intermediate_size=5120, num_hidden_layers=32, num_attention_heads=20, num_register_tokens=4,
        patch_size=16, image_size=224, use_gated_mlp=True, hidden_act="silu", query_bias=True, key_bias=False,
        value_bias=True, proj_bias=True, mlp_bias=True, layerscale_value=1.0,
    )
    network = DINOv3ViTModel(shape).to(torch.bfloat16)
    weights = weights_of("dinov3")
    if "layer.0.norm1.weight" not in network.state_dict():
        weights = {name.replace("layer.", "model.layer.", 1) if name.startswith("layer.") else name: value for name, value in weights.items()}
    missing, unexpected = network.load_state_dict(weights, strict=False)
    if missing or unexpected:
        raise RuntimeError(f"The DINOv3 weights do not fit: missing {missing[:3]}, unexpected {unexpected[:3]}")
    return network


def flux2_vae():
    from diffusers.models import AutoencoderKLFlux2

    network = AutoencoderKLFlux2.from_config(config_of("flux2Vae"))
    network.load_state_dict(weights_of("vae"), strict=True)
    return network.to(torch.bfloat16)


class OneAtATime(ImageEncoder):
    """Idol's image encoder, with its two networks taking turns on the card."""

    def __init__(self):
        self.device = torch.device("cuda")

    def __call__(self, pixels):
        with on_card(dinov3) as self.dinov3:
            seen = self._dinov3_tokens(pixels)
        say(stage="looking", share=0.6)
        with on_card(flux2_vae) as self.flux2_vae:
            drawn = self._flux2_tokens(pixels)
        return TensorDict({"feature1": seen, "feature2": drawn}, batch_size=1)


def sample(config, condition):
    """Idol's sampler, reporting every step. The guided and unguided passes take turns, to save memory."""
    nothing = condition.apply(torch.zeros_like)
    times = np.linspace(1, 0, args.steps + 1)
    times = TIME_SHIFT * times / (1 + (TIME_SHIFT - 1) * times)
    usual = layers.ATTN_BACKEND
    if torch.cuda.get_device_capability()[0] >= 8:
        layers.ATTN_BACKEND = "sdpa_cudnn"  # Faster here, and slower in the decoders.
    with on_card(lambda: idol_network(LatentSeqMMFlowModel, "denoiser", config)) as denoiser:
        state = TensorDict({
            "latent": torch.randn(1, denoiser.q_token_length, denoiser.in_channels, device="cuda"),
            "camera": torch.randn(1, 1, denoiser.cam_channels, device="cuda"),
        }, batch_size=1, device="cuda")
        for step in range(args.steps):
            now = torch.tensor([1000 * times[step]], device="cuda", dtype=torch.float32)
            guided = denoiser(state, now, condition)
            velocity = guided * (1 + GUIDANCE) - denoiser(state, now, nothing) * GUIDANCE
            state = state - velocity * float(times[step] - times[step + 1])
            say(stage="shaping", share=(step + 1) / args.steps)
    layers.ATTN_BACKEND = usual
    return state["latent"], state["camera"]


def latent_path(picture: Image.Image) -> str:
    facts = f"{args.steps}/{args.seed}/{WEIGHTS['denoiser'].sha256}".encode()
    name = hashlib.sha256(facts + np.asarray(picture).tobytes()).hexdigest()[:32]
    return os.path.join(args.latents, f"{name}.safetensors")


def forget_old_latents():
    files = [entry.path for entry in os.scandir(args.latents) if entry.name.endswith(".safetensors")]
    for path in sorted(files, key=os.path.getmtime, reverse=True)[LATENTS_KEPT:]:
        os.remove(path)


@torch.no_grad()
def main():
    began = time.perf_counter()
    if not torch.cuda.is_available():
        raise RuntimeError("no-graphics-card")
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.cuda.reset_peak_memory_stats()
    config = config_of("idol")

    picture = Image.open(args.image)
    if not has_real_alpha(picture):
        raise RuntimeError("The picture still has its background.")
    prepared = preprocess_image(picture, None, config["image_size"], CROP_MARGIN["real"])

    os.makedirs(args.latents, exist_ok=True)
    kept = latent_path(prepared)
    if os.path.exists(kept):
        shape = load_file(kept, device="cuda")
        latent, camera = shape["latent"], shape["camera"]
        os.utime(kept)
    else:
        say(stage="looking", share=0)
        pixels = torch.from_numpy(np.array(prepared)).permute(2, 0, 1).float().div(255)[None].to("cuda")
        torch.manual_seed(args.seed)
        latent, camera = sample(config, OneAtATime()(pixels))
        save_file({"latent": latent.contiguous(), "camera": camera.contiguous()}, kept)
        forget_old_latents()

    say(stage="detailing", share=0)
    torch.manual_seed(args.seed)
    with on_card(lambda: idol_network(OctreeProbabilityFixedlenDecoder, "decoder", config)) as octree:
        anchors = octree.sample(octree, latent, num_points=args.splats // SPLATS_PER_ANCHOR, level=config["max_voxel_level"])
    say(stage="detailing", share=0.4)
    with on_card(lambda: idol_network(GaussianFixedlenDecoder, "decoder_gs", config)) as decoder:
        splats = decoder.to_representation(anchors, decoder(anchors, latent))[0]
    say(stage="detailing", share=0.9)
    splats.save_ply(args.out)

    view = decode_camera(camera[0, 0])
    say(
        stage="done", splats=len(splats.xyz), yaw=math.degrees(view["yaw"]), pitch=math.degrees(view["pitch"]),
        seconds=round(time.perf_counter() - began, 1), peakMegabytes=round(torch.cuda.max_memory_reserved() / 2**20),
    )


try:
    main()
except torch.cuda.OutOfMemoryError:
    say(stage="failed", reason="outOfMemory")
    sys.exit(1)
except Exception as error:
    say(stage="failed", reason="noGraphicsCard" if str(error) == "no-graphics-card" else "failed", message=str(error)[:500])
    raise
