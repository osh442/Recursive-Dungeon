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


class Server(http.server.ThreadingHTTPServer):
    # На Windows SO_REUSEADDR позволява втори сървър да се закачи към същия порт:
    # старият процес продължава да отговаря и новият "не зарежда". Изключваме го,
    # за да получим ясна грешка, ако портът е зает.
    allow_reuse_address = False


if __name__ == "__main__":
    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    try:
        server = Server(("127.0.0.1", PORT), handler)
    except OSError as error:
        raise SystemExit(
            f"Портът {PORT} е зает ({error}). Спри стария сървър "
            f"(PowerShell: Stop-Process -Name python) и опитай пак."
        )
    with server:
        print(f"Recursive Dungeon: http://localhost:{PORT}")
        server.serve_forever()
