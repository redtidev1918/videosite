import React from 'react';
import { Play } from 'lucide-react';
import type { FilmItem } from '../types';
import { stamp } from '../lib/format';

interface VideoCardProps {
  film: FilmItem;
  index: number;
  collectionLabel: string;
  hidden: boolean;
  onWatch: (index: number, start?: number) => void;
  onWarm: () => void;
  onSelectCollection: (collection: string) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({
  film,
  index,
  collectionLabel,
  hidden,
  onWatch,
  onWarm,
  onSelectCollection,
}) => {
  const posterS = film.poster_s || film.poster;
  const posterHd = film.poster_hd || film.poster;
  const maxH = film.levels[0] || '';

  return (
    <article
      data-collection={film.collection}
      hidden={hidden}
      className="video-card vs-card snap-start group flex flex-col rounded-[16px] overflow-hidden"
    >
      {/* Clean Unobstructed Artwork Thumbnail (play button appears smoothly on hover) */}
      <button
        type="button"
        className="cover relative block w-full aspect-video overflow-hidden bg-black/10 border-0 p-0 cursor-pointer text-left"
        data-watch={index}
        aria-label={`播放 ${film.title}`}
        onPointerEnter={onWarm}
        onFocus={onWarm}
        onTouchStart={onWarm}
        onClick={() => onWatch(index)}
      >
        <img
          src={posterS}
          data-hd={posterHd}
          data-fallback={film.poster}
          loading="lazy"
          decoding="async"
          alt=""
          className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(.32,.72,0,1)] group-hover:scale-[1.035]"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-65 group-hover:opacity-90 transition-opacity duration-300 pointer-events-none"
        />
        {/* Hover-Reveal Play Badge (keeps artwork clean at rest) */}
        <span
          aria-hidden="true"
          className="start absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-[0_8px_24px_rgba(0,0,0,0.4)] opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100 transition-all duration-250 pointer-events-none"
        >
          <Play className="w-4.5 h-4.5 fill-current translate-x-[1px]" />
        </span>
        {/* Single Minimal Bottom-Right Duration Pill */}
        <span className="duration absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums text-white bg-black/68 backdrop-blur-sm pointer-events-none">
          {stamp(film.duration)}
        </span>
      </button>

      {/* Clean Full-Width Title + Muted Metadata + Chapters */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
        <h2 className="m-0 text-[15px] font-semibold leading-[1.4] tracking-[-0.012em] text-[var(--vs-ink)] line-clamp-2">
          <button
            type="button"
            data-watch={index}
            onPointerEnter={onWarm}
            onFocus={onWarm}
            onTouchStart={onWarm}
            onClick={() => onWatch(index)}
            className="bg-transparent border-0 p-0 m-0 text-left font-inherit text-inherit cursor-pointer hover:text-[var(--vs-accent)] transition-colors"
          >
            {film.title}
          </button>
        </h2>

        {(collectionLabel || maxH) && (
          <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-[var(--vs-ink-3)] min-w-0">
            {collectionLabel && (
              <a
                className="collection-link truncate text-[var(--vs-ink-2)] hover:text-[var(--vs-accent)] transition-colors no-underline"
                href={`#${film.collection}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectCollection(film.collection);
                }}
              >
                {collectionLabel}
              </a>
            )}
            {collectionLabel && maxH && <span className="opacity-50 shrink-0">·</span>}
            {maxH && <span className="shrink-0 tabular-nums">{maxH}p</span>}
          </div>
        )}

        {film.chapters.length > 0 && (
          <div className="moments flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-[var(--vs-border)]">
            {film.chapters.map((ch, chIdx) => (
              <button
                key={chIdx}
                type="button"
                data-watch={index}
                data-start={ch.time}
                onPointerEnter={onWarm}
                onFocus={onWarm}
                onTouchStart={onWarm}
                onClick={() => onWatch(index, ch.time)}
                className="vs-chip inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] cursor-pointer"
              >
                <span className="font-mono text-[11px] opacity-75 tabular-nums">{stamp(ch.time)}</span>
                {ch.title && <span>{ch.title}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
};
