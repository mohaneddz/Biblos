"""Run with: python -m unittest discover src-tauri/localModeller/tests"""

import contextlib
import hashlib
import io
import os
import re
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import weights  # noqa: E402

CONTENT = os.urandom(10_500)


class Server(BaseHTTPRequestHandler):
    asked = []
    drop_first = set()

    def do_GET(self):
        start, end = map(int, re.match(r"bytes=(\d+)-(\d+)", self.headers["Range"]).groups())
        Server.asked.append(start)
        body = CONTENT[start:end + 1]
        self.send_response(206)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if start in Server.drop_first:
            Server.drop_first.remove(start)
            body = body[:100]
        self.wfile.write(body)

    def log_message(self, *_):
        pass


class Fetching(unittest.TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Server)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = os.path.join(folder.name, "network.safetensors")
        Server.asked, Server.drop_first = [], set()
        for name, value in (("PIECE", 1000), ("TOTAL", len(CONTENT))):
            patch = mock.patch.object(weights, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        sleep = mock.patch.object(weights.time, "sleep")
        sleep.start()
        self.addCleanup(sleep.stop)

    def fetch(self, sha256=hashlib.sha256(CONTENT).hexdigest()):
        progress = weights.Progress()
        with contextlib.redirect_stdout(io.StringIO()):
            weights.fetch(weights.Weights(f"http://127.0.0.1:{self.server.server_port}/", len(CONTENT), sha256), self.path, progress)
        return progress

    def read(self):
        with open(self.path, "rb") as file:
            return file.read()

    def test_joins_the_pieces_in_order(self):
        self.assertEqual(self.fetch().received, len(CONTENT))
        self.assertEqual(self.read(), CONTENT)
        self.assertEqual(os.listdir(os.path.dirname(self.path)), ["network.safetensors"])

    def test_asks_again_for_a_piece_that_was_cut_off(self):
        Server.drop_first = {3000}
        self.assertEqual(self.fetch().received, len(CONTENT))
        self.assertEqual(self.read(), CONTENT)
        self.assertEqual(Server.asked.count(3000), 2)

    def test_carries_on_after_being_stopped(self):
        with open(f"{self.path}.part", "wb") as file:
            file.write(CONTENT[:2000].ljust(len(CONTENT), b"\0"))
        with open(f"{self.path}.pieces", "w") as file:
            file.write("0\n1000\n20")  # The last line was cut off, so that piece does not count.
        self.fetch()
        self.assertEqual(self.read(), CONTENT)
        self.assertEqual(min(Server.asked), 2000)

    def test_refuses_a_damaged_file(self):
        with self.assertRaisesRegex(RuntimeError, "damaged"):
            self.fetch(sha256="0" * 64)
        self.assertEqual(os.listdir(os.path.dirname(self.path)), [])

    def test_leaves_a_finished_file_alone(self):
        self.fetch()
        Server.asked.clear()
        self.fetch()
        self.assertEqual(Server.asked, [])


if __name__ == "__main__":
    unittest.main()
