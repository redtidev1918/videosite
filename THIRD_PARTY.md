# Third-party components / 第三方组件

The [MIT license](LICENSE) covers original videosite code. Retain the third-party notices when copying the gallery. 用户提供的媒体和以下第三方组件各自保留原有权利与许可。

## Included in source and static exports

[Video.js 8.24.2](https://github.com/videojs/video.js) includes the player, HLS playback, CSS, the Chinese locale and vtt.js. See the original [license and trademark notice](vendor/videojs/LICENSE), [Apache 2.0 text](vendor/videojs/Apache-2.0.txt) and the notices embedded in the distributed files. The files are served locally. Video.js is a registered trademark of Brightcove Inc.

## Installed separately

| Component | Purpose | License |
| --- | --- | --- |
| [RangeHTTPServer](https://pypi.org/project/RangeHTTPServer/) | Local preview | Apache-2.0 |
| [Playwright for Python](https://github.com/microsoft/playwright-python) | Browser checks | Apache-2.0 |
| [greenlet](https://pypi.org/project/greenlet/) | Playwright dependency | MIT and PSF-2.0 |
| [uv](https://github.com/astral-sh/uv) | Python environment | MIT or Apache-2.0 |
| [FFmpeg and ffprobe](https://ffmpeg.org/legal.html) | Probing, HLS encoding, images and test inputs | Build-dependent. The libx264-enabled builds required for encoding include GPL components. |
| [Wrangler](https://github.com/cloudflare/workers-sdk/tree/main/packages/wrangler) | Optional local Workers runtime launcher | MIT or Apache-2.0 |

No encoder, browser, Python or Node runtime binary is distributed here. The fallback MP4 is a copy of the input, including embedded metadata. Review the content and its rights before sharing an export.
