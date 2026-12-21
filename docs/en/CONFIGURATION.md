# Configuration

[中文](/CONFIGURATION.md) · English

Start from the [minimal example](https://github.com/redtidev1918/videosite/blob/main/videos.example.json). Running init preserves existing configuration. Repeated add calls skip the same file. Edit titles and order directly. Use unique lowercase IDs matching `[a-z0-9][a-z0-9_-]*`, excluding Windows device names.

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
- Optional top-level `"brand"` (`name`, `accent`, `mark: "slashes"|"dot"|"none"`, `links`) configures the header brand mark and accent color; optional `"portfolio"` (`heading`, `subtitle`, `projects[]`) enables the above-the-fold editorial portfolio overview sharing unified frameless 16:10 covers, circular Liquid Glass play orbs, and native Light/Dark themes with project detail views; optional `"hero": true|false` controls the widescreen hero banner.
- Set `credits` to a list of text entries for the attribution footer; safe inline HTTPS links `[label](https://...)` are rendered automatically.
- Set `retain_hls_from` to a list of local release IDs to carry forward HLS media from verified archives. Use this during a rollout while visitors may still have an older page open. It adds those media trees to both exports. The current page and MP4 fallbacks come from the active configuration.

- **Fallback publishes the original MP4 including metadata.** Check your rights and remove sensitive information first. Use browser-compatible H.264, optional AAC and faststart for best results. The fallback is copied unchanged.
