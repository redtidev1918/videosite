# 验证与诊断

中文 · [English](/en/VERIFICATION.md)

## 本地回归

用上述两条样片构建后，保持预览运行，在另一终端执行。使用已安装的 Chrome，或先运行 `uv run playwright install chromium` 后省略 chrome 参数。

```sh
uv run scripts/test_release.py
uv run scripts/test_routes.py
uv run scripts/check_playback.py chrome
# 另启 preview --workers 后执行
uv run scripts/check_range.py http://127.0.0.1:8787/ 4
```

浏览器脚本通过 SITE_URL 指定其他预览地址，包含路径末尾的斜杠。测试覆盖切档、拖动、预览图、章节、进度恢复和故障回退。仅在大于一个分块的样片上验证跨块读取。

## 发布诊断

HTTP 探针可检查 Pages、Workers 或静态服务器。以同版本的 Pages 导出目录为源文件依据，Workers 的分块 MP4 也按完整 MP4 的对应字节校验。

```sh
uv run scripts/range_probe.py https://example.org/gallery/ --root dist/pages
uv run scripts/bench.py http://127.0.0.1:8765/ --profile slow
uv run scripts/quality.py reference.mp4 encoded.ts --start 10 --encoded-start 0 --duration 2
```

HTTP 探针默认校验首页和 MP4 Range，也可传入播放列表、分片等相对路径。Chromium 基准输出 JSONL，包含首帧时长、画质切换、卡顿和跳转耗时。VMAF 需要带 `libvmaf` 的 FFmpeg，并使用源一致、逐帧对齐的片段。
