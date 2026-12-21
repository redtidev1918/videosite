"""Local static video builds. No network deployment."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "videos.json"


def save(data):
    # Replace only the config. Never reuse a user's .tmp filename.
    with tempfile.NamedTemporaryFile("w", encoding="utf8", dir=ROOT, delete=False) as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    Path(f.name).replace(CONFIG)


def init():
    Path("videos").mkdir(exist_ok=True)
    try:
        with CONFIG.open("x", encoding="utf8") as f:
            json.dump({"title": "My Video Gallery", "worker_chunk_mib": 4, "films": []}, f, indent=2)
            f.write("\n")
        print("Created videos.json")
    except FileExistsError:
        print("Keeping videos.json")


def add(args):
    from check_media import is_faststart
    from media_build import safe, require

    path = args.source.resolve(strict=True)
    require(path.is_relative_to(ROOT) and path.is_file() and path.suffix.lower() == ".mp4",
            "Choose an MP4 inside this project, e.g. videos/demo.mp4")
    rel = path.relative_to(ROOT)
    require(not any(p.startswith(".") for p in rel.parts) and rel.parts[0].lower() != "dist",
            "Keep source videos outside generated and hidden directories")
    require(CONFIG.is_file() and not CONFIG.is_symlink(), "Run init first, use a local videos.json")
    if not is_faststart(path):
        if args.faststart:
            with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
                remux = Path(tmp) / path.name
                subprocess.run([
                    "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
                    "-i", str(path), "-c", "copy", "-movflags", "+faststart", str(remux)
                ], check=True)
                remux.replace(path)
            print("Remuxed faststart", rel.as_posix())
        else:
            print("Note:", rel.as_posix(), "has moov after mdat; pass --faststart to optimize MP4 seek")
    data = json.loads(CONFIG.read_text("utf-8-sig"))
    slug = re.sub("[^a-z0-9]+", "-", path.stem.lower()).strip("-")[:48]
    if not slug:
        slug = "video-" + hashlib.sha256(rel.as_posix().encode()).hexdigest()[:10]
    name = safe(args.id or slug)
    for film in data["films"]:
        if Path(film["source"]).resolve() == path:
            print("Already added", film["id"])
            return
        require(film["id"] != name, f"Duplicate ID {name}, specify --id")
    data["films"].append({"id": name, "title": args.title or path.stem, "source": rel.as_posix()})
    save(data)
    print("Added", name)


def run(args):
    print(">", subprocess.list2cmdline(list(map(str,args))), flush=True)
    subprocess.run(args, check=True)


def main():
    os.chdir(ROOT)
    if not __debug__:
        raise ValueError("Disable Python optimization for validation")
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(required=True, dest="cmd")
    commands.add_parser("init", help="create videos.json and videos/ if missing")
    p = commands.add_parser("add", help="register a project-local MP4")
    p.add_argument("source", type=Path)
    p.add_argument("--id")
    p.add_argument("--title")
    p.add_argument("--faststart", action="store_true", help="losslessly move moov before mdat if needed")
    for name in ("doctor", "verify", "package", "build-ui"):
        commands.add_parser(name)
    for name in ("plan", "build"):
        p = commands.add_parser(name)
        p.add_argument("--film")
        p.add_argument("--part", help="height, preview or cover")
        p.add_argument("--force", action="store_true")
        p.add_argument("--dry-run", action="store_true")
    p = commands.add_parser("preview", help="serve dist/pages or start local Wrangler")
    p.add_argument("--workers", action="store_true")
    p.add_argument("--port", type=int)
    p.add_argument("--prefix", default="/")
    commands.add_parser("rollback").add_argument("release")
    a = cli.parse_args()
    if a.cmd == "init":
        return init()
    if a.cmd == "add":
        return add(a)
    if a.cmd == "doctor":
        print("Python", sys.version.split()[0])
        for tool in ("ffmpeg", "ffprobe", "uv", "node", "npm", "npx"):
            print(tool, bool(shutil.which(tool)))
        print("web/node_modules", (ROOT / "web" / "node_modules").is_dir())
        for module in ("playwright", "RangeHTTPServer"):
            print(module, bool(importlib.util.find_spec(module)))
        return

    from media_build import plan, require
    from site_package import DIST, activate, ensure_ui_built, package, validate_dist

    if a.cmd == "build-ui":
        ensure_ui_built(force=True)
    elif a.cmd in ("plan", "build"):
        plan(a, a.cmd == "build")
        if a.cmd == "build" and not a.dry_run:
            package()
    elif a.cmd == "package":
        package()
    elif a.cmd == "verify":
        print("Verified release", validate_dist())
    elif a.cmd == "rollback":
        activate(a.release)
    elif a.cmd == "preview":
        validate_dist()
        port = a.port if a.port is not None else (8787 if a.workers else 8765)
        require(1 <= port <= 65535, "Invalid port")
        if a.workers:
            require(a.prefix == "/", "Workers serves the root path")
            npx = shutil.which("npx.cmd" if os.name == "nt" else "npx")
            require(npx, "Install Node with npx")
            # Keep Wrangler's generated state outside the verified dist tree.
            from media_build import WORK, read, write
            cfg = read(DIST / "wrangler.jsonc")
            cfg["main"] = (DIST / "range.js").resolve().as_posix()
            cfg["assets"]["directory"] = (DIST / "workers").resolve().as_posix()
            private = WORK / "cli" / "wrangler.jsonc"
            write(private, cfg)
            run([npx, "--yes", "wrangler@4.173.1", "dev", "--local", "--ip", "127.0.0.1",
                 "--port", str(port), "--config", private])
        else:
            run([sys.executable, "scripts/serve.py", "--port", str(port), "--prefix", a.prefix])


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (ValueError, OSError, KeyError, TypeError, subprocess.CalledProcessError) as error:
        sys.exit(f"videosite: {error}")
