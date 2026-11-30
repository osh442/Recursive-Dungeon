"""Локален сървър за проекта БЕЗ кеширане (иначе браузърът пази старите JS модули).

Изпълнение:  python tools/serve.py   ->  отвори http://localhost:8765
"""
import functools
import http.server
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = 8765


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as server:
        print(f"Recursive Dungeon: http://localhost:{PORT}")
        server.serve_forever()
