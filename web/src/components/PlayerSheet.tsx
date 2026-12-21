import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Drawer } from 'vaul';
import { X, ListVideo } from 'lucide-react';
import type Artplayer from 'artplayer';
import type Hls from 'hls.js';
import type { FilmItem, RouteItem } from '../types';
import {
  formatTime,
  getStoragePrefix,
  noteBadOrigin,
  preconnectOrigin,
  readStorage,
  saveStorage,
  siteKey,
} from '../lib/format';
import {
  estimateInitialBandwidth,
  loadArtplayerClass,
  loadHlsClass,
} from '../lib/playerLoader';
import { RouteMenu } from './RouteMenu';

export interface ActivePlaybackRequest {
  index: number;
  start?: number;
  paused?: boolean;
  token: number;
}

interface PlayerSheetProps {
  films: FilmItem[];
  routes: RouteItem[];
  activeRequest: ActivePlaybackRequest | null;
  accentColor?: string;
  onClose: () => void;
}

const HLS_MIME = 'application/vnd.apple.mpegurl';

const SPINNER_SVG =
  '<svg class="vs-spinner" viewBox="0 0 28 28" aria-hidden="true"><g stroke="currentColor" stroke-width="2.6" stroke-linecap="round">' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2"/>' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(45 14 14)" opacity=".86"/>' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(90 14 14)" opacity=".72"/>' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(135 14 14)" opacity=".58"/>' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(180 14 14)" opacity=".44"/>' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(225 14 14)" opacity=".32"/>' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(270 14 14)" opacity=".22"/>' +
  '<line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(315 14 14)" opacity=".14"/>' +
  '</g></svg>';

export const PlayerSheet: React.FC<PlayerSheetProps> = ({
  films,
  routes,
  activeRequest,
  accentColor,
  onClose,
}) => {
  const isOpen = activeRequest !== null;
  const activeFilm = activeRequest !== null ? films[activeRequest.index] ?? null : null;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const poolRef = useRef<HTMLDivElement>(null);
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const panelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const cleanupRef = useRef<(() => void) | null>(null);
  const seekChapterRef = useRef<((sec: number) => void) | null>(null);
  const openedAtRef = useRef<number>(0);

  const prevOpenRef = useRef<boolean>(false);
  if (isOpen && !prevOpenRef.current) {
    openedAtRef.current = performance.now();
  }
  prevOpenRef.current = isOpen;

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [liveRouteState, setLiveRouteState] = useState<{
    filmIndex: number;
    filmId: string;
    position: number;
    paused: boolean;
  } | null>(null);
  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(-1);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleRequestClose = useCallback(() => {
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!activeRequest) {
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }
      setLiveRouteState(null);
      setActiveChapterIdx(-1);
      return;
    }

    const index = activeRequest.index;
    const film = films[index];
    const panel = panelRefs.current[index];
    const video = videoRefs.current[index];
    const stage = stageEl;
    if (!film || !panel || !video || !stage) return;

    // Move persistent panel (and its <video>) from hidden pool into the open player stage
    stage.append(panel);

    const storage = getStoragePrefix();
    const qualityKey = storage + 'quality';
    const posKey = storage + 'position.' + film.mp4;
    const lifecycle = new AbortController();
    const signal = lifecycle.signal;

    const savedPos = panel.dataset.position ?? readStorage(posKey);
    let position = Number(activeRequest.start ?? savedPos) || 0;
    let playing = !activeRequest.paused;
    let pending = true;
    let closed = false;
    let fallback = false;
    let retry = false;
    let mediaRecoveryUsed = false;
    let nativeHlsMode = false;
    let rate = 1;
    let timer = 0;
    let hlsInst: Hls | null = null;
    let artInst: Artplayer | null = null;
    let artMount: HTMLDivElement | null = null;

    window.__videositeHlsCount = window.__videositeHlsCount ?? 0;
    window.__setCoverSharpenPaused?.(true);

    const currentKey = siteKey(location);
    for (const r of routes.filter((rt) => siteKey(rt.url) !== currentKey).slice(0, 2)) {
      preconnectOrigin(r.url);
    }

    // Create zero-flash poster & iOS 8-spoke loading status overlays inside panel
    const posterImg = document.createElement('img');
    posterImg.className = 'player-poster';
    posterImg.alt = '';
    posterImg.setAttribute('aria-hidden', 'true');
    posterImg.src = film.poster_hd || film.poster_s || film.poster;
    video.classList.remove('is-ready');
    panel.append(posterImg);

    const statusEl = document.createElement('div');
    statusEl.className = 'play-status';
    statusEl.setAttribute('role', 'status');
    const setStatus = (text: string) => {
      if (!text) {
        statusEl.textContent = '';
        return;
      }
      statusEl.innerHTML = SPINNER_SVG + '<span></span>';
      const span = statusEl.lastElementChild;
      if (span) span.textContent = text;
    };
    setStatus('正在加载播放器…');
    panel.append(statusEl);

    panel.hidden = false;

    const syncRouteState = () => {
      setLiveRouteState({
        filmIndex: index,
        filmId: film.id,
        position,
        paused: !playing,
      });
    };
    syncRouteState();

    const syncActiveChapter = (curSec: number) => {
      if (!film.chapters.length) return;
      let idx = -1;
      for (let i = 0; i < film.chapters.length; i++) {
        if (film.chapters[i].time <= curSec + 0.5) idx = i;
      }
      setActiveChapterIdx(idx);
    };

    const remember = () => {
      if (!pending && video.readyState && !video.error) {
        position = video.ended ? 0 : video.currentTime;
      }
      panel.dataset.position = String(position);
      saveStorage(posKey, String(position));
      syncRouteState();
    };
    window.addEventListener('pagehide', remember, { signal });

    const destroyHls = () => {
      if (hlsInst) {
        try {
          hlsInst.destroy();
        } catch {
          // Ignore
        }
        hlsInst = null;
        window.__videositeHlsCount = Math.max(0, (window.__videositeHlsCount || 0) - 1);
      }
    };

    // Build synchronized quality selector (mounted inside Artplayer right controls)
    const menu = document.createElement('select');
    menu.className = 'film-quality';
    menu.setAttribute('aria-label', '画质');
    menu.add(new Option('自动', 'auto'));
    for (const height of film.levels) {
      menu.add(new Option(`${height}p`, height));
    }
    const storedQuality = readStorage(qualityKey);
    menu.value = storedQuality && [...menu.options].some((o) => o.value === storedQuality) ? storedQuality : 'auto';

    const play = () => {
      const promise = video.play();
      promise?.catch((error: DOMException) => {
        if (!closed && error?.name === 'NotAllowedError') {
          playing = false;
          window.clearTimeout(timer);
          setStatus('请点击播放继续');
          syncRouteState();
        }
      });
    };

    seekChapterRef.current = (sec: number) => {
      if (Number.isFinite(video.duration)) {
        video.currentTime = sec;
        position = sec;
        if (video.paused) play();
        syncActiveChapter(sec);
        syncRouteState();
      }
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      lifecycle.abort();
      remember();
      window.clearTimeout(timer);
      seekChapterRef.current = null;
      destroyHls();

      // Safely reclaim our persistent <video> BEFORE Artplayer empties its container
      if (video.parentNode !== panel) {
        panel.prepend(video);
      }
      if (artInst) {
        try {
          artInst.destroy(true);
        } catch {
          // Ignore
        }
        artInst = null;
      }
      if (artMount) {
        artMount.remove();
        artMount = null;
      }

      video.pause();
      video.removeAttribute('src');
      video.load();
      video.controls = false;
      video.preload = 'none';
      video.className = '';
      statusEl.remove();
      posterImg.remove();
      panel.hidden = true;
      // Return persistent panel back to the hidden pool so document.querySelectorAll('video') stays intact
      if (poolRef.current && panel.parentNode !== poolRef.current) {
        poolRef.current.append(panel);
      }
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      window.__setCoverSharpenPaused?.(false);
    };
    cleanupRef.current = cleanup;

    // Close open route dropdowns when closing
    dialogRef.current?.querySelectorAll<HTMLDetailsElement>('details.routes[open]').forEach((d) => {
      d.open = false;
    });

    (async () => {
      const bundleResult = await Promise.race([
        Promise.all([loadHlsClass(), loadArtplayerClass()]),
        new Promise<[null, null]>((resolve) => {
          timer = window.setTimeout(() => resolve([null, null]), 12000);
        }),
      ]);
      window.clearTimeout(timer);
      if (closed) return;

      const [HlsClass, ArtplayerClass] = bundleResult;
      const canNativeHls = Boolean(
        video.canPlayType(HLS_MIME) || video.canPlayType('application/x-mpegURL')
      );
      const canHlsJs = Boolean(HlsClass && HlsClass.isSupported());

      if (canHlsJs && ArtplayerClass) {
        video.controls = false;
        artMount = document.createElement('div');
        artMount.className = 'art-stage-mount';
        panel.prepend(artMount);

        const previewSpriteUrl = film.playlist.replace(/index\.m3u8$/, 'preview.jpg');
        const stepSec = Math.max(1, Number(film.step) || 1);
        const thumbCount = Math.max(1, Math.min(64, Math.ceil(film.duration / stepSec)));

        (ArtplayerClass as unknown as { REMOVE_SRC_WHEN_DESTROY?: boolean }).REMOVE_SRC_WHEN_DESTROY = false;

        const artTheme =
          accentColor ||
          getComputedStyle(document.documentElement).getPropertyValue('--vs-accent').trim() ||
          '#ffffff';

        artInst = new ArtplayerClass({
          container: artMount,
          url: '',
          poster: film.poster_hd || film.poster_s || film.poster,
          theme: artTheme,
          lang: 'zh-cn',
          playsInline: true,
          backdrop: true,
          miniProgressBar: false,
          playbackRate: true,
          pip: true,
          fullscreen: true,
          fullscreenWeb: false,
          setting: true,
          lock: true,
          gesture: true,
          fastForward: true,
          autoOrientation: true,
          hotkey: false,
          proxy: () => video,
          thumbnails: {
            url: previewSpriteUrl,
            number: thumbCount,
            column: 8,
            width: 160,
            height: 90,
            scale: 1,
          },
          highlight: film.chapters.map((ch) => ({
            time: ch.time,
            text: ch.title || formatTime(ch.time),
          })),
          controls: [
            {
              name: 'quality-select',
              position: 'right',
              index: 10,
              html: '',
              mounted($control) {
                $control.classList.add('art-control-quality-wrap');
                $control.append(menu);
              },
            },
          ],
        });
      } else {
        video.controls = true;
        video.preload = 'auto';
        nativeHlsMode = canNativeHls;
        fallback = !canNativeHls;
      }

      const watchdog = () => {
        window.clearTimeout(timer);
        if (playing || pending) {
          timer = window.setTimeout(recover, 15000);
        }
      };

      const recover = () => {
        if (closed) return;
        window.clearTimeout(timer);
        if (fallback) {
          noteBadOrigin(location.origin);
          setStatus(
            routes.length > 1
              ? '视频加载失败，请切换线路或重新打开'
              : '视频加载失败，请稍后重试'
          );
          return;
        }
        if (retry) fallback = true;
        retry = true;
        load();
      };

      const load = () => {
        pending = true;
        mediaRecoveryUsed = false;
        menu.disabled = fallback;
        setStatus(fallback ? '正在加载备用 MP4…' : retry ? '正在重试…' : '正在加载视频…');
        destroyHls();

        const manual = menu.value !== 'auto';
        const src = fallback
          ? film.mp4
          : manual
            ? film.playlist.replace(/index\.m3u8$/, `${menu.value}.m3u8`)
            : film.playlist;

        if (!fallback && canHlsJs && HlsClass && !nativeHlsMode) {
          const hls = new HlsClass({
            enableWorker: true,
            startFragPrefetch: true,
            lowLatencyMode: false,
            abrEwmaDefaultEstimate: estimateInitialBandwidth(),
            capLevelToPlayerSize: true,
            capLevelOnFPSDrop: true,
            maxBufferLength: 24,
            maxMaxBufferLength: 42,
            maxBufferSize: 24 * 1000 * 1000,
            backBufferLength: 15,
            maxBufferHole: 0.5,
            highBufferWatchdogPeriod: 2,
            startPosition: position > 0 ? position : -1,
            fragLoadPolicy: {
              default: {
                maxTimeToFirstByteMs: 12000,
                maxLoadTimeMs: 30000,
                timeoutRetry: { maxNumRetry: 2, retryDelayMs: 500, maxRetryDelayMs: 2500 },
                errorRetry: { maxNumRetry: 2, retryDelayMs: 600, maxRetryDelayMs: 3000 },
              },
            },
            manifestLoadPolicy: {
              default: {
                maxTimeToFirstByteMs: 10000,
                maxLoadTimeMs: 20000,
                timeoutRetry: { maxNumRetry: 2, retryDelayMs: 500, maxRetryDelayMs: 2000 },
                errorRetry: { maxNumRetry: 2, retryDelayMs: 600, maxRetryDelayMs: 2500 },
              },
            },
          });
          hlsInst = hls;
          window.__videositeHlsCount = (window.__videositeHlsCount || 0) + 1;

          hls.on(HlsClass.Events.ERROR, (_ev, data) => {
            if (closed || hlsInst !== hls) return;
            const code = Number(data?.response?.code) || 0;
            const detail = String(data?.details || '');
            const hardHttp =
              (detail === 'manifestLoadError' || detail === 'levelLoadError') &&
              (code === 403 || code === 404 || code === 410);
            if (!data?.fatal && !hardHttp) return;
            if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR && !mediaRecoveryUsed) {
              mediaRecoveryUsed = true;
              try {
                hls.recoverMediaError();
                return;
              } catch {
                // Fall through
              }
            }
            if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR && canNativeHls && !nativeHlsMode) {
              nativeHlsMode = true;
              load();
              return;
            }
            recover();
          });

          hls.on(HlsClass.Events.MANIFEST_PARSED, () => {
            if (closed || hlsInst !== hls) return;
            video.playbackRate = rate;
            if (playing) play();
          });

          hls.attachMedia(video);
          hls.loadSource(src);
        } else {
          video.src = src;
          video.load();
          if (playing) play();
        }
        watchdog();
      };

      menu.onchange = () => {
        saveStorage(qualityKey, menu.value);
        remember();
        retry = false;
        fallback = false;
        load();
      };

      const displayHeight = () => {
        if (video.videoHeight) {
          menu.options[0].textContent = (fallback ? 'MP4 ' : '自动 ') + video.videoHeight + 'p';
          if (fallback) menu.value = 'auto';
        }
      };

      const on = (event: string, handler: EventListener) =>
        video.addEventListener(event, handler, { signal });

      on('error', () => {
        if (!hlsInst) recover();
      });

      const beginVod = () => {
        if (
          !pending ||
          !video.readyState ||
          !Number.isFinite(video.duration) ||
          video.duration <= 0
        ) {
          return;
        }
        pending = false;
        video.classList.add('is-ready');
        if (position >= video.duration) position = 0;
        if (position > 0 && Math.abs(video.currentTime - position) > 0.25) {
          video.currentTime = position;
        }
        video.playbackRate = rate;
        if (playing && video.paused) play();
        if (!playing) {
          window.clearTimeout(timer);
          setStatus('');
        }
        displayHeight();
        syncActiveChapter(video.currentTime);
        syncRouteState();
      };

      on('loadedmetadata', beginVod);
      on('durationchange', beginVod);
      on('loadeddata', () => {
        video.classList.add('is-ready');
        beginVod();
      });
      on('canplay', () => {
        beginVod();
        if (!playing && !pending) {
          window.clearTimeout(timer);
          setStatus('');
        }
      });
      on('resize', displayHeight);
      on('ratechange', () => {
        if (!pending) rate = video.playbackRate;
      });
      on('playing', () => {
        playing = true;
        video.classList.add('is-ready');
        window.clearTimeout(timer);
        setStatus('');
        displayHeight();
        syncRouteState();
      });
      on('waiting', () => {
        if (!playing) return;
        setStatus('正在缓冲…');
        watchdog();
      });
      on('pause', () => {
        if (pending || video.error) return;
        playing = false;
        window.clearTimeout(timer);
        setStatus('');
        remember();
      });
      on('ended', () => {
        remember();
      });
      on('timeupdate', () => {
        if (pending || video.seeking || !video.readyState) return;
        position = video.currentTime;
        syncActiveChapter(position);
        syncRouteState();
      });

      // Keyboard shortcuts (non-conflicting with Escape / route menu / selects)
      const onKeyDown = (event: KeyboardEvent) => {
        const target = event.target as HTMLElement | null;
        if (event.altKey || event.ctrlKey || event.metaKey || target?.closest('.routes,select,input')) {
          return;
        }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          if (video.duration) {
            video.currentTime = Math.min(
              video.duration,
              Math.max(0, video.currentTime + (event.key === 'ArrowLeft' ? -5 : 5))
            );
          }
        } else if (event.key === 'k' || (event.key === ' ' && !target?.closest('button,a'))) {
          video.paused ? play() : video.pause();
        } else if (event.key === 'm') {
          video.muted = !video.muted;
        } else if (event.key === 'f') {
          if (artInst) {
            artInst.fullscreen = !artInst.fullscreen;
          } else if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
          } else {
            panel.requestFullscreen?.().catch(() => {});
          }
        } else {
          return;
        }
        event.preventDefault();
      };
      document.addEventListener('keydown', onKeyDown, { signal });

      load();
    })();

    return () => {
      cleanup();
    };
  }, [activeRequest, films, routes, accentColor, stageEl]);

  const ambientUrl = activeFilm ? activeFilm.poster_hd || activeFilm.poster_s || activeFilm.poster : '';

  return (
    <>
      {/* Persistent hidden <video> pool keeps preload="none" media slots stable without force-mounting Vaul */}
      <div ref={poolRef} className="player-pool" hidden>
        {films.map((film, idx) => {
          const isPortrait = film.aspect < 1;
          return (
            <div
              key={film.id}
              ref={(el) => {
                panelRefs.current[idx] = el;
              }}
              className={`player${isPortrait ? ' portrait' : ''}`}
              data-title={film.title}
              data-film={film.id}
              data-collection={film.collection}
              hidden
            >
              <video
                ref={(el) => {
                  videoRefs.current[idx] = el;
                }}
                preload="none"
                playsInline
                poster={film.poster_s || film.poster}
                data-poster-hd={film.poster_hd || film.poster}
                data-playlist={film.playlist}
                data-levels={film.levels.join(',')}
                data-step={film.step}
                data-mp4={film.mp4}
              />
            </div>
          );
        })}
      </div>

      <Drawer.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) handleRequestClose();
        }}
        dismissible
        handleOnly={!isMobile}
        shouldScaleBackground={isMobile}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-[50] bg-black/72 backdrop-blur-[10px] transition-opacity" />
          <Drawer.Content
            aria-describedby={undefined}
            onFocusOutside={(event) => {
              event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              const target = (event.detail?.originalEvent?.target ?? event.target) as Node | null;
              if (
                performance.now() - openedAtRef.current < 300 ||
                Boolean(document.fullscreenElement) ||
                (target && dialogRef.current?.contains(target))
              ) {
                event.preventDefault();
              }
            }}
            onInteractOutside={(event) => {
              const target = (event.detail?.originalEvent?.target ?? event.target) as Node | null;
              if (
                performance.now() - openedAtRef.current < 300 ||
                Boolean(document.fullscreenElement) ||
                (target && dialogRef.current?.contains(target))
              ) {
                event.preventDefault();
              }
            }}
            onEscapeKeyDown={(event) => {
              if (document.fullscreenElement) {
                event.preventDefault();
                return;
              }
              const openMenu = dialogRef.current?.querySelector<HTMLDetailsElement>('details.routes[open]');
              if (openMenu) {
                event.preventDefault();
                openMenu.open = false;
                openMenu.querySelector('summary')?.focus();
              }
            }}
            className="player-vaul-content fixed z-[60] outline-none inset-x-0 bottom-0 h-[94dvh] rounded-t-[26px] md:inset-0 md:m-auto md:w-[min(1100px,92vw)] md:h-fit md:max-h-[90dvh] md:rounded-[26px] overflow-hidden flex flex-col"
          >
            <Drawer.Title className="sr-only">{activeFilm?.title || '视频播放'}</Drawer.Title>

            <dialog
              ref={dialogRef}
              id="screen"
              open
              aria-labelledby="film-title"
              data-vaul-no-drag={!isMobile ? '' : undefined}
              className="player-dialog relative m-0 p-0 border-0 w-full h-full md:h-fit max-w-none max-h-none bg-[#0d0e14] text-white flex flex-col overflow-hidden"
            >
              {/* Ambient blurred poster glow (clipped cleanly so scale never causes scroll overflow) */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <div
                  className="dialog-ambient absolute inset-0 bg-cover bg-center scale-115 blur-[48px] opacity-35 saturate-150"
                  style={ambientUrl ? { backgroundImage: `url("${ambientUrl}")` } : undefined}
                />
              </div>

              {/* Mobile Vaul Spring Drag Grabber */}
              <div className="md:hidden relative z-20 pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1.5 rounded-full bg-white/30" />
              </div>

              {/* Dark Liquid Glass Toolbar */}
              <div className="toolbar relative z-20 flex items-center gap-2.5 px-4 sm:px-5 py-3 border-b border-white/10 bg-black/28 backdrop-blur-xl shrink-0">
                <h2
                  id="film-title"
                  className="m-0 flex-1 min-w-0 text-[16px] sm:text-[18px] font-semibold tracking-[-0.015em] text-white truncate"
                >
                  {activeFilm?.title || ''}
                </h2>

                <RouteMenu
                  routes={routes}
                  activeCollection={activeFilm?.collection || ''}
                  playback={liveRouteState || undefined}
                  variant="dark"
                />

                <button
                  type="button"
                  aria-label="关闭"
                  onClick={handleRequestClose}
                  className="w-9 h-9 rounded-full lg-glass-dark text-white/90 hover:text-white hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Video Stage — active persistent panel is reparented here while open */}
              <div
                ref={setStageEl}
                data-vaul-no-drag=""
                className="player-stage relative z-10 flex-1 min-h-0 flex items-center justify-center bg-black/75 overflow-hidden"
              />

              {/* Frosted In-Player Chapters Strip (uses data-seek, never data-start) */}
              {activeFilm && activeFilm.chapters.length > 0 && (
                <div
                  id="playerDrawer"
                  className="player-drawer relative z-20 px-4 sm:px-5 py-3 border-t border-white/10 bg-black/38 backdrop-blur-xl pb-[max(12px,env(safe-area-inset-bottom))] shrink-0"
                >
                  <div className="flex items-center justify-between gap-2 mb-2 text-[12px] text-white/65">
                    <span className="inline-flex items-center gap-1.5 font-medium text-white/85">
                      <ListVideo className="w-3.5 h-3.5 text-white/75" />
                      <span>章节速览</span>
                    </span>
                    <span>
                      {activeFilm.chapters.length} 个章节
                      {isMobile ? ' · 下拉顶部关闭' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {activeFilm.chapters.map((ch, cIdx) => {
                      const isCurrent = cIdx === activeChapterIdx;
                      return (
                        <button
                          key={cIdx}
                          type="button"
                          data-seek={ch.time}
                          onClick={() => seekChapterRef.current?.(ch.time)}
                          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium border transition-all cursor-pointer ${
                            isCurrent
                              ? 'bg-white text-[#0b0c10] border-white shadow-[0_4px_14px_rgba(255,255,255,0.22)]'
                              : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/18'
                          }`}
                        >
                          <span className="font-mono text-[11px] opacity-80">{formatTime(ch.time)}</span>
                          <span>{ch.title || '跳转'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </dialog>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
};
