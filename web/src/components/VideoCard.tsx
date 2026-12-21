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
      className="video-card snap-start group flex flex-col min-w-0"
    >
      {/* Unified Frameless Cover + Jewel-like 34px Liquid Glass Play Orb + Whisper Duration */}
      <button
        type="button"
        className="cover vs-cover-frame aspect-[16/10] w-full"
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
          className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(.32,.72,0,1)] group-hover:scale-[1.03]"
        />
        <span className="vs-cover-scrim" aria-hidden="true" />
        <span className="vs-play-orb" aria-hidden="true">
          <Play className="w-3.5 h-3.5 fill-current translate-x-[1px]" />
        </span>
        <span className="vs-duration-tag">{stamp(film.duration)}</span>
      </button>

      {/* Clean Frameless Editorial Typography Matching Portfolio Overview */}
      <div className="pt-3 flex-1 flex flex-col min-w-0">
        <h2 className="m-0 text-[16px] sm:text-[17px] font-semibold leading-[1.35] tracking-[-0.02em] text-[var(--vs-ink)] line-clamp-2">
          <button
            type="button"
            data-watch={index}
            onPointerEnter={onWarm}
            onFocus={onWarm}
            onTouchStart={onWarm}
            onClick={() => onWatch(index)}
            className="bg-transparent border-0 p-0 m-0 text-left font-inherit text-inherit cursor-pointer hover:underline underline-offset-4 decoration-[var(--vs-border-strong)]"
          >
            {film.title}
          </button>
        </h2>

        {(collectionLabel || maxH) && (
          <div className="mt-1 flex items-center gap-1.5 text-[12px] sm:text-[13px] text-[var(--vs-ink-3)] min-w-0">
            {collectionLabel && (
              <a
                className="collection-link truncate text-[var(--vs-ink-2)] hover:text-[var(--vs-ink)] hover:underline underline-offset-3 transition-colors no-underline"
                href={`#${film.collection}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectCollection(film.collection);
                }}
              >
                {collectionLabel}
              </a>
            )}
            {collectionLabel && maxH && <span className="opacity-50 shrink-0">/</span>}
            {maxH && <span className="shrink-0 tabular-nums">{maxH}p</span>}
          </div>
        )}

        {film.summary && (
          <p className="mt-1.5 mb-0 text-[13px] leading-[1.5] text-[var(--vs-ink-2)] line-clamp-2">
            {film.summary}
          </p>
        )}

        {film.chapters.length > 0 && (
          <div className="moments flex flex-wrap gap-1.5 mt-2.5">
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
                <span className="font-mono text-[11px] opacity-70 tabular-nums">{stamp(ch.time)}</span>
                {ch.title && <span>{ch.title}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
};
