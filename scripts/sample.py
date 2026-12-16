"""Create two short, synthetic MP4s locally. Never overwrite a user's video."""
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1] / "videos"
root.mkdir(exist_ok=True)
for name, size, sound in [("demo.mp4", "1280x720", True), ("竖屏 静音.mp4", "240x426", False)]:
    path = root / name
    if path.exists():
        print("Keep", name)
        continue
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        output = Path(tmp) / "sample.mp4"
        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
               "-f", "lavfi", "-i", f"testsrc2=size={size}:rate=25:duration=12"]
        if sound:
            cmd += ["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=12",
                    "-c:a", "aac", "-b:a", "96k"]
        subprocess.run(cmd + ["-c:v", "libx264", "-preset", "veryfast", "-crf", "17",
                              "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)], check=True)
        if not path.exists():
            output.rename(path)
            print(name, path.stat().st_size, "bytes")
