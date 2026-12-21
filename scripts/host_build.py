"""Export one verified site from dist without private source files or re-encoding."""
import argparse
from pathlib import Path
import shutil
import tempfile

from media_build import WORK, read, require, write
from site_package import ARCHIVE, DIST, duplicate, files, limits, validate_dist


def verify_export(dest):
    """Verify a copied export using its bundled lock, without the local archive."""
    lock = read(dest/"host-lock.json")
    require(isinstance(lock, dict) and isinstance(lock.get("files"), dict),
            "Missing or invalid host-lock.json")
    actual = files(dest)
    actual.pop("host-lock.json", None)
    require(actual==lock["files"], "Export differs from host lock")
    print("Verified export", lock["release"], dest)


def export(target):
    require(target in ("pages","workers"),"Unknown host")
    release = validate_dist()
    manifest = read(ARCHIVE/release/"manifest.json")
    extras = ("range.js","movies.json","wrangler.jsonc") if target=="workers" else ()
    expected = {k:v for k,v in manifest.items() if k.startswith(target+"/") or k in extras}
    host = WORK/"host"
    host.mkdir(parents=True,exist_ok=True)
    dest = host/target
    lock = {"release":release,"files":expected}
    if dest.exists():
        actual = files(dest)
        actual.pop("host-lock.json",None)
        require(actual==expected and read(dest/"host-lock.json")==lock,
                f"Move the existing {dest} aside before exporting a different version")
    else:
        with tempfile.TemporaryDirectory(dir=host) as tmp:
            stage = Path(tmp)/"bundle"
            duplicate(DIST/target,stage/target)
            for name in extras:
                shutil.copyfile(DIST/name,stage/name)
            require(files(stage)==expected,"Export differs from verified release")
            write(stage/"host-lock.json",lock)
            stage.rename(dest)
    limits(dest/target,target)
    print("Export",release,dest/target)
    if extras:
        print("Worker config",dest/"wrangler.jsonc")


if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", nargs="?", choices=("pages", "workers"))
    parser.add_argument("--verify", type=Path, metavar="BUNDLE")
    args = parser.parse_args()
    if bool(args.target) == bool(args.verify):
        parser.error("Provide one target or --verify BUNDLE")
    if args.verify:
        verify_export(args.verify)
    else:
        export(args.target)
