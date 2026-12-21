# Quick start

[中文](/QUICKSTART.md) · English

Use Python 3.11+, uv and a recent FFmpeg build with libx264 and ffprobe on PATH. Development used FFmpeg 9.0.2. From the project root run

```sh
uv run scripts/video.py init
uv run scripts/sample.py
uv run scripts/video.py add videos/demo.mp4
uv run scripts/video.py build
uv run scripts/video.py preview
```

Open [the local gallery](http://127.0.0.1:8765/) over HTTP. Stop with Ctrl+C. The sample generator creates two 12-second clips and skips existing files. For your own gallery, skip sample.py, put your MP4 files under videos/ and register each path with add.

```sh
uv run scripts/video.py add "videos/竖屏 静音.mp4" --id portrait --title "Silent portrait"
uv run scripts/video.py build
```
