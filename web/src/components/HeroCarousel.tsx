import React from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination, EffectFade } from 'swiper/modules';
import { Play, Clock } from 'lucide-react';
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
      className="hero-showcase relative mb-6 md:mb-7 rounded-[20px] md:rounded-[24px] overflow-hidden bg-[#0c0d12]"
    >
      <Swiper
        modules={[Autoplay, Pagination, EffectFade]}
        effect="fade"
        fadeEffect={{ crossFade: true }}
        speed={600}
        loop={featured.length > 1}
        autoplay={
          featured.length > 1
            ? { delay: 6500, disableOnInteraction: false, pauseOnMouseEnter: true }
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
              <div className="relative w-full min-h-[270px] sm:min-h-[320px] md:h-[370px] lg:h-[410px] bg-[#0b0c11] overflow-hidden flex items-end md:items-center">
                {/* Subtle left ambient glow from cover palette */}
                <img
                  src={posterHd}
                  alt=""
                  aria-hidden="true"
                  loading="eager"
                  decoding="async"
                  className="hidden md:block absolute inset-y-0 left-0 w-[55%] h-full object-cover scale-115 blur-[56px] opacity-30 saturate-150 pointer-events-none"
                />

                {/* Sharp Widescreen HD Visual (full bleed on mobile, right 70% showcase on desktop) */}
                <div className="absolute inset-0 md:left-[28%] lg:left-[30%] overflow-hidden">
                  <img
                    src={posterHd}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== film.poster) img.src = film.poster;
                    }}
                    alt=""
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                </div>

                {/* Desktop Silky Left-to-Right Cinema Gradient Scrim */}
                <div
                  aria-hidden="true"
                  className="hidden md:block absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(90deg, #0b0c11 0%, #0b0c11 26%, rgba(11,12,17,0.92) 40%, rgba(11,12,17,0.48) 58%, rgba(11,12,17,0.10) 82%, rgba(11,12,17,0.18) 100%)',
                  }}
                />
                {/* Bottom subtle vignette on both mobile & desktop for clean pagination readability */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(0deg, rgba(10,11,16,0.92) 0%, rgba(10,11,16,0.52) 44%, rgba(10,11,16,0.10) 100%)',
                  }}
                />

                {/* Editorial Left Content Overlay */}
                <div className="relative z-10 w-full px-5 pt-16 pb-12 sm:px-7 md:px-10 lg:px-12 md:py-10">
                  <div className="max-w-[520px] flex flex-col items-start">
                    {/* Clean Eyebrow Metadata Line */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mb-2.5 text-[12px] font-medium text-white/75">
                      {groupLabel && (
                        <span className="inline-flex items-center gap-1.5 text-white/95">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--vs-accent)]" />
                          {groupLabel}
                        </span>
                      )}
                      {groupLabel && <span className="opacity-40">·</span>}
                      <span>{maxH}p HLS</span>
                      <span className="opacity-40">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3 h-3 opacity-75" />
                        {stamp(film.duration)}
                      </span>
                    </div>

                    {/* Refined Editorial Headline (600 weight avoids chunky CJK bold) */}
                    <h2 className="m-0 text-[22px] sm:text-[28px] md:text-[32px] lg:text-[36px] font-semibold tracking-[-0.025em] leading-[1.22] text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)] line-clamp-2">
                      {film.title}
                    </h2>

                    {/* Chapters Quick Preview */}
                    {film.chapters.length > 0 && (
                      <div className="hidden sm:flex flex-wrap gap-1.5 mt-3.5">
                        {film.chapters.slice(0, 4).map((ch, cIdx) => (
                          <button
                            key={cIdx}
                            type="button"
                            onPointerEnter={onWarm}
                            onTouchStart={onWarm}
                            onClick={() => onWatch(idx, ch.time)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] text-white/88 bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/14 transition-colors cursor-pointer"
                          >
                            <span className="font-mono text-[11px] text-[#b9b4ff] tabular-nums">
                              {stamp(ch.time)}
                            </span>
                            <span>{ch.title || '章节'}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* High-Contrast Primary Play CTA */}
                    <div className="flex items-center gap-3 mt-4 md:mt-6">
                      <button
                        type="button"
                        data-hero-watch={idx}
                        onPointerEnter={onWarm}
                        onFocus={onWarm}
                        onTouchStart={onWarm}
                        onClick={() => onWatch(idx)}
                        style={{ backgroundColor: '#ffffff', color: '#0b0c10' }}
                        className="inline-flex items-center gap-2 h-10 md:h-11 px-5 md:px-6 rounded-full font-semibold text-[14px] shadow-[0_8px_24px_rgba(0,0,0,0.36)] hover:opacity-95 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer border-0"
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
                          className="inline-flex items-center gap-1.5 h-10 md:h-11 px-4 md:px-5 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/18 text-white/95 font-medium text-[13px] transition-colors cursor-pointer"
                        >
                          <span>{film.chapters.length} 个精选章节</span>
                        </button>
                      )}
                    </div>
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
