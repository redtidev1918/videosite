"""Loopback preview of the active Pages export, optionally under a repository prefix."""
import argparse
from functools import partial
import http.server
from pathlib import Path
import re
from urllib.parse import urlsplit

from RangeHTTPServer import RangeRequestHandler


class Site(RangeRequestHandler):
    extensions_map = {**RangeRequestHandler.extensions_map,
                      ".js": "text/javascript; charset=utf-8",
                      ".mjs": "text/javascript; charset=utf-8",
                      ".css": "text/css; charset=utf-8",
                      ".ts": "video/mp2t", ".m3u8": "application/vnd.apple.mpegurl",
                      ".webp": "image/webp", ".webmanifest": "application/manifest+json"}

    def __init__(self, *args, prefix="/", **kwargs):
        self.prefix = prefix
        super().__init__(*args, **kwargs)

    def send_head(self):
        path = urlsplit(self.path).path
        if not path.startswith(self.prefix):
            self.send_error(404)
            return None
        path = path[len(self.prefix):] or "index.html"
        if (not re.fullmatch(r"[a-zA-Z0-9_./-]+", path)
                or any(p.startswith(".") or not p for p in path.split("/"))):
            self.send_error(404)
            return None
        self.path = "/" + path
        target = Path(self.translate_path(self.path))
        if not target.is_file() or not target.resolve().is_relative_to(Path(self.directory).resolve()):
            self.send_error(404)
            return None
        return super().send_head()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--prefix", default="/")
    parser.add_argument("--package", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    prefix = "/" + args.prefix.strip("/")
    if prefix != "/":
        prefix += "/"
    if not Path("dist/pages/index.html").is_file():
        parser.error("Run build before preview")
    handler = partial(Site, directory="dist/pages", prefix=prefix)
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"http://127.0.0.1:{server.server_port}{prefix}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
