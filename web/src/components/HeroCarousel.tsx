import React from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination, EffectFade } from 'swiper/modules';
import { Play, Sparkles, Clock } from 'lucide-react';
import type { FilmItem } from '../types';
import { stamp } from '../lib/format';

interface HeroCarouselProps {
  films: FilmItem[];
  collections: Record<string, string>;
  onWatch: (index: number, start?: number) => void;
  onWarm: () => void;
  hidden?: boolean;
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  films,
  collections,
  onWatch,
  onWarm,
  hidden = false,
}) => {
  const featured = films.slice(0, 5);
  if (!featured.length || hidden) return null;

  return (
    <section
      id="heroShowcase"
      aria-label="精选推荐"
      className="hero-showcase relative mb-6 md:mb-8 rounded-[22px] md:rounded-[26px] overflow-hidden shadow-[0_18px_46px_rgba(15,18,32,0.14)]"
    >
      <Swiper
        modules={[Autoplay, Pagination, EffectFade]}
        effect="fade"
        fadeEffect={{ crossFade: true }}
        speed={650}
        loop={featured.length > 1}
        autoplay={
          featured.length > 1
            ? { delay: 6000, disableOnInteraction: false, pauseOnMouseEnter: true }
            : false
        }
        pagination={
          featured.length > 1
            ? { clickable: true, bulletClass: 'hero-bullet', bulletActiveClass: 'hero-bullet-active' }
            : false
        }
        className="hero-swiper w-full"
      >
        {featured.map((film, idx) => {
          const maxH = film.levels[0] || '1080';
          const groupLabel = film.collection ? collections[film.collection] || '' : '';
          const posterHd = film.poster_hd || film.poster;

          return (
            <SwiperSlide key={film.id}>
              <div className="relative w-full min-h-[248px] sm:min-h-[296px] md:min-h-[360px] lg:min-h-[390px] bg-[#16171d] overflow-hidden flex items-end md:items-center">
                {/* Atmospheric Blurred Backdrop */}
                <img
                  src={posterHd}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== film.poster) img.src = film.poster;
                  }}
                  alt=""
                  loading="eager"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover scale-105 md:scale-110 md:blur-[26px] md:brightness-[0.46] md:saturate-[1.35] transition-transform duration-700"
                />

                {/* Cinematic Multi-Stop Scrim */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0d0e14]/92 via-[#0d0e14]/45 to-[#0d0e14]/15 md:bg-gradient-to-r md:from-[#0f1018]/90 md:via-[#0f1018]/58 md:to-[#0f1018]/24"
                />

                {/* Editorial 2-Column Content (Desktop) / Cinematic Bottom Overlay (Mobile) */}
                <div className="relative z-10 w-full px-5 pt-14 pb-11 sm:px-7 md:px-12 lg:px-16 md:py-10 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_210px] lg:grid-cols-[minmax(0,1fr)_250px] gap-6 md:gap-10 items-center">
                  <div className="min-w-0 flex flex-col items-start">
                    {/* Eyebrow Glass Metadata Chips */}
                    <div className="flex flex-wrap items-center gap-2 mb-2.5 md:mb-3">
                      {groupLabel && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide text-white/95 bg-white/16 backdrop-blur-md border border-white/20">
                          <Sparkles className="w-3 h-3 text-[#c7c2ff]" />
                          {groupLabel}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium text-white/85 bg-black/30 backdrop-blur-md border border-white/15">
                        {maxH}p HLS
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium text-white/85 bg-black/30 backdrop-blur-md border border-white/15">
                        <Clock className="w-3 h-3 opacity-80" />
                        {stamp(film.duration)}
                      </span>
                    </div>

                    {/* Title */}
                    <h2 className="m-0 text-[24px] sm:text-[30px] md:text-[36px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)] line-clamp-2">
                      {film.title}
                    </h2>

                    {/* Optional Chapters Teaser */}
                    {film.chapters.length > 0 && (
                      <div className="hidden sm:flex flex-wrap gap-1.5 mt-3.5 max-w-xl">
                        {film.chapters.slice(0, 3).map((ch, cIdx) => (
                          <button
                            key={cIdx}
                            type="button"
                            onPointerEnter={onWarm}
                            onTouchStart={onWarm}
                            onClick={() => onWatch(idx, ch.time)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] text-white/90 bg-white/12 hover:bg-white/22 backdrop-blur-md border border-white/18 transition-all cursor-pointer"
                          >
                            <span className="font-mono text-[11px] text-[#d3ceff]">{stamp(ch.time)}</span>
                            <span>{ch.title || '章节'}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* CTA Buttons */}
                    <div className="flex items-center gap-3 mt-4 md:mt-6">
                      <button
                        type="button"
                        data-hero-watch={idx}
                        onPointerEnter={onWarm}
                        onFocus={onWarm}
                        onTouchStart={onWarm}
                        onClick={() => onWatch(idx)}
                        className="inline-flex items-center gap-2 h-10 md:h-11 px-5 md:px-6 rounded-full bg-white text-[#1d1d1f] font-semibold text-[14px] md:text-[15px] shadow-[0_8px_24px_rgba(0,0,0,0.28)] hover:scale-[1.03] active:scale-[0.97] transition-transform cursor-pointer border-0"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>立即播放</span>
                      </button>
                      {film.chapters.length > 0 && (
                        <button
                          type="button"
                          onPointerEnter={onWarm}
                          onTouchStart={onWarm}
                          onClick={() => onWatch(idx, film.chapters[0].time)}
                          className="inline-flex items-center gap-1.5 h-10 md:h-11 px-4 md:px-5 rounded-full lg-glass-dark text-white/95 font-medium text-[13px] md:text-[14px] hover:bg-white/20 active:scale-[0.97] transition-all cursor-pointer"
                        >
                          <span>{film.chapters.length} 个精选章节</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Desktop Floating Right Poster Card (matching bainiaoshe.com editorial showcase) */}
                  <div className="hidden md:block">
                    <button
                      type="button"
                      onPointerEnter={onWarm}
                      onClick={() => onWatch(idx)}
                      aria-label={`播放 ${film.title}`}
                      className="group relative block w-full aspect-[16/10] lg:aspect-[4/3] rounded-[18px] overflow-hidden border border-white/25 shadow-[0_24px_54px_rgba(0,0,0,0.5)] bg-black/30 cursor-pointer p-0 transition-transform duration-500 ease-[cubic-bezier(.32,.72,0,1)] hover:scale-[1.03]"
                    >
                      <img
                        src={posterHd}
                        alt=""
                        loading="eager"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <span className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-white/10 pointer-events-none" />
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full text-[11px] font-medium text-white bg-black/55 backdrop-blur-md border border-white/15">
                        {stamp(film.duration)}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </SwiperSlide>
          );
        })}
      </Swiper>
    </section>
  );
};
