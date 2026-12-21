# Third-party components / 第三方组件

The [MIT license](LICENSE) covers original videosite code. Retain the third-party notices when copying the gallery. 用户提供的媒体和以下第三方组件各自保留原有权利与许可。

## Frontend UI, player & PWA (`web/` → static exports)

The frontend shell in `web/` is built with Vite into static assets under `media/app/` (with `artplayer` and `hls.js` code-split into lazy-loaded chunks):

| Component | Purpose | License |
| --- | --- | --- |
| [React](https://react.dev/) | UI runtime | MIT |
| [Konsta UI 5](https://konstaui.com/) | iOS 26 Liquid Glass & mobile UI primitives (`Glass`, `Navbar`, `Tabbar`, `ToolbarPane`, `Segmented`) | MIT |
| [Tailwind CSS v4](https://tailwindcss.com/) | Utility CSS & design tokens | MIT |
| [Vaul](https://vaul.emilkowal.ski/) | iOS spring-physics Bottom Sheets & swipe-to-dismiss drawers | MIT |
| [Swiper 14](https://swiperjs.com/) | Hardware-accelerated Hero carousel | MIT |
| [Artplayer 5](https://artplayer.org/) | HTML5 video player UI, mobile touch gestures, thumbnails & chapters | MIT |
| [hls.js 1.7.5](https://github.com/video-dev/hls.js) (`hls.light.mjs`) | Adaptive HLS playback over Media Source Extensions (MSE) and ManagedMediaSource | Apache-2.0 |
| [Workbox 7 / vite-plugin-pwa](https://developer.chrome.com/docs/workbox/) | Declarative Service Worker & bounded cover image caching | MIT |
| [Lucide React](https://lucide.dev/) | Vector icons | ISC |

## Installed separately (build, preview & tests)

| Component | Purpose | License |
| --- | --- | --- |
| [RangeHTTPServer](https://pypi.org/project/RangeHTTPServer/) | Local preview | Apache-2.0 |
| [Playwright for Python](https://github.com/microsoft/playwright-python) | Browser checks | Apache-2.0 |
| [greenlet](https://pypi.org/project/greenlet/) | Playwright dependency | MIT and PSF-2.0 |
| [uv](https://pypi.org/project/uv/) | Python environment | MIT or Apache-2.0 |
| [FFmpeg and ffprobe](https://ffmpeg.org/legal.html) | Probing, HLS encoding, images and test inputs | Build-dependent. The libx264-enabled builds required for encoding include GPL components. |
| [Wrangler](https://github.com/cloudflare/workers-sdk/tree/main/packages/wrangler) | Optional local Workers runtime launcher | MIT or Apache-2.0 |

No encoder, browser, Python or Node runtime binary is distributed here. The fallback MP4 is a copy of the input, including embedded metadata. Review the content and its rights before sharing an export.
