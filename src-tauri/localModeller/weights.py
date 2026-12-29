"""The networks behind the local modeller, each pinned to one published file, and a downloader for them.

Hugging Face limits the speed of every connection, so a file is fetched in many pieces at once. Pieces that
arrived are remembered, and the finished file must match its published checksum.
"""

import hashlib
import json
import os
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from typing import NamedTuple

PIECE = 16 * 2**20
CONNECTIONS = 12
TRIES = 6
TIMEOUT = 45


class Weights(NamedTuple):
    address: str
    size: int
    sha256: str


def published(repo, revision, path, size, sha256):
    return Weights(f"https://huggingface.co/{repo}/resolve/{revision}/{path}", size, sha256)


IDOL = ("speridlabs/idol", "2731c2291fc65a797c5cb627a5e5526fc1490902")
WEIGHTS = {
    "denoiser": published(*IDOL, "denoiser.safetensors", 1482258308, "ded2cacf671bf3978ebc62729087abdbd318ef4752e6805b4c9fc8ffa51fe716"),
    "decoder": published(*IDOL, "decoder.safetensors", 203171696, "9da4d7676bfcadb1c3fdfbff796e6257dadf82d26ec05be7717c79b2b13a1c4e"),
    "decoder_gs": published(*IDOL, "decoder_gs.safetensors", 949083036, "3087eb8ee5763206a53e4078acf2a1bf382dab5147d407ec13a2cf39c04cc544"),
    # Meta's own copy of DINOv3 needs an approved account. Tripo publishes the same network with TripoSplat.
    "dinov3": published(
        "VAST-AI/TripoSplat", "56a96e603204ec410c4da60c13ea4fa09a2169a9", "clip_vision/dino_v3_vit_h.safetensors",
        1681247696, "a29ef35101a16966972a0d50732a6f3a608ff7cfffb2afa9bbe9007cb842cc53",
    ),
    # The FLUX.2 image encoder, from the release that is under Apache 2.0.
    "vae": published(
        "black-forest-labs/FLUX.2-klein-4B", "e7b7dc27f91deacad38e78976d1f2b499d76a294", "vae/diffusion_pytorch_model.safetensors",
        168120878, "ca70d2202afe6415bdbcb8793ba8cd99fd159cfe6192381504d6c4d3036e0f04",
    ),
}
TOTAL = sum(weights.size for weights in WEIGHTS.values())


def path_of(folder: str, name: str) -> str:
    return os.path.join(folder, f"{name}.safetensors")


class Progress:
    def __init__(self):
        self.lock = threading.Lock()
        self.received = 0
        self.told = 0.0

    def add(self, count: int):
        with self.lock:
            self.received += count
            if time.monotonic() - self.told > 0.5:
                self.told = time.monotonic()
                print(json.dumps({"stage": "weights", "share": round(self.received / TOTAL, 4)}), flush=True)


def fetch_piece(weights: Weights, part: str, start: int, progress: Progress):
    end = min(start + PIECE, weights.size) - 1
    for attempt in range(TRIES):
        received = 0
        try:
            request = urllib.request.Request(weights.address, headers={"Range": f"bytes={start}-{end}", "User-Agent": "Biblos"})
            with urllib.request.urlopen(request, timeout=TIMEOUT) as response, open(part, "r+b") as file:
                if response.status != 206:
                    raise OSError(f"the server answered {response.status} to a request for one piece")
                file.seek(start)
                while block := response.read(256 * 1024):
                    file.write(block)
                    received += len(block)
                    progress.add(len(block))
            if received != end - start + 1:
                raise OSError("the piece arrived short")
            return start
        except OSError:
            progress.add(-received)
            if attempt == TRIES - 1:
                raise
            time.sleep(2**attempt)


def checksum(path: str) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def fetch(weights: Weights, path: str, progress: Progress):
    if os.path.exists(path) and os.path.getsize(path) == weights.size:
        progress.add(weights.size)
        return
    part, ledger = f"{path}.part", f"{path}.pieces"
    arrived = set()
    if os.path.exists(part) and os.path.exists(ledger):
        with open(ledger) as file:
            arrived = {int(line) for line in file if line.endswith("\n")}
    else:
        with open(part, "wb") as file:
            file.truncate(weights.size)
        open(ledger, "w").close()
    starts = range(0, weights.size, PIECE)
    progress.add(sum(min(PIECE, weights.size - start) for start in starts if start in arrived))
    with ThreadPoolExecutor(CONNECTIONS) as pool, open(ledger, "a") as file:
        for start in pool.map(lambda start: fetch_piece(weights, part, start, progress), [s for s in starts if s not in arrived]):
            file.write(f"{start}\n")
            file.flush()
    os.remove(ledger)
    if checksum(part) != weights.sha256:
        os.remove(part)
        raise RuntimeError(f"{os.path.basename(path)} arrived damaged. Install again to fetch a new copy.")
    os.replace(part, path)


if __name__ == "__main__":
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    progress = Progress()
    for name, weights in WEIGHTS.items():
        fetch(weights, path_of(folder, name), progress)
    print(json.dumps({"stage": "weights", "share": 1}), flush=True)
