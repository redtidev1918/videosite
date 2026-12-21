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
      className="video-card group flex flex-col rounded-[18px] bg-white/85 backdrop-blur-md border border-black/[0.06] p-2.5 sm:p-3 shadow-[0_2px_10px_rgba(15,18,32,0.04)] hover:shadow-[0_14px_34px_rgba(15,18,32,0.10)] hover:-translate-y-0.5 transition-all duration-300 ease-[cubic-bezier(.32,.72,0,1)]"
    >
      <button
        type="button"
        className="cover relative block w-full aspect-video rounded-[12px] overflow-hidden bg-[#ececf0] border-0 p-0 cursor-pointer text-left"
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
          className="absolute inset-0 bg-gradient-to-t from-black/38 via-transparent to-transparent opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none"
        />
        {maxH && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide text-white/95 bg-black/45 backdrop-blur-md border border-white/18 pointer-events-none">
            {maxH}p
          </span>
        )}
        <span
          aria-hidden="true"
          className="start absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full lg-glass-dark flex items-center justify-center text-white shadow-[0_8px_24px_rgba(0,0,0,0.3)] opacity-90 group-hover:opacity-100 group-hover:scale-110 transition-all duration-300 pointer-events-none"
        >
          <Play className="w-4 h-4 fill-current translate-x-[1px]" />
        </span>
        <span className="duration absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums text-white bg-black/55 backdrop-blur-md border border-white/15 pointer-events-none">
          {stamp(film.duration)}
        </span>
      </button>

      <div className="pt-2.5 px-1 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <h2 className="m-0 text-[15px] sm:text-[16px] font-semibold leading-[1.35] tracking-[-0.015em] text-[#1d1d1f] line-clamp-2">
            <button
              type="button"
              data-watch={index}
              onPointerEnter={onWarm}
              onFocus={onWarm}
              onTouchStart={onWarm}
              onClick={() => onWatch(index)}
              className="bg-transparent border-0 p-0 m-0 text-left font-inherit text-inherit cursor-pointer hover:text-[#5b52d6] transition-colors"
            >
              {film.title}
            </button>
          </h2>
          {collectionLabel && (
            <a
              className="collection-link shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#5b52d6]/10 text-[#483fc4] hover:bg-[#5b52d6]/18 transition-colors no-underline"
              href={`#${film.collection}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectCollection(film.collection);
              }}
            >
              {collectionLabel}
            </a>
          )}
        </div>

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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] bg-[#f2f2f7] hover:bg-[#5b52d6]/12 text-[#3a3a3c] hover:text-[#483fc4] border border-black/[0.04] transition-colors cursor-pointer"
              >
                <span className="font-mono text-[11px] text-[#6e6e73]">{stamp(ch.time)}</span>
                {ch.title && <span>{ch.title}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
};
