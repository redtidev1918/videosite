# Verification and diagnostics

[中文](/VERIFICATION.md) · English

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

### Player & drawer integration invariants

Whenever changing `web/src/components/PlayerSheet.tsx` or `web/src/styles/app.css`, verify these interactions in real Chrome (desktop + mobile UA):
- **Cross-React-tree click protection**: Because persistent `.player` / `<video>` elements are reparented from `.player-pool` into Vaul `<Drawer.Content>`, React synthetic events bubble along the original Fiber tree. `onPointerDownOutside` and `onInteractOutside` must guard via DOM containment (`dialogRef.current?.contains(target)`) and `document.fullscreenElement`, and `onEscapeKeyDown` must not close the drawer while fullscreen is active.
- **Control bar auto-hide**: Keep `miniProgressBar: false` in Artplayer and avoid overriding `.art-video-player .art-bottom` `background` or `padding` with `!important` (use `--art-padding` / `--art-bottom-height` CSS variables instead) so `.art-bottom` fades cleanly to `opacity: 0` after ~3–4s of inactivity.
- **Interaction smoke checks**: Desktop click-to-pause/resume, idle control-bar hide (`opacity: 0`), native fullscreen enter/exit without closing the modal, backdrop click to close; mobile UA tap-to-wake without dismissing the sheet, pause/resume, and fullscreen.

## Release diagnostics

Run the HTTP probe against a deployed Pages, Workers or static-server URL. Use the matching Pages export as the byte reference, including for complete MP4s that Workers serves as chunks.

```sh
uv run scripts/range_probe.py https://example.org/gallery/ --root dist/pages
uv run scripts/bench.py http://127.0.0.1:8765/ --profile slow
uv run scripts/quality.py reference.mp4 encoded.ts --start 10 --encoded-start 0 --duration 2
```

The HTTP probe checks the HTML and MP4 range bytes by default. Pass explicit relative asset paths to check playlists, segments or other assets. The Chromium benchmark reports JSONL with first-frame time, rendition changes, stalls and seek latency. Run VMAF with FFmpeg's `libvmaf` filter and frame-aligned excerpts from the same source.
