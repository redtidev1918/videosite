import type ArtplayerType from 'artplayer';
import type HlsType from 'hls.js';

let hlsPromise: Promise<typeof HlsType | null> | null = null;
let artPromise: Promise<typeof ArtplayerType | null> | null = null;

export function loadHlsClass(): Promise<typeof HlsType | null> {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!hlsPromise) {
    // Use hls.light.mjs (~115 KB gzip) since static VOD does not need EME/DRM or alt-audio/subtitles.
    hlsPromise = import('hls.js/dist/hls.light.mjs')
      .then((mod) => {
        const HlsClass = (mod.default ?? mod) as unknown as typeof HlsType;
        if (HlsClass) {
          window.Hls = HlsClass;
          return HlsClass;
        }
        return null;
      })
      .catch(() => null);
  }
  return hlsPromise;
}

export function loadArtplayerClass(): Promise<typeof ArtplayerType | null> {
  if (!artPromise) {
    artPromise = import('artplayer')
      .then((mod) => mod.default ?? (mod as unknown as typeof ArtplayerType))
      .catch(() => null);
  }
  return artPromise;
}

export function warmPlayerBundle(): void {
  void loadHlsClass();
  void loadArtplayerClass();
}

export function estimateInitialBandwidth(): number {
  try {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const entry = entries.find((e) => /\/hls[^/]*\.js(?:\?|$)/.test(e.name));
    const measured =
      entry && entry.transferSize > 30000
        ? (8000 * entry.encodedBodySize) / Math.max(1, entry.responseEnd - entry.responseStart)
        : 0;
    if (measured) return Math.min(9_000_000, Math.max(800_000, measured));
  } catch {
    // Ignore
  }
  return 6_000_000;
}
