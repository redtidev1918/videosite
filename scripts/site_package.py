"""Explicit static assets only. Archive each checked package before local activation."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor

from gallery import render
from media_build import WORK, assemble, config, key, public, read, require, safe, sha, write

DIST = Path("dist")
ARCHIVE = WORK/"releases"
WEB_DIR = Path("web")
WEB_DIST = WEB_DIR/"dist"


def ui_sources():
    paths = [WEB_DIR/"package.json", WEB_DIR/"vite.config.ts", WEB_DIR/"tsconfig.json"]
    src_dir = WEB_DIR/"src"
    if src_dir.is_dir():
        paths.extend(p for p in src_dir.rglob("*") if p.is_file())
    return [p for p in paths if p.is_file()]


def ensure_ui_built(force=False):
    """Build web/ via Vite if missing or stale."""
    entries = [WEB_DIST/"app.js", WEB_DIST/"app.css", WEB_DIST/"sw.js"]
    stale = force or not all(p.is_file() for p in entries)
    if not stale:
        built_at = min(p.stat().st_mtime for p in entries)
        stale = any(src.stat().st_mtime > built_at for src in ui_sources())
    if not stale:
        return
    require((WEB_DIR/"node_modules").is_dir(),
            "Install frontend dependencies first: cd web && npm install")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    require(npm, "Install Node.js with npm to build web/")
    print("Building web/ UI via Vite...", flush=True)
    subprocess.run([npm, "run", "build"], cwd=WEB_DIR, check=True)
    require(all(p.is_file() for p in entries), "Vite build did not produce app.js, app.css and sw.js")


def copy_ui_assets(pages):
    """Copy Vite output into media/app/ and root-scoped Workbox SW files into pages/."""
    app_dest = pages/"media/app"
    app_dest.mkdir(parents=True, exist_ok=True)
    for src in sorted(WEB_DIST.rglob("*")):
        if not src.is_file():
            continue
        rel = src.relative_to(WEB_DIST)
        # Keep sw.js and workbox-*.js at site root so SW scope covers the whole gallery (including /subpath/).
        if len(rel.parts) == 1 and (rel.name == "sw.js" or re.fullmatch(r"workbox-[a-zA-Z0-9_-]+\.js", rel.name)):
            shutil.copyfile(src, pages/rel.name)
        else:
            dest = app_dest/rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dest)


def files(root):
    paths = [p for p in sorted(root.rglob("*")) if p.is_file()]
    with ThreadPoolExecutor(6) as pool:
        return dict(zip((p.relative_to(root).as_posix() for p in paths),pool.map(sha,paths)))


def duplicate(src,dest,skip_mp4=False):
    paths = [p.relative_to(src) for p in src.rglob("*") if p.is_file() and not (skip_mp4 and p.suffix==".mp4")]
    for folder in {p.parent for p in paths}:
        (dest/folder).mkdir(parents=True,exist_ok=True)
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda p:shutil.copyfile(src/p,dest/p),paths))


def size(root):
    return sum(p.stat().st_size for p in root.rglob("*") if p.is_file())


def limits(root, target):
    items = [p for p in root.rglob("*") if p.is_file()]
    sizes = [p.stat().st_size for p in items]
    total = sum(sizes)
    level = "HIGH" if total >= 900_000_000 else "WARN" if total >= 800_000_000 else "OK"
    print(target, total, "bytes", len(items), "files", "largest",max(sizes),level)
    if target=="pages":
        require(total<=1_000_000_000,"Pages exceeds 1 GB")
    else:
        require(max(sizes)<=25*1024**2 and len(items)<=20000,"Workers asset limit exceeded")


def inspect():
    print("Local release",validate_dist())
    for t in ["pages","workers"]:
        if (DIST/t).is_dir():
            limits(DIST/t,t)
    print("MP4 blocks",size(DIST/"workers/mp4-parts"))


def worker(stage,data,chunk_size=4*1024**2):
    name = data.get("worker_name", "videosite")
    require(re.fullmatch(r"[a-z][a-z0-9-]{0,62}",name), "Invalid worker_name")
    root = stage/"workers"
    movies = {}
    for v in data["films"]:
        path = public(v["mp4"])
        file = stage/"pages"/path
        digest = sha(file)
        movies["/"+path.as_posix()] = {"size":file.stat().st_size,"sha256":digest,"chunkSize":chunk_size}
        folder = root/"mp4-parts"/digest
        folder.mkdir(parents=True,exist_ok=True)
        with file.open("rb") as fp:
            i=0
            while chunk := fp.read(chunk_size):
                (folder/f"{i}.bin").write_bytes(chunk)
                i+=1
    write(stage/"movies.json",movies)
    shutil.copyfile("cloudflare/range.js",stage/"range.js")
    write(stage/"wrangler.jsonc",{
        "name":name,"main":"./range.js","compatibility_date":"2026-12-16",
        "assets":{"directory":"./workers","binding":"ASSETS","run_worker_first":["/videos/*"]}})
    headers = Path("_headers").read_text("utf8")
    pattern = "/media/"+data["release"]+"/*"
    if pattern not in headers:
        headers += "\n"+pattern+"\n  Cache-Control: public, max-age=31536000, immutable\n"
    (root/"_headers").write_text(headers + """
/index.html
  Cache-Control: public, max-age=0, must-revalidate
/mp4-parts/*
  Cache-Control: public, max-age=31536000, immutable
""","utf8")


def validate_dist():
    marker=read(DIST/".release.json")
    require(marker and (ARCHIVE/safe(marker)/"manifest.json").is_file(),"Unmanaged dist")
    actual=files(DIST)
    actual.pop(".release.json")
    require(key(actual)[:16]==marker and actual==read(ARCHIVE/marker/"manifest.json"),
            "dist changed, move aside first")
    return marker


def recover():
    # The backup survives process termination between the two directory renames.
    backup=WORK/"switch-backup"
    if backup.exists():
        if not DIST.exists():
            backup.rename(DIST)
        else:
            validate_dist()
            marker=read(backup/".release.json")
            listing=files(backup)
            listing.pop(".release.json",None)
            require(marker and key(listing)[:16]==marker and
                    listing==read(ARCHIVE/safe(marker)/"manifest.json"),"Unmanaged backup")
            shutil.rmtree(backup)


def switch(new):
    old=WORK/"switch-backup"
    if DIST.exists():
        validate_dist()
        DIST.rename(old)
    try:
        new.rename(DIST)
    except BaseException:
        if old.exists() and not DIST.exists():
            old.rename(DIST)
        raise
    if old.exists():
        shutil.rmtree(old)


def activate(release):
    archive=ARCHIVE/safe(release)
    manifest=read(archive/"manifest.json")
    require(manifest and manifest==files(archive/"bundle") and key(manifest)[:16]==release,
            "Invalid archive")
    recover()
    if DIST.exists() and validate_dist()==release:
        print("Already active",release)
        return
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        new=Path(tmp)/"dist"
        duplicate(archive/"bundle",new)
        require(files(new)==manifest,"Restore failed")
        write(new/".release.json",release)
        switch(new)
    print("Local release",release)


def retain_hls(pages, release_ids):
    """Keep selected published media trees available to older open pages."""
    require(isinstance(release_ids, list), "retain_hls_from must be a list of release IDs")
    for release in release_ids:
        require(isinstance(release, str) and re.fullmatch(r"[0-9a-f]{16}", release),
                "Invalid retained release ID")
        archive = ARCHIVE/release
        manifest = read(archive/"manifest.json")
        require(manifest and key(manifest)[:16]==release, f"Missing or invalid archive: {release}")
        media = {name: digest for name, digest in manifest.items()
                 if name.startswith("pages/media/abr-")}
        require(media, f"No HLS assets in archive: {release}")
        for name, digest in media.items():
            path = public(name)
            source = archive/"bundle"/path
            require(source.is_file() and sha(source)==digest, f"Invalid retained asset: {name}")
            dest = pages/path.relative_to("pages")
            if dest.exists():
                require(sha(dest)==digest, f"Conflicting retained asset: {name}")
            else:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, dest)


def package(verify=False):
    ensure_ui_built()
    data=config()
    WORK.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        stage=Path(tmp)/"bundle"
        pages=stage/"pages"
        pages.mkdir(parents=True)
        copy_ui_assets(pages)
        for v in data["films"]:
            assemble(data,v,pages)
        retain_hls(pages, data.get("retain_hls_from", []))
        html = render(data, pages)
        for asset in ("media/app/app.js", "media/app/app.css"):
            html = html.replace(f'"{asset}"', f'"{asset}?v={sha(pages/asset)[:12]}"')
        (pages/"index.html").write_text(html,"utf8",newline="\n")
        title = str(data.get("title", "Video Gallery"))
        write(pages/"manifest.webmanifest", {
            "name": title,
            "short_name": title[:24],
            "start_url": "./",
            "scope": "./",
            "display": "standalone",
            "background_color": "#f5f6f8",
            "theme_color": "#f5f6f8"
        })
        duplicate(pages,stage/"workers",skip_mp4=True)
        chunk=data.get("worker_chunk_mib",4)
        require(type(chunk) is int and chunk in (1,2,4,8),"Invalid worker_chunk_mib")
        worker(stage,data,chunk*1024**2)
        (pages/".nojekyll").touch()
        for t in ("pages","workers"):
            limits(stage/t,t)
        if verify:
            return
        listing=files(stage)
        release=key(listing)[:16]
        archive=ARCHIVE/release
        immutable = {k:v for k,v in listing.items() if k.startswith("pages/media/"+data["release"]+"/")}
        for existing in ARCHIVE.glob("*/manifest.json"):
            old=read(existing)
            for path in immutable.keys() & old.keys():
                require(immutable[path]==old[path],"Change release ID: "+path)
        if not archive.exists():
            write(Path(tmp)/"manifest.json",listing)
            archive.parent.mkdir(exist_ok=True,parents=True)
            Path(tmp).rename(archive)
        print("Archived",release)
    activate(release)
    return release
