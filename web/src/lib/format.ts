export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function stamp(seconds: number): string {
  return formatTime(Math.round(seconds));
}

export function siteKey(input: string | Location | URL): string {
  try {
    const url = input instanceof URL ? input : new URL(typeof input === 'string' ? input : input.href, location.href);
    return url.origin + url.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '');
  } catch {
    return '';
  }
}

export function getStoragePrefix(): string {
  return 'videosite.' + location.pathname + '.';
}

export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing or quota full
  }
}

export function noteBadOrigin(origin: string): void {
  const badHostKey = getStoragePrefix() + 'bad_hosts_v1';
  try {
    const now = Date.now();
    const map: Record<string, number> = JSON.parse(readStorage(badHostKey) || '{}');
    map[origin] = now + 10 * 60 * 1000;
    for (const [k, exp] of Object.entries(map)) {
      if (exp < now) delete map[k];
    }
    saveStorage(badHostKey, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

const preconnected = new Set<string>();
export function preconnectOrigin(href: string): void {
  try {
    const origin = new URL(href, location.href).origin;
    if (origin === location.origin || preconnected.has(origin)) return;
    preconnected.add(origin);
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = origin;
    link.crossOrigin = 'anonymous';
    document.head.append(link);
    setTimeout(() => link.remove(), 12000);
  } catch {
    // Ignore invalid URL
  }
}

export function buildRouteUrl(
  base: string,
  options: {
    collection?: string;
    filmIndex?: number;
    filmId?: string;
    position?: number;
    paused?: boolean;
  }
): string {
  try {
    const url = new URL(base, location.href);
    if (options.filmIndex !== undefined && options.filmId !== undefined) {
      url.searchParams.set('film', String(options.filmIndex));
      url.searchParams.set('video', options.filmId);
      url.searchParams.set('t', (options.position ?? 0).toFixed(2));
      if (options.paused) {
        url.searchParams.set('paused', '1');
      } else {
        url.searchParams.delete('paused');
      }
    }
    url.hash = options.collection || '';
    return url.toString();
  } catch {
    return base;
  }
}
