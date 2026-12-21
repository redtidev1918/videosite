# videosite

[中文](README.md) · English

Turn local MP4 files into a static video gallery. FFmpeg builds HLS renditions, dual-tier WebP posters and seek thumbnails. The frontend (`web/`) uses Vite, React, Tailwind CSS v4, Konsta UI 5, Vaul, Swiper 14, Artplayer 5, lazy-loaded `hls.js`, and Workbox PWA — requiring no Python server in production. The included UI is in Chinese.

Read the [documentation site](https://redtidev1918.github.io/videosite/en/).

## Quick start

Use Python 3.11+, uv, Node.js 20+ (to build the static frontend in `web/`), and a recent FFmpeg build with libx264, libwebp and ffprobe on PATH. Development used FFmpeg 9.0.2. From the project root run

```sh
cd web && npm install && cd ..
uv run scripts/video.py init
uv run scripts/sample.py
uv run scripts/video.py add videos/demo.mp4 --faststart
uv run scripts/video.py build
uv run scripts/video.py preview
```

Open [the local gallery](http://127.0.0.1:8765/) over HTTP. Stop with Ctrl+C. The sample generator creates two 12-second clips and skips existing files. For your own gallery, skip sample.py, put your MP4 files under videos/ and register each path with add.

```sh
uv run scripts/video.py add "videos/竖屏 静音.mp4" --id portrait --title "Silent portrait"
uv run scripts/video.py build
```

## Edit videos.json

Start from the [minimal example](videos.example.json). Running init preserves existing configuration. Repeated add calls skip the same file. Edit titles and order directly. Use unique lowercase IDs matching `[a-z0-9][a-z0-9_-]*`, excluding Windows device names.

- A film can specify `"cover_at": 2` and `"chapters": [3, {"time": 8, "title": "Detail"}]` in seconds.
- Set top-level `routes` for the gallery and player menus. Deploy the same film IDs and routes to each site. Old links with only a numeric film index still use the original ordering. Switching in the player preserves the film, position and pause state. The current origin and path are excluded. Alternatively use the legacy `backup_url` alone.

```json
{"routes": [
  {"name": "Primary", "url": "https://example.org/gallery/"},
  {"name": "CDN", "url": "https://cdn.example.org/"},
  {"name": "Mirror", "url": "https://mirror.example.org/"}
]}
```

- The default `worker_name` is videosite. Choose 1, 2, 4 or 8 for `worker_chunk_mib` (default 4).
- The builder probes each input and keeps the 720p, 540p and 480p heights that fit. Smaller clips use one rendition at their own height rounded down to even. Silent and portrait videos work. Adaptive playback considers bandwidth and player size. The player supports manual quality, speed and resume. Use K to pause, arrow keys to seek, M to mute, F for fullscreen and Esc to close.
- Set `"collections": {"showcase": "Showcase"}` at the top level and `"collection": "showcase"` on each film that belongs there. Link directly to `#showcase`, or use `?video=demo&t=3&paused=1#showcase` to open a particular film at three seconds in a paused state.
- Optional top-level `"brand"` (`name`, `accent`, `mark: "slashes"|"dot"|"none"`, `links`) customizes the header identity and accent color; optional `"portfolio"` (`heading`, `subtitle`, `projects[]`) enables the above-the-fold frameless 16:10 editorial overview with circular Liquid Glass play orbs and native Light/Dark theme switching; optional `"hero": true|false` controls the widescreen hero carousel.
- Set `credits` to a list of text entries for the attribution footer; safe inline Markdown HTTPS links `[label](https://...)` are rendered automatically.
- Set `retain_hls_from` to a list of local release IDs to carry forward HLS media from verified archives. Use this during a rollout while visitors may still have an older page open. It adds those media trees to both exports. The current page and MP4 fallbacks come from the active configuration.

- **Fallback publishes the original MP4 including metadata.** Check your rights and remove sensitive information first. Use browser-compatible H.264, optional AAC and faststart for best results. The fallback is copied unchanged.

## Daily use

Prefix each command with `uv run scripts/video.py`.

| Command | Purpose |
| --- | --- |
| `doctor` | Check installed tools and `web/node_modules`. |
| `build-ui` | Force a fresh Vite build of `web/`. |
| `plan` | List BUILD or REUSE based on source hashes, settings, encoder code and tool versions. |
| `build` | Encode missing outputs, build UI, validate, archive and activate both sites. |
| `package` | Repackage existing media (auto-rebuilding `web/` if changed). |
| `verify` | Compare active dist files with their archive manifest. This does not check pending input changes. |
| `rollback VERSION` | Restore a local release ID from .video/releases/ without changing inputs. |

Run one build at a time. Allow space for staging, cache, both outputs and archives. A failed staging build preserves the active release. Move a modified dist aside before rebuilding. On Windows close any program holding a directory lock and retry. Restart Wrangler after switching versions.

## Static exports

- **GitHub Pages** serves the contents of `dist/pages/`, including complete MP4 files. Relative URLs work under a repository path. Try `preview --prefix /gallery/`.
- **Cloudflare Workers** uses `dist/wrangler.jsonc` with its range.js, movies.json and workers/ assets. Only /videos/* routes go through the streaming MP4 handler. Run `preview --workers` with Node.js and npm to test locally. npx may download Wrangler on first use.
- Optionally run `uv run scripts/host_build.py pages` or `uv run scripts/host_build.py workers`. The tool writes and verifies a host-lock.json under .video/host/ automatically. Move the previous export aside when changing versions. Keep source files, archives and the combined dist directory private. After copying a bundle, run `uv run scripts/host_build.py --verify <bundle-directory>` to compare its files with the included host lock.
- Both targets are checked on build. The local budgets are 1 GB for Pages and 20,000 files with at most 25 MiB each for Workers. Large galleries can exceed them. No account connection or automatic deployment is required.

## Local smoke tests

Build the two sample films and keep the preview running. Use an installed Chrome or run `uv run playwright install chromium` and omit the chrome argument.

```sh
uv run scripts/test_release.py
uv run scripts/test_routes.py
uv run scripts/check_playback.py chrome
# With preview --workers running separately
uv run scripts/check_range.py http://127.0.0.1:8787/ 4
```

Set SITE_URL to another preview URL including a trailing slash. The browser checks playback, switching, seeking, thumbnails, chapters, resume and fallback. Cross-block testing requires a file larger than one chunk.

## Release diagnostics

Run the HTTP probe against a deployed Pages, Workers or static-server URL. Use the matching Pages export as the byte reference, including for complete MP4s that Workers serves as chunks.

```sh
uv run scripts/range_probe.py https://example.org/gallery/ --root dist/pages
uv run scripts/bench.py http://127.0.0.1:8765/ --profile slow
uv run scripts/quality.py reference.mp4 encoded.ts --start 10 --encoded-start 0 --duration 2
```

The HTTP probe checks the HTML and MP4 range bytes by default. Pass explicit relative asset paths to check playlists, segments or other assets. The Chromium benchmark reports JSONL with first-frame time, rendition changes, stalls and seek latency. Run VMAF with FFmpeg's `libvmaf` filter and frame-aligned excerpts from the same source.

[MIT](LICENSE) for original code. Keep the [third-party notices](THIRD_PARTY.md) with the site.
