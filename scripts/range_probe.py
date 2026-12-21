"""Verify deployed assets against a static export and emit JSONL results."""
import argparse
import hashlib
import json
from pathlib import Path
import time
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen


def probe(base, root, relative, origin=None):
    source = (root / relative).resolve()
    if not source.is_relative_to(root) or not source.is_file():
        raise ValueError(f"Asset is outside the export or missing: {relative}")
    mp4 = source.suffix.lower() == ".mp4"
    size = source.stat().st_size
    url = base.rstrip("/") + "/" + quote(source.relative_to(root).as_posix(), safe="/")
    headers = {"Accept-Encoding": "identity"}
    if origin:
        headers["Origin"] = origin
    if mp4:
        if not size:
            raise ValueError("Empty MP4")
        start = min(1000, size - 1)
        stop = min(start + 1024, size) - 1
        headers["Range"] = f"bytes={start}-{stop}"
    with source.open("rb") as local:
        if mp4:
            local.seek(start)
            expected = hashlib.sha256(local.read(stop - start + 1)).hexdigest()
        else:
            expected = hashlib.file_digest(local, "sha256").hexdigest()
    started = time.perf_counter()
    with urlopen(Request(url, headers=headers), timeout=20) as response:
        header_ms = round((time.perf_counter() - started) * 1000, 2)
        content_range = response.headers.get("Content-Range")
        limit = stop - start + 1 if mp4 else size
        digest = hashlib.sha256()
        length = 0
        while length <= limit and (chunk := response.read(min(65536, limit + 1 - length))):
            length += len(chunk)
            digest.update(chunk)
        passed = (response.status == (206 if mp4 else 200) and length == limit
                  and digest.hexdigest() == expected
                  and (not mp4 or content_range == f"bytes {start}-{stop}/{size}"))
        return dict(url=url, passed=passed, status=response.status, bytes=length,
                    header_ms=header_ms, content_range=content_range,
                    cache=response.headers.get("Cache-Control"), etag=response.headers.get("ETag"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base")
    parser.add_argument("--root", type=Path, default=Path("dist/pages"))
    parser.add_argument("--origin")
    parser.add_argument("assets", nargs="*")
    args = parser.parse_intermixed_args()
    base = urlsplit(args.base)
    if base.scheme not in ("http", "https") or not base.hostname or base.query or base.fragment or base.username:
        parser.error("Expected an HTTP(S) deployment base URL")
    root = args.root.resolve()
    assets = args.assets or ["index.html", *sorted(
        p.relative_to(root).as_posix() for p in root.glob("videos/*.mp4"))]
    ok = True
    for relative in assets:
        try:
            result = probe(args.base, root, relative, args.origin)
        except (ValueError, OSError) as exc:
            result = dict(asset=relative, passed=False, error=str(exc))
        print(json.dumps(result, ensure_ascii=True), flush=True)
        ok &= result["passed"]
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
