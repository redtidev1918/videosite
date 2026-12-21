"""Measure VMAF for corresponding reference and encoded video excerpts."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("encoded", type=Path)
    parser.add_argument("--start", type=float, default=0)
    parser.add_argument("--encoded-start", type=float)
    parser.add_argument("--duration", type=float, default=2)
    args = parser.parse_args()
    encoded_start = args.start if args.encoded_start is None else args.encoded_start
    if not all(math.isfinite(x) and x >= 0 for x in (args.start, encoded_start, args.duration)) or not args.duration:
        parser.error("Offsets must be nonnegative and duration must be positive")
    try:
        filters = subprocess.check_output(["ffmpeg", "-hide_banner", "-filters"], text=True)
    except (OSError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"Cannot query FFmpeg filters: {exc}\n")
    if "libvmaf" not in filters:
        parser.exit(1, "This FFmpeg build does not include the libvmaf filter.\n")
    info = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height", "-of", "json", str(args.reference.resolve()),
    ]))
    reference = info["streams"][0]
    width, height = reference["width"], reference["height"]
    graph = (
        f"[0:v]scale={width}:{height}:flags=bicubic,setsar=1,settb=AVTB,setpts=PTS-STARTPTS[dist];"
        "[1:v]setsar=1,settb=AVTB,setpts=PTS-STARTPTS[ref];"
        "[dist][ref]libvmaf=shortest=1:log_fmt=json:log_path=score.json"
    )
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run([
            "ffmpeg", "-v", "error",
            "-ss", str(encoded_start), "-t", str(args.duration), "-i", str(args.encoded.resolve()),
            "-ss", str(args.start), "-t", str(args.duration), "-i", str(args.reference.resolve()),
            "-filter_complex", graph, "-an", "-f", "null", "-",
        ], cwd=folder, check=True)
        report = json.loads((Path(folder)/"score.json").read_text("utf8"))
    print(json.dumps(dict(frames=len(report["frames"]), reference_start=args.start,
                          encoded_start=encoded_start, duration=args.duration,
                          vmaf=report["pooled_metrics"]["vmaf"]["mean"])))


if __name__ == "__main__":
    main()
