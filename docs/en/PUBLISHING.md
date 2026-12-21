# Publishing and rollback

[中文](/PUBLISHING.md) · English

## Daily use

Prefix each command with `uv run scripts/video.py`.

| Command | Purpose |
| --- | --- |
| `doctor` | Check installed tools. Node and npx are only needed for Wrangler. |
| `plan` | List BUILD or REUSE based on source hashes, settings, encoder code and tool versions. |
| `build` | Encode missing outputs, validate, archive and activate both sites. |
| `package` | Repackage existing media after changing the template or CSS. |
| `verify` | Compare active dist files with their archive manifest. This does not check pending input changes. |
| `rollback VERSION` | Restore a local release ID from .video/releases/ without changing inputs. |

Run one build at a time. Allow space for staging, cache, both outputs and archives. A failed staging build preserves the active release. Move a modified dist aside before rebuilding. On Windows close any program holding a directory lock and retry. Restart Wrangler after switching versions.

## Static exports

- **GitHub Pages** serves the contents of `dist/pages/`, including complete MP4 files. Relative URLs work under a repository path. Try `preview --prefix /gallery/`.
- **Cloudflare Workers** uses `dist/wrangler.jsonc` with its range.js, movies.json and workers/ assets. Only /videos/* routes go through the streaming MP4 handler. Run `preview --workers` with Node.js and npm to test locally. npx may download Wrangler on first use.
- Optionally run `uv run scripts/host_build.py pages` or `uv run scripts/host_build.py workers`. The tool writes and verifies a host-lock.json under .video/host/ automatically. Move the previous export aside when changing versions. Keep source files, archives and the combined dist directory private. After copying a bundle, run `uv run scripts/host_build.py --verify <bundle-directory>` to compare its files with the included host lock.
- Both targets are checked on build. The local budgets are 1 GB for Pages and 20,000 files with at most 25 MiB each for Workers. Large galleries can exceed them. No account connection or automatic deployment is required.

## Deploy a gallery

Run `uv run scripts/video.py verify` before publishing.

- **GitHub Pages** — Upload `dist/pages/` as the Pages artifact in the repository that hosts your video site. The videosite repository's Pages site serves this documentation.
- **Cloudflare Workers** — Run `npx wrangler deploy --config dist/wrangler.jsonc` from the project root. Keep the generated bundle together because the config references neighboring files.
- **Static server** — Serve `dist/pages/` as the document root or a subdirectory. Then [verify the public URL](/en/VERIFICATION.md).

A local rollback restores the archived files under `dist/`. Publish that export to roll back the public site.
