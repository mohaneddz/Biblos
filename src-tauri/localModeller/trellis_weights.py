"""Downloads the trellis.cpp CUDA runtime and TRELLIS.2 Q8 GGUF weights into ~/.biblos/trellis."""

import json
import os
import sys
import threading
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

RUNTIME_URL = "https://github.com/pwilkin/trellis.cpp/releases/download/v0.8.1/trellis-cuda-windows-x64.zip"
HF_BASE = "https://huggingface.co/ilintar/trellis2-gguf/resolve/main/q8"
MODELS = [
    ("dinov3.gguf", 323_700_000),
    ("ss_dec.gguf", 147_400_000),
    ("ss_flow.gguf", 1_376_100_000),
    ("shape_dec.gguf", 881_300_000),
    ("shape_flow_512.gguf", 1_376_100_000),
    ("tex_dec.gguf", 881_300_000),
    ("tex_flow_512.gguf", 1_376_100_000),
    ("shape_flow_1024.gguf", 1_376_100_000),
    ("tex_flow_1024.gguf", 1_376_100_000),
    ("birefnet.gguf", 882_800_000),
]
APPROX_TOTAL = 715_000_000 + sum(size for _, size in MODELS)
PIECE = 16 * 1024 * 1024


class Progress:
    def __init__(self):
        self.lock = threading.Lock()
        self.received = 0
        self.told = 0.0

    def add(self, n: int):
        with self.lock:
            self.received += n
            now = time.monotonic()
            if now - self.told > 0.5:
                self.told = now
                share = min(0.99, max(0.0, self.received / APPROX_TOTAL))
                print(json.dumps({"stage": "weights", "share": round(share, 4)}), flush=True)


def download_chunked(url: str, dest: str, progress: Progress):
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Biblos"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        total = int(resp.headers.get("Content-Length", "0"))
        final_url = resp.geturl()
    if os.path.exists(dest) and total > 0 and os.path.getsize(dest) == total:
        progress.add(total)
        return
    part = dest + ".part"
    with open(part, "wb") as f:
        f.truncate(total)
    ranges = [(s, min(s + PIECE, total) - 1) for s in range(0, total, PIECE)]

    def fetch(rng):
        s, e = rng
        for attempt in range(6):
            got = 0
            try:
                rq = urllib.request.Request(final_url, headers={"Range": f"bytes={s}-{e}", "User-Agent": "Biblos"})
                with urllib.request.urlopen(rq, timeout=90) as r:
                    data = r.read()
                got = len(data)
                if got != e - s + 1:
                    raise OSError("short piece")
                with open(part, "r+b") as f:
                    f.seek(s)
                    f.write(data)
                progress.add(got)
                return
            except OSError:
                if attempt == 5:
                    raise
                time.sleep(2**attempt)

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(fetch, ranges))
    os.replace(part, dest)


def main():
    home = sys.argv[1]
    runtime_dir = os.path.join(home, "runtime")
    models_dir = os.path.join(home, "models")
    os.makedirs(runtime_dir, exist_ok=True)
    os.makedirs(models_dir, exist_ok=True)

    progress = Progress()
    cli_path = os.path.join(runtime_dir, "trellis-cli.exe")
    if not os.path.exists(cli_path):
        print(json.dumps({"stage": "environment"}), flush=True)
        zip_path = os.path.join(home, "trellis-cuda-windows-x64.zip")
        download_chunked(RUNTIME_URL, zip_path, progress)
        with zipfile.ZipFile(zip_path, "r") as z:
            z.extractall(runtime_dir)
        os.remove(zip_path)
    else:
        progress.add(715_000_000)

    for name, _ in MODELS:
        download_chunked(f"{HF_BASE}/{name}", os.path.join(models_dir, name), progress)

    print(json.dumps({"stage": "weights", "share": 1}), flush=True)


if __name__ == "__main__":
    main()
