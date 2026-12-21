"""Content-addressed, single-job media builds. No writes under published media/."""
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

from encode_v3 import encode, metadata
from check_media import check

WORK = Path(".video")


def parts(v):
    return (*v["levels"], "preview", "cover")


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def read(path, default=None):
    return json.loads(path.read_text("utf-8-sig")) if path.exists() else default


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2)+"\n", "utf8", newline="\n")
    tmp.replace(path)


def sha(path):
    with path.open("rb") as fp:
        return hashlib.file_digest(fp, "sha256").hexdigest()


def key(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()


def safe(name):
    require(re.fullmatch(r"[a-z0-9][a-z0-9_-]*", name), f"Invalid ID {name}")
    require(not re.fullmatch(r"(?:aux|con|prn|nul|com[1-9]|lpt[1-9])", name), "Reserved ID")
    return name


def public(name):
    path = Path(name.split("?")[0])
    require(not path.is_absolute() and ":" not in name and "\\" not in name and
            all(not part.startswith(".") for part in path.parts) and
            path.resolve().is_relative_to(Path.cwd()), f"Unsafe asset {name}")
    return path


def source(v, required=False):
    name = v["source"]
    path = Path(name)
    require(path.suffix.lower() == ".mp4" and not path.anchor and ":" not in name and
            ".." not in path.parts and path.resolve().is_relative_to(Path.cwd()) and path.is_file(),
            f"Expected project-relative MP4: {name}")
    relative = path.resolve().relative_to(Path.cwd())
    require(not any(p.startswith(".") for p in relative.parts) and relative.parts[0].lower() != "dist",
            "Keep source videos outside generated and hidden directories")
    if required:
        require(sha(path) == v["sha256"], f"Source changed during build: {path}")
    return path.resolve()


def config():
    data = read(Path("videos.json"))
    require(data and isinstance(data.get("films"), list) and data["films"], "Add at least one MP4")
    data.setdefault("title", "My Video Gallery")
    data.setdefault("worker_chunk_mib", 4)
    data["format"], data["segment"] = "h264-aac-ts", 2
    data["ffmpeg"] = [subprocess.check_output([tool, "-version"]).splitlines()[0].decode("utf8", "replace")
                      for tool in ("ffmpeg", "ffprobe")]
    seen = set()
    signatures = []
    for v in data["films"]:
        name = safe(v["id"])
        require(name not in seen, f"Duplicate film ID: {name}")
        seen.add(name)
        path = source(v)
        v.update(metadata(path), sha256=sha(path), mp4=f"videos/{name}.mp4")
        v.setdefault("title", path.stem)
        v.setdefault("chapters", [])
        v.setdefault("cover_at", 0)
        require(type(v["cover_at"]) in (int, float) and isinstance(v["chapters"], list),
                f"Invalid cover or chapter list: {name}")
        for item in [*v["chapters"], v["cover_at"]]:
            at = item["time"] if isinstance(item, dict) else item
            require(type(at) in (int, float) and 0 <= at < v["duration"], f"Invalid time: {name}")
        signatures.append([name, [fingerprint(data, v, part) for part in parts(v)]])
    data["release"] = "abr-" + key(signatures)[:16]
    for v in data["films"]:
        base = f"media/{data['release']}/{v['id']}"
        v["poster"] = f"{base}/cover.jpg"
        v["poster_s"] = f"{base}/cover_s.webp"
        v["poster_hd"] = f"{base}/cover_hd.webp"
    return data


def fingerprint(data, v, part):
    settings = {k:v[k] for k in ("sha256","fps","duration","width","height")}
    settings["part"] = part
    settings["setting"] = (v["levels"].get(part) if part.isdigit() else
                           v["step"] if part=="preview" else v["cover_at"])
    script = Path(__file__).with_name("encode_v3.py").read_text("utf8")
    return key([settings, data["format"], data["segment"], data["ffmpeg"],script])


def inventory(folder, part):
    if part.isdigit():
        paths = sorted(folder.glob(part+"-*.ts")) + [folder/(part+".m3u8")]
        master = (folder/"index.m3u8").read_text("utf8").splitlines()
        tag = master[master.index(part+".m3u8")-1]
        require(len(paths)>1 and tag.startswith("#EXT-X-STREAM-INF:"), part)
    elif part == "cover":
        paths, tag = [folder/"cover.jpg", folder/"cover_s.webp", folder/"cover_hd.webp"], ""
    else:
        paths, tag = [folder/(part+".jpg")], ""
    return key([tag, [(p.name,sha(p)) for p in paths]])


def resolve(data, v, part):
    sig = fingerprint(data,v,part)
    cached = WORK/"cache"/sig
    if cached.is_dir():
        digest = read(cached/"digest.json")
        require(digest == inventory(cached,part), f"Bad cache {cached}")
        return cached
    return None


def plan(args, build=False):
    data = config()
    require(not args.film or args.film in {v["id"] for v in data["films"]}, "Unknown film")
    for v in data["films"]:
        if args.film and v["id"] != args.film:
            continue
        src = source(v)
        require(not args.part or args.part in parts(v), f"Unavailable part for {v['id']}")
        for part in ([args.part] if args.part else parts(v)):
            current = resolve(data,v,part)
            todo = not current or args.force
            print(v["id"],part,"BUILD" if todo else "REUSE", "source verified")
            if not (build and todo and not args.dry_run):
                continue
            require(shutil.disk_usage(".").free > 16*1024**2 + v["duration"]*max(v["levels"].values())*160,
                    "Insufficient temporary space")
            cache = WORK/"cache"
            cache.mkdir(parents=True, exist_ok=True)
            dest = cache/fingerprint(data,v,part)
            with tempfile.TemporaryDirectory(dir=cache) as tmp:
                result = Path(tmp)/"result"
                encode(result, src, v, part)
                source(v, required=True)
                checksum = inventory(result,part)
                write(result/"digest.json",checksum)
                if dest.exists():
                    require(inventory(dest,part)==checksum,"Non-reproducible output. Change build configuration.")
                else:
                    result.rename(dest)


def assemble(data,v,root):
    folder = root/"media"/data["release"]/v["id"]
    folder.mkdir(parents=True)
    tags = ["#EXTM3U","#EXT-X-VERSION:6"]
    for part in parts(v):
        src = resolve(data,v,part)
        require(src, f"Run build for {v['id']} {part}")
        if part.isdigit():
            master = (src/"index.m3u8").read_text("utf8").splitlines()
            name = part+".m3u8"
            tags.extend([master[master.index(name)-1],name,""])
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(6) as pool:
                list(pool.map(lambda f:shutil.copyfile(f,folder/f.name),[src/name,*src.glob(part+"-*.ts")]))
        elif part == "cover":
            for fname, key_name in (("cover.jpg", "poster"), ("cover_s.webp", "poster_s"), ("cover_hd.webp", "poster_hd")):
                target = folder/fname
                shutil.copyfile(src/fname, target)
                v[key_name] = target.relative_to(root).as_posix()
        else:
            target = folder/(part+".jpg")
            shutil.copyfile(src/target.name,target)
    (folder/"index.m3u8").write_bytes("\n".join(tags).encode())
    check(folder,v)
    mp4 = public(v["mp4"])
    (root/mp4).parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(source(v),root/mp4)
    require(sha(root/mp4)==v["sha256"], f"Fallback changed: {mp4}")
