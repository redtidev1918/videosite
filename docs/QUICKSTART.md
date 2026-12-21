# 快速开始

中文 · [English](/en/QUICKSTART.md)

准备 Python 3.11+、uv、带 libx264 的 FFmpeg 和 ffprobe，确保命令在 PATH 中。开发时使用 FFmpeg 9.0.2。在工程根目录运行以下命令。

```sh
uv run scripts/video.py init
uv run scripts/sample.py
uv run scripts/video.py add videos/demo.mp4
uv run scripts/video.py build
uv run scripts/video.py preview
```

打开 [本地预览](http://127.0.0.1:8765/)，按 Ctrl+C 停止。请通过 HTTP 访问，直接双击 HTML 会影响 HLS 请求。示例脚本仅在文件缺失时生成两条 12 秒测试片。使用自己的素材时，跳过 sample.py，把 MP4 放进 videos/ 并用实际路径执行 add。

```sh
uv run scripts/video.py add "videos/竖屏 静音.mp4" --id portrait --title "竖屏 · 静音"
uv run scripts/video.py build
```
