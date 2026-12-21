import React from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import type { FilmItem, PortfolioConfig } from '../types';
import { stamp } from '../lib/format';

interface PortfolioOverviewProps {
  portfolio: PortfolioConfig;
  films: FilmItem[];
  onWatch: (index: number, start?: number) => void;
  onWarm: () => void;
  onSelectCollection: (key: string) => void;
}

export const PortfolioOverview: React.FC<PortfolioOverviewProps> = ({
  portfolio,
  films,
  onWatch,
  onWarm,
  onSelectCollection,
}) => {
  return (
    <section className="portfolio-overview pt-2 md:pt-6">
      <div className="flex items-baseline gap-3.5 mb-5 md:mb-7">
        <h2 className="m-0 text-[24px] sm:text-[30px] md:text-[34px] font-bold tracking-[-0.03em] leading-[1.15] text-[var(--vs-ink)]">
          {portfolio.heading}
        </h2>
        {portfolio.subtitle && (
          <span className="text-[12px] sm:text-[13px] font-medium text-[var(--vs-ink-3)]">
            {portfolio.subtitle}
          </span>
        )}
      </div>

      <div className="portfolio-projects">
        {portfolio.projects.map((project) => {
          const primaryIdx = films.findIndex((f) => f.id === project.primary);
          if (primaryIdx === -1) return null;
          const film = films[primaryIdx];
          const secondaryIdx = project.secondary
            ? films.findIndex((f) => f.id === project.secondary)
            : -1;
          const posterS = film.poster_s || film.poster;
          const posterHd = film.poster_hd || film.poster;

          return (
            <article
              key={project.key}
              className="portfolio-project group"
              data-collection={project.key}
              data-portfolio-project={project.key}
            >
              {/* Whole cover is clickable to play; tiny 34px Liquid Glass play orb + whisper duration */}
              <button
                type="button"
                className="cover vs-cover-frame portfolio-cover"
                data-watch={primaryIdx}
                aria-label={`播放 ${project.name}`}
                onPointerEnter={onWarm}
                onFocus={onWarm}
                onTouchStart={onWarm}
                onClick={() => onWatch(primaryIdx)}
              >
                <img
                  src={posterS}
                  data-hd={posterHd}
                  data-fallback={film.poster}
                  loading="eager"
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

              <div className="portfolio-project-copy">
                <h3 className="m-0 text-[18px] sm:text-[22px] md:text-[24px] font-bold tracking-[-0.03em] leading-[1.18] text-[var(--vs-ink)]">
                  <a
                    href={`#${project.key}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectCollection(project.key);
                    }}
                    className="inline-flex items-center gap-1.5 text-inherit no-underline hover:underline underline-offset-4 decoration-[var(--vs-border-strong)]"
                  >
                    <span>{project.name}</span>
                    <ArrowUpRight className="w-4 h-4 text-[var(--vs-ink-3)] shrink-0" aria-hidden="true" />
                  </a>
                </h3>

                {(project.label || project.genre) && (
                  <p className="mt-1 mb-0 text-[12px] sm:text-[13px] text-[var(--vs-ink-3)]">
                    {project.label}
                    {project.label && project.genre && <span className="opacity-55 px-1">/</span>}
                    {project.genre}
                  </p>
                )}

                {project.description && (
                  <p className="mt-2 mb-0 text-[13px] sm:text-[14px] leading-[1.52] text-[var(--vs-ink-2)]">
                    {project.description}
                  </p>
                )}

                {secondaryIdx >= 0 && (
                  <button
                    type="button"
                    data-watch={secondaryIdx}
                    onPointerEnter={onWarm}
                    onTouchStart={onWarm}
                    onClick={() => onWatch(secondaryIdx)}
                    className="mt-2 inline-flex items-center gap-1.5 py-1 text-[12px] sm:text-[13px] font-semibold text-[var(--vs-ink)] hover:underline underline-offset-4 bg-transparent border-0 cursor-pointer p-0"
                  >
                    <span>{project.secondaryLabel || '完整演示'}</span>
                    <time className="font-normal text-[var(--vs-ink-3)] tabular-nums">
                      {stamp(films[secondaryIdx].duration)}
                    </time>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--vs-ink-3)]" aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
