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

### 播放器交互与抽屉集成约束（回归记忆）

改动 `web/src/components/PlayerSheet.tsx` 或 `web/src/styles/app.css` 后，需额外在真实 Chrome（桌面 + 移动 UA）确认以下交互：
- **跨 React 树点击保护**：常驻 `.player` / `<video>` 节点从隐藏 `.player-pool` 移入 Vaul `<Drawer.Content>` 后，React 事件仍沿原始 Fiber 树冒泡；必须在 `onPointerDownOutside` 与 `onInteractOutside` 中基于 DOM 包含关系（`dialogRef.current?.contains(target)`）和 `document.fullscreenElement` 拦截误关闭，否则点击画面暂停或点击全屏按钮会被 Radix `DismissableLayer` 误判为弹窗外点击直接关闭抽屉；`onEscapeKeyDown` 在全屏态下同样需放行浏览器先退出全屏。
- **控制条自动隐藏**：Artplayer 保持 `miniProgressBar: false`，且不要对 `.art-video-player .art-bottom` 使用 `!important` 覆盖 `background` 或 `padding`（应通过 `--art-padding` / `--art-bottom-height` 等 CSS 变量定制），确保静置约 3–4 秒后 `.art-bottom` 完整淡出至 `opacity: 0`。
- **关键交互验收**：桌面点击画面暂停/恢复、静置后底部进度条彻底隐藏、原生全屏进出不关抽屉、点外部遮罩可正常关闭；移动端（Android/iOS UA）点击画面唤起控制条不误关抽屉，暂停与全屏正常。

## 发布诊断

HTTP 探针可检查 Pages、Workers 或静态服务器。以同版本的 Pages 导出目录为源文件依据，Workers 的分块 MP4 也按完整 MP4 的对应字节校验。

```sh
uv run scripts/range_probe.py https://example.org/gallery/ --root dist/pages
uv run scripts/bench.py http://127.0.0.1:8765/ --profile slow
uv run scripts/quality.py reference.mp4 encoded.ts --start 10 --encoded-start 0 --duration 2
```

HTTP 探针默认校验首页和 MP4 Range，也可传入播放列表、分片等相对路径。Chromium 基准输出 JSONL，包含首帧时长、画质切换、卡顿和跳转耗时。VMAF 需要带 `libvmaf` 的 FFmpeg，并使用源一致、逐帧对齐的片段。
