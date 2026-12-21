/**
 * Progressive dual-tier WebP cover sharpening (cover_s.webp -> cover_hd.webp).
 * Runs with bounded concurrency and pauses automatically while video playback is open.
 */
export function initCoverSharpening(root: HTMLElement | Document = document): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {};

  const pending = new Set<HTMLImageElement>();
  const inflight = new Map<HTMLImageElement, HTMLImageElement>();
  const upgraded = new WeakSet<HTMLImageElement>();
  const swapping = new WeakSet<HTMLImageElement>();
  let paused = false;
  let lastScrollAt = 0;
  let timer = 0;

  const needsUpgrade = (img: HTMLImageElement): boolean => {
    const hd = img.dataset.hd;
    if (!hd || hd === img.getAttribute('src') || upgraded.has(img) || inflight.has(img) || !img.naturalWidth) {
      return false;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const scale = Math.max(img.offsetWidth / img.naturalWidth, img.offsetHeight / img.naturalHeight) * dpr;
    return scale > 1.05;
  };

  const crossfadeSwap = (img: HTMLImageElement, hdUrl: string, preloaded: HTMLImageElement) => {
    if (!img.isConnected || swapping.has(img)) return;
    const parent = img.parentElement;
    if (!parent) {
      img.src = hdUrl;
      upgraded.add(img);
      return;
    }
    swapping.add(img);
    preloaded.alt = '';
    preloaded.setAttribute('aria-hidden', 'true');
    preloaded.className = 'cover-hd-overlay';
    img.after(preloaded);
    requestAnimationFrame(() => {
      preloaded.classList.add('is-visible');
      window.setTimeout(() => {
        if (img.isConnected) {
          img.decoding = 'sync';
          img.src = hdUrl;
          upgraded.add(img);
        }
        preloaded.remove();
        swapping.delete(img);
      }, 280);
    });
  };

  const schedule = (delay = 60) => {
    if (!timer && !paused) {
      timer = window.setTimeout(pump, delay);
    }
  };

  const pump = () => {
    timer = 0;
    if (paused || !pending.size) return;
    const wait = lastScrollAt + 240 - performance.now();
    if (wait > 0) {
      timer = window.setTimeout(pump, wait);
      return;
    }
    for (const img of [...pending]) {
      if (inflight.size >= 4) break;
      pending.delete(img);
      if (!img.isConnected || !needsUpgrade(img)) continue;
      const hdUrl = img.dataset.hd!;
      const loader = new Image();
      inflight.set(img, loader);
      loader.onload = async () => {
        if (inflight.get(img) !== loader || !img.isConnected) return;
        try {
          await loader.decode?.();
        } catch {
          // Ignore decode issues
        }
        if (inflight.get(img) !== loader || !img.isConnected) return;
        inflight.delete(img);
        crossfadeSwap(img, hdUrl, loader);
        schedule(30);
      };
      loader.onerror = () => {
        inflight.delete(img);
        schedule(30);
      };
      loader.src = hdUrl;
    }
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const img = target as HTMLImageElement;
        if (!isIntersecting) {
          pending.delete(img);
          const active = inflight.get(img);
          if (active) {
            active.onload = active.onerror = null;
            active.src = '';
            inflight.delete(img);
          }
          continue;
        }
        if (img.complete && needsUpgrade(img)) {
          pending.add(img);
        }
      }
      schedule();
    },
    { rootMargin: '140px 0px' }
  );

  const observeImg = (img: HTMLImageElement) => {
    if (img.dataset.sharpenBound) return;
    img.dataset.sharpenBound = '1';
    img.addEventListener(
      'error',
      () => {
        if (img.dataset.fallback && img.src !== img.dataset.fallback) {
          img.src = img.dataset.fallback;
        }
      },
      { once: true }
    );
    img.addEventListener('load', () => {
      if (!upgraded.has(img)) io.observe(img);
    });
    if (img.complete && img.naturalWidth) io.observe(img);
  };

  root.querySelectorAll<HTMLImageElement>('.cover img[data-hd]').forEach(observeImg);

  const mo = new MutationObserver(() => {
    root.querySelectorAll<HTMLImageElement>('.cover img[data-hd]').forEach(observeImg);
  });
  mo.observe(root instanceof Document ? root.body : root, { childList: true, subtree: true });

  const onScroll = () => {
    lastScrollAt = performance.now();
  };
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });

  window.__setCoverSharpenPaused = (flag: boolean) => {
    paused = Boolean(flag);
    if (paused) {
      window.clearTimeout(timer);
      timer = 0;
      for (const [img, loader] of inflight.entries()) {
        loader.onload = loader.onerror = null;
        loader.src = '';
        pending.add(img);
      }
      inflight.clear();
    } else {
      schedule(80);
    }
  };

  return () => {
    io.disconnect();
    mo.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener('scroll', onScroll, true);
    for (const loader of inflight.values()) {
      loader.onload = loader.onerror = null;
      loader.src = '';
    }
    inflight.clear();
  };
}
