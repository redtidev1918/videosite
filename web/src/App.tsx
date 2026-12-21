import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App as KonstaApp,
  Page,
  Tabbar,
  TabbarLink,
  ToolbarPane,
  Glass,
} from 'konsta/react';
import {
  Film,
  Layers,
  Globe,
  Search,
  X,
  LayoutGrid,
  GalleryHorizontalEnd,
  ChevronRight,
  ArrowLeft,
  Sun,
  Moon,
} from 'lucide-react';
import type { GalleryData } from './types';
import { readStorage, saveStorage, siteKey } from './lib/format';
import { warmPlayerBundle } from './lib/playerLoader';
import { initCoverSharpening } from './lib/coverSharpen';
import { RouteMenu } from './components/RouteMenu';
import { HeroCarousel } from './components/HeroCarousel';
import { PortfolioOverview } from './components/PortfolioOverview';
import { VideoCard } from './components/VideoCard';
import { MobileSheets } from './components/MobileSheets';
import { PlayerSheet, type ActivePlaybackRequest } from './components/PlayerSheet';

interface AppProps {
  data: GalleryData;
}

function getInitialTheme(): 'light' | 'dark' {
  const attr = document.documentElement.dataset.theme;
  if (attr === 'dark' || attr === 'light') return attr;
  const saved = readStorage('videosite.theme');
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function renderCreditLine(line: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const regex = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > last) parts.push(line.slice(last, match.index));
    parts.push(
      <a
        key={match.index}
        href={match[2]}
        target="_blank"
        rel="noreferrer"
        className="text-[var(--vs-ink-2)] underline underline-offset-3 decoration-[var(--vs-border-strong)] hover:text-[var(--vs-ink)] transition-colors"
      >
        {match[1]}
      </a>
    );
    last = match.index + match[0].length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts.length ? parts : line;
}

export const App: React.FC<AppProps> = ({ data }) => {
  const pageRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const brandAccent = data.brand?.accent || '';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (brandAccent) {
      document.documentElement.style.setProperty('--vs-accent', brandAccent);
      document.documentElement.style.setProperty('--color-primary', brandAccent);
    } else {
      document.documentElement.style.removeProperty('--vs-accent');
      document.documentElement.style.removeProperty('--color-primary');
    }
  }, [brandAccent]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      saveStorage('videosite.theme', next);
      return next;
    });
  }, []);

  const usedCollections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of data.films) {
      if (f.collection && data.collections[f.collection]) {
        counts.set(f.collection, (counts.get(f.collection) || 0) + 1);
      }
    }
    const items: Array<{ key: string; label: string; count: number }> = [
      { key: '', label: '全部', count: data.films.length },
    ];
    for (const [key, label] of Object.entries(data.collections)) {
      const count = counts.get(key) || 0;
      if (count > 0) items.push({ key, label, count });
    }
    return items;
  }, [data]);

  const hasCollections = usedCollections.length > 1;
  const maxFilmsInAnyCollection = useMemo(() => {
    const real = usedCollections.slice(1);
    return real.length ? Math.max(...real.map((c) => c.count)) : 0;
  }, [usedCollections]);

  const currentKey = siteKey(location);
  const hasOtherRoutes = useMemo(
    () => data.routes.some((r) => siteKey(r.url) !== currentKey),
    [data.routes, currentKey]
  );

  const readHashCollection = useCallback(() => {
    const raw = location.hash.replace(/^#/, '');
    return usedCollections.some((c) => c.key === raw) ? raw : '';
  }, [usedCollections]);

  const [activeCollection, setActiveCollection] = useState<string>(readHashCollection);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'shelf' | 'grid'>(() =>
    hasCollections && maxFilmsInAnyCollection >= 3 ? 'shelf' : 'grid'
  );
  const [mobileSearchOpen, setMobileSearchOpen] = useState<boolean>(false);
  const [mobileSheet, setMobileSheet] = useState<'collections' | 'routes' | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'collections' | 'routes'>('home');
  const [activePlayback, setActivePlayback] = useState<ActivePlaybackRequest | null>(null);

  useEffect(() => {
    const onHash = () => setActiveCollection(readHashCollection());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [readHashCollection]);

  const selectCollection = useCallback((key: string) => {
    setActiveCollection(key);
    const nextHash = key ? `#${key}` : '';
    if (location.hash !== nextHash) {
      history.replaceState(null, '', location.pathname + location.search + nextHash);
    }
    pageRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    return initCoverSharpening(document);
  }, []);

  useEffect(() => {
    const navConn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (
      window.matchMedia('(min-width: 960px) and (pointer: fine)').matches &&
      !navConn?.saveData &&
      'requestIdleCallback' in window
    ) {
      const id = window.requestIdleCallback(
        () => {
          if (!document.hidden) warmPlayerBundle();
        },
        { timeout: 1200 }
      );
      return () => window.cancelIdleCallback(id);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const videoId = params.get('video');
    const legacy = params.get('film');
    const filmIdx = videoId
      ? data.films.findIndex((f) => f.id === videoId)
      : legacy && /^\d+$/.test(legacy)
        ? Number(legacy)
        : -1;
    if (filmIdx >= 0 && filmIdx < data.films.length) {
      const t = Number(params.get('t'));
      setActivePlayback({
        index: filmIdx,
        start: Number.isFinite(t) ? Math.max(0, t) : 0,
        paused: params.has('paused'),
        token: Date.now(),
      });
      for (const k of ['film', 'video', 't', 'paused']) params.delete(k);
      const q = params.toString();
      history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash);
    }
  }, [data.films]);

  const handleWatch = useCallback((index: number, start?: number) => {
    setMobileSheet(null);
    setActiveTab('home');
    setActivePlayback({
      index,
      start,
      paused: false,
      token: Date.now(),
    });
  }, []);

  const handleClosePlayer = useCallback(() => {
    setActivePlayback(null);
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleMap = useMemo(() => {
    return data.films.map((film) => {
      const inCol = !activeCollection || film.collection === activeCollection;
      if (!inCol) return false;
      if (!normalizedQuery) return true;
      const haystack = [film.title, film.summary || '', ...film.chapters.map((c) => c.title)]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [data.films, activeCollection, normalizedQuery]);

  const visibleCount = useMemo(() => visibleMap.filter(Boolean).length, [visibleMap]);
  const isFiltered = Boolean(activeCollection || normalizedQuery);
  const hasPortfolio = Boolean(data.portfolio && data.portfolio.projects.length > 0);
  const showPortfolioOverview = hasPortfolio && !isFiltered;
  const activeProject = useMemo(
    () => (activeCollection ? data.portfolio?.projects.find((p) => p.key === activeCollection) ?? null : null),
    [data.portfolio, activeCollection]
  );

  // Only show the large Hero banner when explicitly enabled (hero: true) or on rich galleries (>= 5 films) without portfolio mode.
  const showHero =
    !showPortfolioOverview &&
    !isFiltered &&
    (data.hero === true || (data.hero !== false && data.films.length >= 5));

  const canToggleShelf = !hasPortfolio && hasCollections && maxFilmsInAnyCollection >= 2;
  const showShelves = !showPortfolioOverview && hasCollections && !isFiltered && viewMode === 'shelf';

  const shelfGroups = useMemo(() => {
    if (!showShelves) return [];
    const groups: Array<{
      key: string;
      label: string;
      items: Array<{ film: typeof data.films[number]; index: number }>;
    }> = [];
    for (const [key, label] of Object.entries(data.collections)) {
      const items = data.films
        .map((film, index) => ({ film, index }))
        .filter(({ film }) => film.collection === key);
      if (items.length) groups.push({ key, label, items });
    }
    const ungrouped = data.films
      .map((film, index) => ({ film, index }))
      .filter(({ film }) => !film.collection || !data.collections[film.collection]);
    if (ungrouped.length) groups.push({ key: '', label: '更多视频', items: ungrouped });
    return groups;
  }, [showShelves, data]);

  const brandName = data.brand?.name || data.portfolio?.name || data.title;
  const brandMark = data.brand?.mark || 'none';
  const brandLinks = useMemo(() => {
    const list = [...(data.brand?.links || [])];
    if (!list.length && data.portfolio?.github) {
      list.push({ label: 'GitHub', url: data.portfolio.github });
    }
    return list;
  }, [data.brand, data.portfolio]);

  return (
    <KonstaApp theme="ios" dark={theme === 'dark'} safeAreas className="k-ios-app">
      <div data-vaul-drawer-wrapper="" className="vs-page-wrap h-full w-full relative">
        <Page ref={pageRef} className="gallery-page">
          {/* Unified Compact Single-Row Sticky Header */}
          <header className="vs-header site-header">
            <div className="mx-auto w-full max-w-[1280px] h-14 md:h-[60px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    selectCollection('');
                    setSearchQuery('');
                  }}
                  className={`vs-brand-btn bg-transparent border-0 p-0 m-0 inline-flex items-center gap-3 text-left cursor-pointer min-w-0 ${
                    data.brand?.name || data.portfolio?.name ? 'is-wordmark' : ''
                  }`}
                >
                  {brandMark === 'slashes' && <span className="vs-brand-slashes" aria-hidden="true" />}
                  {brandMark === 'dot' && <span className="vs-brand-dot" aria-hidden="true" />}
                  <span className="truncate">{brandName}</span>
                </button>
                {!hasPortfolio && (
                  <span className="hidden sm:inline text-[12px] font-medium text-[var(--vs-ink-3)] tabular-nums shrink-0">
                    {isFiltered ? `${visibleCount} / ${data.films.length}` : `${data.films.length} 部`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {data.films.length > 1 && !showPortfolioOverview && (
                  <div className="hidden md:flex items-center relative">
                    <Search className="w-3.5 h-3.5 text-[var(--vs-ink-3)] absolute left-3 pointer-events-none" />
                    <input
                      id="gallerySearch"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜索视频或章节"
                      aria-label="搜索视频或章节"
                      autoComplete="off"
                      className="vs-search-input h-9 w-[184px] focus:w-[236px] pl-8.5 pr-3 rounded-full text-[13px] outline-none"
                    />
                  </div>
                )}

                {brandLinks.map((item) => (
                  <a
                    key={item.url}
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="hidden sm:inline-flex items-center text-[13px] font-semibold text-[var(--vs-ink-2)] hover:text-[var(--vs-ink)] no-underline hover:underline underline-offset-4 px-1.5"
                  >
                    {item.label}
                  </a>
                ))}

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
                  title={theme === 'dark' ? '浅色模式' : '深色模式'}
                  className="vs-icon-btn w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                <RouteMenu
                  routes={data.routes}
                  activeCollection={activeCollection}
                  variant="light"
                />
              </div>
            </div>
          </header>

          {/* Main Unified Editorial Shell */}
          <div className="page-shell mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-5 md:pt-7 pb-28 md:pb-16">
            {/* Mode A: Portfolio Overview (all projects immediately above the fold) */}
            {showPortfolioOverview && data.portfolio && (
              <PortfolioOverview
                portfolio={data.portfolio}
                films={data.films}
                onWatch={handleWatch}
                onWarm={warmPlayerBundle}
                onSelectCollection={selectCollection}
              />
            )}

            {/* Mode B: Project Detail Breadcrumb & Summary (same unified typography as overview) */}
            {hasPortfolio && activeCollection && (
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => selectCollection('')}
                  className="inline-flex items-center gap-1.5 mb-3 text-[13px] font-medium text-[var(--vs-ink-2)] hover:text-[var(--vs-ink)] bg-transparent border-0 p-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回作品总览</span>
                </button>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h1 className="m-0 text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--vs-ink)]">
                    {activeProject?.name || data.collections[activeCollection]}
                  </h1>
                  {activeProject && (activeProject.label || activeProject.genre) && (
                    <span className="text-[13px] text-[var(--vs-ink-3)]">
                      {activeProject.label}
                      {activeProject.label && activeProject.genre ? ' / ' : ''}
                      {activeProject.genre}
                    </span>
                  )}
                </div>
                {activeProject?.description && (
                  <p className="mt-2 mb-0 text-[14px] text-[var(--vs-ink-2)] max-w-2xl leading-relaxed">
                    {activeProject.description}
                  </p>
                )}
              </div>
            )}

            {/* Optional Widescreen Hero (only when hero:true or >=5 films without portfolio) */}
            {showHero && (
              <HeroCarousel
                films={data.films}
                collections={data.collections}
                onWatch={handleWatch}
                onWarm={warmPlayerBundle}
                hidden={isFiltered}
              />
            )}

            {/* Gallery Heading when brand name differs from gallery title */}
            {!hasPortfolio && !showHero && !isFiltered && brandName !== data.title && (
              <div className="flex items-baseline gap-3 mb-5">
                <h1 className="m-0 text-[24px] sm:text-[28px] font-bold tracking-[-0.03em] text-[var(--vs-ink)]">
                  {data.title}
                </h1>
                <span className="text-[13px] text-[var(--vs-ink-3)] tabular-nums">
                  {data.films.length} 部作品
                </span>
              </div>
            )}

            {/* Spaced Pill Collection Filter Bar (hidden on Portfolio Overview to keep home focused) */}
            {hasCollections && !showPortfolioOverview && (
              <div className="mb-5 md:mb-6 flex items-center justify-between gap-3 flex-wrap">
                <nav
                  aria-label="作品分组"
                  className="collections flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full py-0.5"
                >
                  {usedCollections.map((col) => {
                    const isActive = activeCollection === col.key;
                    return (
                      <button
                        key={col.key || '__all'}
                        type="button"
                        aria-current={isActive ? 'true' : undefined}
                        onClick={() => selectCollection(col.key)}
                        className={`vs-pill-tab shrink-0 h-9 px-4 rounded-full text-[13px] font-medium whitespace-nowrap cursor-pointer ${
                          isActive ? 'is-active' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        {col.key && (
                          <span className="ml-1.5 text-[11px] opacity-65 tabular-nums">{col.count}</span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                <div className="flex items-center gap-3 ml-auto">
                  <span className="hidden sm:inline text-[13px] text-[var(--vs-ink-3)] tabular-nums">
                    {isFiltered
                      ? `显示 ${visibleCount} / ${data.films.length} 部`
                      : `共 ${data.films.length} 部作品`}
                  </span>
                  {canToggleShelf && !isFiltered && (
                    <div
                      role="group"
                      aria-label="布局视图"
                      className="inline-flex items-center p-0.5 rounded-full bg-[var(--vs-surface-subtle)] border border-[var(--vs-border)]"
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-pressed={viewMode === 'grid'}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium border-0 cursor-pointer transition-all ${
                          viewMode === 'grid'
                            ? 'bg-[var(--vs-surface)] text-[var(--vs-ink)] shadow-xs'
                            : 'bg-transparent text-[var(--vs-ink-3)] hover:text-[var(--vs-ink)]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>网格</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('shelf')}
                        aria-pressed={viewMode === 'shelf'}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium border-0 cursor-pointer transition-all ${
                          viewMode === 'shelf'
                            ? 'bg-[var(--vs-surface)] text-[var(--vs-ink)] shadow-xs'
                            : 'bg-transparent text-[var(--vs-ink-3)] hover:text-[var(--vs-ink)]'
                        }`}
                      >
                        <GalleryHorizontalEnd className="w-3.5 h-3.5" />
                        <span>书架</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mobile Active Filter Banner */}
            {isFiltered && !activeProject && (
              <div className="mb-4 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[var(--vs-surface)] border border-[var(--vs-border)] text-[13px] text-[var(--vs-ink-2)] md:hidden">
                <span className="truncate">
                  {activeCollection ? `分组：${data.collections[activeCollection]}` : ''}
                  {activeCollection && normalizedQuery ? ' · ' : ''}
                  {normalizedQuery ? `搜索：“${searchQuery}”` : ''}
                  {` (${visibleCount})`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    selectCollection('');
                    setSearchQuery('');
                  }}
                  className="shrink-0 text-[var(--vs-ink)] font-semibold bg-transparent border-0 cursor-pointer p-0"
                >
                  清除
                </button>
              </div>
            )}

            {/* Unified Frameless Film Grid OR Shelves (when not in Portfolio Overview) */}
            {!showPortfolioOverview && (
              showShelves ? (
                <main className="space-y-9">
                  {shelfGroups.map((group) => (
                    <section key={group.key || '__ungrouped'} className="shelf-section">
                      <div className="flex items-baseline justify-between gap-3 mb-4">
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <h3 className="m-0 text-[19px] sm:text-[21px] font-semibold tracking-[-0.02em] text-[var(--vs-ink)] truncate">
                            {group.label}
                          </h3>
                          <span className="text-[12px] text-[var(--vs-ink-3)] tabular-nums shrink-0">
                            {group.items.length} 部
                          </span>
                        </div>
                        {group.key && (
                          <button
                            type="button"
                            onClick={() => selectCollection(group.key)}
                            className="inline-flex items-center gap-0.5 text-[13px] font-medium text-[var(--vs-ink-2)] hover:text-[var(--vs-ink)] bg-transparent border-0 p-0 cursor-pointer shrink-0"
                          >
                            <span>查看全部</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <div className="shelf-track grid grid-flow-col auto-cols-[78vw] sm:auto-cols-[310px] lg:auto-cols-[360px] gap-5 sm:gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
                        {group.items.map(({ film, index }) => (
                          <VideoCard
                            key={film.id}
                            film={film}
                            index={index}
                            collectionLabel={film.collection ? data.collections[film.collection] || '' : ''}
                            hidden={false}
                            onWatch={handleWatch}
                            onWarm={warmPlayerBundle}
                            onSelectCollection={selectCollection}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </main>
              ) : (
                <main className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
                  {data.films.map((film, idx) => (
                    <VideoCard
                      key={film.id}
                      film={film}
                      index={idx}
                      collectionLabel={film.collection ? data.collections[film.collection] || '' : ''}
                      hidden={!visibleMap[idx]}
                      onWatch={handleWatch}
                      onWarm={warmPlayerBundle}
                      onSelectCollection={selectCollection}
                    />
                  ))}
                </main>
              )
            )}

            {!showPortfolioOverview && visibleCount === 0 && data.films.length > 0 && (
              <div
                id="galleryEmpty"
                className="my-14 py-12 px-6 text-center rounded-[18px] bg-[var(--vs-surface)] border border-[var(--vs-border)] text-[var(--vs-ink-3)]"
              >
                <p className="m-0 text-[15px] font-medium text-[var(--vs-ink)]">未找到匹配的视频或章节</p>
                <button
                  type="button"
                  onClick={() => {
                    selectCollection('');
                    setSearchQuery('');
                  }}
                  className="mt-3 px-4 py-1.5 rounded-full bg-[var(--vs-pill-active-bg)] text-[var(--vs-pill-active-ink)] text-[13px] font-medium border-0 cursor-pointer"
                >
                  显示全部作品
                </button>
              </div>
            )}

            {/* Unified Credits Footer (aligned to the exact 1280px shell) */}
            {data.credits.length > 0 && (
              <footer className="credits mt-14 pt-6 border-t border-[var(--vs-border)] text-[13px] text-[var(--vs-ink-3)] space-y-1.5">
                <h2 className="m-0 mb-2 text-[13px] font-semibold text-[var(--vs-ink-2)]">致谢 / Credits</h2>
                {data.credits.map((line, i) => (
                  <p key={i} className="m-0 leading-relaxed">
                    {renderCreditLine(line)}
                  </p>
                ))}
              </footer>
            )}
          </div>

          {/* Mobile Bottom Floating Frosted Dock (Konsta UI v5 Tabbar + ToolbarPane + Search Orb) */}
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 pointer-events-none">
            {mobileSearchOpen ? (
              <div className="px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2 pointer-events-auto">
                <Glass className="lg-mobile-searchbar flex items-center gap-2.5 h-14 px-4 rounded-full">
                  <Search className="w-4.5 h-4.5 text-[var(--vs-ink-2)] shrink-0" />
                  <input
                    ref={mobileSearchRef}
                    id="mobileSearchInput"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索视频或章节…"
                    aria-label="移动端搜索"
                    autoComplete="off"
                    className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[15px] text-[var(--vs-ink)] placeholder:text-[var(--vs-ink-3)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="清空"
                      onClick={() => setSearchQuery('')}
                      className="w-6 h-6 rounded-full bg-[var(--vs-surface-subtle)] flex items-center justify-center text-[var(--vs-ink-2)] border-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setMobileSearchOpen(false);
                    }}
                    className="text-[14px] font-semibold text-[var(--vs-ink)] bg-transparent border-0 cursor-pointer shrink-0 pl-1"
                  >
                    取消
                  </button>
                </Glass>
              </div>
            ) : (
              <Tabbar icons labels className="pointer-events-auto lg-floating-tabbar">
                <ToolbarPane className="lg-dock-pane">
                  <TabbarLink
                    active={activeTab === 'home'}
                    onClick={() => {
                      setActiveTab('home');
                      setMobileSheet(null);
                      selectCollection('');
                    }}
                    icon={<Film className="w-5.5 h-5.5" />}
                    label={hasPortfolio ? '作品' : '片库'}
                  />
                  {hasCollections && (
                    <TabbarLink
                      active={activeTab === 'collections'}
                      onClick={() => {
                        setActiveTab('collections');
                        setMobileSheet('collections');
                      }}
                      icon={<Layers className="w-5.5 h-5.5" />}
                      label="分组"
                    />
                  )}
                  {hasOtherRoutes && (
                    <TabbarLink
                      active={activeTab === 'routes'}
                      onClick={() => {
                        setActiveTab('routes');
                        setMobileSheet('routes');
                      }}
                      icon={<Globe className="w-5.5 h-5.5" />}
                      label="线路"
                    />
                  )}
                </ToolbarPane>

                {data.films.length > 1 && (
                  <Glass className="lg-search-orb w-16 h-16 shrink-0 rounded-full flex items-center justify-center">
                    <button
                      type="button"
                      aria-label="搜索视频"
                      onClick={() => {
                        setMobileSearchOpen(true);
                        requestAnimationFrame(() => mobileSearchRef.current?.focus());
                      }}
                      className="w-full h-full rounded-full flex items-center justify-center text-[var(--vs-ink)] bg-transparent border-0 cursor-pointer active:scale-95 transition-transform"
                    >
                      <Search className="w-5.5 h-5.5 stroke-[2.2]" />
                    </button>
                  </Glass>
                )}
              </Tabbar>
            )}
          </div>
        </Page>
      </div>

      {/* Vaul iOS Spring Bottom Sheets */}
      <MobileSheets
        mode={mobileSheet}
        onClose={() => {
          setMobileSheet(null);
          setActiveTab('home');
        }}
        collections={usedCollections}
        activeCollection={activeCollection}
        onSelectCollection={selectCollection}
        routes={data.routes}
      />

      {/* Vaul Full-Sheet / Cinema Modal Player + Artplayer 5 + Lazy hls.js */}
      <PlayerSheet
        films={data.films}
        routes={data.routes}
        activeRequest={activePlayback}
        accentColor={brandAccent || undefined}
        onClose={handleClosePlayer}
      />
    </KonstaApp>
  );
};
