# 发布与回滚

中文 · [English](/en/PUBLISHING.md)

## 构建与恢复

| 命令，前缀为 `uv run scripts/video.py` | 用途 |
| --- | --- |
| `doctor` | 检查工具可用性，Node 和 npx 仅用于 Wrangler |
| `plan` | 查看 BUILD 和 REUSE，缓存键包含源哈希、参数、编码脚本和工具版本 |
| `build` | 增量编码、校验两站产物、归档并切换 dist |
| `package` | 用已缓存媒体重新打包，例如仅修改样式后 |
| `verify` | 对照归档清单校验当前 dist，不检查待构建的源文件 |
| `rollback VERSION` | 用 .video/releases/ 下的版本目录名恢复本地 dist，配置和源文件保持原样 |

一次运行一个构建任务。预留输入、缓存、两站打包及历史归档的磁盘空间。临时构建失败保留当前版本。若 dist 被修改，先移走并检查自定义文件。若 Windows 占用目录，关闭占用者后重试。更换输出版本后需重启 Wrangler 预览。

## 发布目录

- **GitHub Pages** 上传 `dist/pages/` 的内容，包含完整 MP4。相对链接兼容仓库子路径。用 `preview --prefix /gallery/` 预览。
- **Cloudflare Workers** 使用 `dist/wrangler.jsonc` 及其引用的 range.js、movies.json 和 workers/。只给 /videos/* 路径启用 Worker，按需读取 MP4 分块。其他资源静态分发。安装 Node.js 和 npm 后运行 `preview --workers`，首次使用 npx 可能需要下载 Wrangler。
- 可选的独立导出命令为 `uv run scripts/host_build.py pages` 和 `uv run scripts/host_build.py workers`。输出在 .video/host/ 下，自动生成并校验 host-lock.json。切换版本时先移走上次导出。不要上传整个 dist、工程根目录或缓存。 复制导出包后可运行 `uv run scripts/host_build.py --verify <导出包目录>`，用随包的 host-lock.json 核对文件内容。
- 构建同时检查两个目标，Pages 采用 1 GB 预算，Workers 采用 20,000 个文件和单文件 25 MiB 预算。较大的视频库可能超过预算。工具不自动连接账号或部署。

## 部署到公网

发布前运行 `uv run scripts/video.py verify`。

- **GitHub Pages** 将 `dist/pages/` 作为 Pages 产物上传到托管视频站的仓库。videosite 仓库的 Pages 用于发布本文档。
- **Cloudflare Workers** 在项目根目录运行 `npx wrangler deploy --config dist/wrangler.jsonc`。配置引用同目录的构建文件，发布时保留整个包。
- **静态服务器** 将 `dist/pages/` 作为站点根目录或子目录发布，再[校验公网地址](/VERIFICATION.md)。

本地回滚会恢复归档版本的 `dist/`。用恢复后的产物重新发布即可回滚公网版本。
