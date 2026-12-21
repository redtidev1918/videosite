# Third-party components / 第三方组件

The [MIT license](LICENSE) covers original videosite code. Retain the third-party notices when copying the gallery. 用户提供的媒体和以下第三方组件各自保留原有权利与许可。

## Included in source and static exports

[hls.js 1.7.5](https://github.com/video-dev/hls.js) (`hls.light.min.js`) provides adaptive HLS playback over Media Source Extensions (MSE) and ManagedMediaSource. See the original [Apache 2.0 license](vendor/hlsjs/LICENSE). The file is served locally.

## Installed separately

| Component | Purpose | License |
| --- | --- | --- |
| [RangeHTTPServer](https://pypi.org/project/RangeHTTPServer/) | Local preview | Apache-2.0 |
| [Playwright for Python](https://github.com/microsoft/playwright-python) | Browser checks | Apache-2.0 |
| [greenlet](https://pypi.org/project/greenlet/) | Playwright dependency | MIT and PSF-2.0 |
| [uv](https://pypi.org/project/uv/) | Python environment | MIT or Apache-2.0 |
| [FFmpeg and ffprobe](https://ffmpeg.org/legal.html) | Probing, HLS encoding, images and test inputs | Build-dependent. The libx264-enabled builds required for encoding include GPL components. |
| [Wrangler](https://github.com/cloudflare/workers-sdk/tree/main/packages/wrangler) | Optional local Workers runtime launcher | MIT or Apache-2.0 |

No encoder, browser, Python or Node runtime binary is distributed here. The fallback MP4 is a copy of the input, including embedded metadata. Review the content and its rights before sharing an export.
