#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
"""Static development server for the ttfx web site.

Serves web/site on 127.0.0.1 with correct WebAssembly/JS MIME types, no-store
caching and nosniff. Stdlib only; no build step.

Usage:
    python3 tools/web/serve.py [PORT]      # default port 8080
    python3 tools/web/serve.py --port 9000
"""

from __future__ import annotations

import argparse
import http.server
import sys
from functools import partial
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "web" / "site"


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
        ".png": "image/png",
        ".ttfx": "application/octet-stream",
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    def log_message(self, fmt: str, *args) -> None:  # quieter, single-line logs
        sys.stderr.write("[ttfx-web] %s - %s\n" % (self.address_string(), fmt % args))

    def _extensionless_redirect(self) -> bool:
        parts = urlsplit(self.path)
        path = parts.path
        if path in ("/", "") or "." in Path(path).name:
            return False
        candidate = SITE / path.lstrip("/")
        if candidate.exists() or not candidate.with_name(candidate.name + ".html").exists():
            return False
        target = path + ".html"
        if parts.query:
            target += "?" + parts.query
        self.send_response(302)
        self.send_header("Location", target)
        self.end_headers()
        return True

    def do_GET(self) -> None:
        if self._extensionless_redirect():
            return
        super().do_GET()

    def do_HEAD(self) -> None:
        if self._extensionless_redirect():
            return
        super().do_HEAD()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Serve web/site for ttfx (static, no cache).")
    parser.add_argument("port", nargs="?", type=int, default=None, help="port on 127.0.0.1 (default 8080)")
    parser.add_argument("--port", dest="port_opt", type=int, default=None, help="port on 127.0.0.1 (default 8080)")
    args = parser.parse_args(argv)
    port = args.port_opt if args.port_opt is not None else (args.port if args.port is not None else 8080)
    if not (1 <= port <= 65535):
        parser.error("port must be in 1..65535")
    if not (SITE / "index.html").is_file():
        sys.stderr.write(f"error: site directory not found: {SITE}\n")
        return 1
    handler = partial(Handler, directory=str(SITE))
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    sys.stdout.write(f"ttfx web: http://127.0.0.1:{port}/  (serving {SITE})\n")
    sys.stdout.write("routes: /  /play.html  /embed.html  /effect.html?id=<effect>\n")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        sys.stdout.write("\nstopped\n")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
