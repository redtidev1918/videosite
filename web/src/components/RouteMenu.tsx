import React, { useEffect, useRef } from 'react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import type { RouteItem } from '../types';
import { buildRouteUrl, siteKey } from '../lib/format';

interface RouteMenuProps {
  routes: RouteItem[];
  activeCollection?: string;
  playback?: {
    filmIndex: number;
    filmId: string;
    position: number;
    paused: boolean;
  };
  variant?: 'light' | 'dark';
  openSignal?: number;
}

export const RouteMenu: React.FC<RouteMenuProps> = ({
  routes,
  activeCollection = '',
  playback,
  variant = 'light',
}) => {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const currentKey = siteKey(location);

  const otherRoutes = routes.filter((r) => siteKey(r.url) !== currentKey);
  const currentRoute = routes.find((r) => siteKey(r.url) === currentKey);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (detailsRef.current?.open && !detailsRef.current.contains(e.target as Node)) {
        detailsRef.current.open = false;
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  if (!otherRoutes.length) return null;

  const isDark = variant === 'dark';

  return (
    <details
      ref={detailsRef}
      className={`routes relative z-30 ${isDark ? 'routes-dark' : 'routes-light'}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && detailsRef.current?.open) {
          e.preventDefault();
          e.stopPropagation();
          detailsRef.current.open = false;
          detailsRef.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary
        className={`list-none cursor-pointer inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium select-none transition-all ${
          isDark
            ? 'lg-glass-dark text-white/95 hover:bg-white/18'
            : 'lg-glass-pill text-[#1d1d1f] hover:bg-white/90'
        }`}
      >
        <Globe className="w-3.5 h-3.5 opacity-80 shrink-0" />
        <span>切换线路</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0 routes-chevron transition-transform duration-200" />
      </summary>
      <div
        className={`routes-popover absolute right-0 top-[calc(100%+8px)] min-w-[168px] p-1.5 rounded-2xl flex flex-col gap-0.5 ${
          isDark ? 'lg-glass-dark-panel text-white' : 'lg-glass-popover text-[#1d1d1f]'
        }`}
      >
        {currentRoute && (
          <span
            className={`px-3 py-2 text-[12px] font-medium flex items-center justify-between gap-2 rounded-xl ${
              isDark ? 'text-white/60' : 'text-[#6e6e73]'
            }`}
          >
            <span>当前 · {currentRoute.name.trim()}</span>
            <Check className="w-3.5 h-3.5 text-[#5b52d6]" />
          </span>
        )}
        {otherRoutes.map((route) => {
          const href = buildRouteUrl(route.url, {
            collection: activeCollection,
            ...(playback
              ? {
                  filmIndex: playback.filmIndex,
                  filmId: playback.filmId,
                  position: playback.position,
                  paused: playback.paused,
                }
              : {}),
          });
          return (
            <a
              key={route.url}
              href={href}
              className={`px-3 py-2 text-[13px] font-medium rounded-xl transition-colors no-underline block whitespace-nowrap ${
                isDark
                  ? 'text-white/95 hover:bg-white/14'
                  : 'text-[#1d1d1f] hover:bg-black/[0.06]'
              }`}
            >
              {route.name.trim()}
            </a>
          );
        })}
      </div>
    </details>
  );
};
