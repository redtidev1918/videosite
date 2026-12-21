# videosite

中文 · [English](README.en.md)

用本地 MP4 生成静态视频画廊。FFmpeg 生成双档 WebP 封面、悬停预览雪碧图和 HLS；前端采用 `web/`（Vite + React + Tailwind v4 + Konsta UI 5 + Vaul + Swiper 14 + Artplayer 5 + 按需懒加载 `hls.js` + Workbox PWA），无需数据库或常驻 Python 服务。

访问[在线文档](https://redtidev1918.github.io/videosite/)。

## 第一次运行

准备 Python 3.11+、uv、Node.js 20+（用于构建 `web/` 前端静态资源）、带 libx264 与 libwebp 的 FFmpeg 和 ffprobe，确保命令在 PATH 中。开发时使用 FFmpeg 9.0.2。在工程根目录运行以下命令。

```sh
cd web && npm install && cd ..
uv run scripts/video.py init
uv run scripts/sample.py
uv run scripts/video.py add videos/demo.mp4 --faststart
uv run scripts/video.py build
uv run scripts/video.py preview
```

打开 [本地预览](http://127.0.0.1:8765/)，按 Ctrl+C 停止。请通过 HTTP 访问，直接双击 HTML 会影响 HLS 请求。示例脚本仅在文件缺失时生成两条 12 秒测试片。使用自己的素材时，跳过 sample.py，把 MP4 放进 videos/ 并用实际路径执行 add。

```sh
uv run scripts/video.py add "videos/竖屏 静音.mp4" --id portrait --title "竖屏 · 静音"
uv run scripts/video.py build
```

## 修改内容

[最小配置](videos.example.json)可以直接用作 videos.json。init 保留已有配置，add 注册工程内的文件。重复添加同一路径会跳过，标题和顺序可以直接编辑。ID 使用小写字母、数字、短横线或下划线，以字母或数字开头，需唯一并避开 Windows 设备名。

- 为单个视频增加 `"chapters": [3, {"time": 8, "title": "细节"}]` 可生成章节按钮，单位为秒。用 `"cover_at": 2` 指定封面时间。
- 设置顶层 `routes`，让首页和播放器显示线路菜单。每站使用相同的影片 ID 和线路配置。仅含数字序号的旧链接仍按原顺序定位，播放器切换时保留视频、进度及暂停状态。当前站按来源和路径识别，不会列为目标。也可单独使用旧版 `backup_url`。

```json
{"routes": [
  {"name": "Primary", "url": "https://example.org/gallery/"},
  {"name": "CDN", "url": "https://cdn.example.org/"},
  {"name": "Mirror", "url": "https://mirror.example.org/"}
]}
```

- `worker_name` 默认为 videosite，`worker_chunk_mib` 可选 1、2、4、8，默认 4。
- 工具探测视频信息，按高度保留不超过原片的 720p、540p、480p。更小的视频生成单档，奇数高度向下取偶数。支持静音、竖屏和多视频。自动档根据网络和窗口选择清晰度。可手动切档、调倍速和恢复进度。播放器内使用 K 暂停或继续，方向键跳转，M 静音，F 全屏，Esc 关闭。
- 顶层设置 `"collections": {"showcase": "作品展示"}`，影片设置 `"collection": "showcase"` 即可分组。访问 `#showcase` 直达该分组。访问 `?video=demo&t=3&paused=1#showcase` 打开指定视频并暂停在第 3 秒。
- 顶层可选 `"brand"`（`name`、`accent`、`mark: "slashes"|"dot"|"none"`、`links`）配置顶栏品牌标识与强调色；可选 `"portfolio"`（`heading`、`subtitle`、`projects[]`）开启首屏无边框 16:10 作品集总览（桌面与移动端首屏完整展示全部作品，统一采用左下角圆形液态玻璃播放珠与右下角时长标签，原生支持浅色/深色双主题切换）；可选 `"hero": true|false` 控制宽幅轮播显隐。
- 顶层 `credits` 接受文本列表，用于在页脚显示作者、素材或音乐的署名，支持安全的行内 HTTPS 链接语法 `[显示名](https://...)`。
- `retain_hls_from` 可填写本地已验证的发布 ID 列表。换版期间，这些归档中的旧 HLS 媒体会保留在两个发布包里，供尚未刷新的页面读取。当前页面和 MP4 回退文件使用现行配置。

- **MP4 回退会公开原文件及其元数据**。请使用自己有权发布的媒体。建议采用浏览器支持的 H.264、可选 AAC 和 faststart。构建不会转码回退文件。

## 构建与恢复

| 命令，前缀为 `uv run scripts/video.py` | 用途 |
| --- | --- |
| `doctor` | 检查工具与 `web/node_modules` 可用性 |
| `build-ui` | 强制重新执行 `web/` Vite 前端构建 |
| `plan` | 查看 BUILD 和 REUSE，缓存键包含源哈希、参数、编码脚本和工具版本 |
| `build` | 增量编码、构建前端、校验两站产物、归档并切换 dist |
| `package` | 用已缓存媒体与增量构建的前端重新打包 |
| `verify` | 对照归档清单校验当前 dist，不检查待构建的源文件 |
| `rollback VERSION` | 用 .video/releases/ 下的版本目录名恢复本地 dist，配置和源文件保持原样 |

一次运行一个构建任务。预留输入、缓存、两站打包及历史归档的磁盘空间。临时构建失败保留当前版本。若 dist 被修改，先移走并检查自定义文件。若 Windows 占用目录，关闭占用者后重试。更换输出版本后需重启 Wrangler 预览。

## 发布目录

- **GitHub Pages** 上传 `dist/pages/` 的内容，包含完整 MP4。相对链接兼容仓库子路径。用 `preview --prefix /gallery/` 预览。
- **Cloudflare Workers** 使用 `dist/wrangler.jsonc` 及其引用的 range.js、movies.json 和 workers/。只给 /videos/* 路径启用 Worker，按需读取 MP4 分块。其他资源静态分发。安装 Node.js 和 npm 后运行 `preview --workers`，首次使用 npx 可能需要下载 Wrangler。
- 可选的独立导出命令为 `uv run scripts/host_build.py pages` 和 `uv run scripts/host_build.py workers`。输出在 .video/host/ 下，自动生成并校验 host-lock.json。切换版本时先移走上次导出。不要上传整个 dist、工程根目录或缓存。 复制导出包后可运行 `uv run scripts/host_build.py --verify <导出包目录>`，用随包的 host-lock.json 核对文件内容。
- 构建同时检查两个目标，Pages 采用 1 GB 预算，Workers 采用 20,000 个文件和单文件 25 MiB 预算。较大的视频库可能超过预算。工具不自动连接账号或部署。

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

[MIT](LICENSE) 覆盖自有代码。随站点保留 [第三方许可和声明](THIRD_PARTY.md)。
