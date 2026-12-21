import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App as KonstaApp,
  Page,
  Navbar,
  Tabbar,
  TabbarLink,
  ToolbarPane,
  Glass,
  Segmented,
  SegmentedButton,
} from 'konsta/react';
import { Film, Layers, Globe, Search, X, LayoutGrid, GalleryHorizontalEnd, ChevronRight } from 'lucide-react';
import type { GalleryData } from './types';
import { siteKey } from './lib/format';
import { warmPlayerBundle } from './lib/playerLoader';
import { initCoverSharpening } from './lib/coverSharpen';
import { RouteMenu } from './components/RouteMenu';
import { HeroCarousel } from './components/HeroCarousel';
import { VideoCard } from './components/VideoCard';
import { MobileSheets } from './components/MobileSheets';
import { PlayerSheet, type ActivePlaybackRequest } from './components/PlayerSheet';

interface AppProps {
  data: GalleryData;
}

export const App: React.FC<AppProps> = ({ data }) => {
  const pageRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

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
  const [viewMode, setViewMode] = useState<'shelf' | 'grid'>(() => (hasCollections ? 'shelf' : 'grid'));
  const [mobileSearchOpen, setMobileSearchOpen] = useState<boolean>(false);
  const [mobileSheet, setMobileSheet] = useState<'collections' | 'routes' | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'collections' | 'routes'>('home');
  const [activePlayback, setActivePlayback] = useState<ActivePlaybackRequest | null>(null);

  // Sync URL hash <-> active collection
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
  }, []);

  // Progressive dual-tier WebP cover sharpening
  useEffect(() => {
    return initCoverSharpening(document);
  }, []);

  // Desktop idle pre-warming of player bundle (zero impact on mobile bandwidth)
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

  // Open film from URL parameters (?film=0&video=id&t=3&paused=1#collection)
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

  // Filter visibility per film
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleMap = useMemo(() => {
    return data.films.map((film) => {
      const inCol = !activeCollection || film.collection === activeCollection;
      if (!inCol) return false;
      if (!normalizedQuery) return true;
      const haystack = [film.title, ...film.chapters.map((c) => c.title)].join(' ').toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [data.films, activeCollection, normalizedQuery]);

  const visibleCount = useMemo(() => visibleMap.filter(Boolean).length, [visibleMap]);
  const isFiltered = Boolean(activeCollection || normalizedQuery);
  const showShelves = hasCollections && !isFiltered && viewMode === 'shelf';

  const shelfGroups = useMemo(() => {
    if (!showShelves) return [];
    const groups: Array<{ key: string; label: string; items: Array<{ film: typeof data.films[number]; index: number }> }> = [];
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

  return (
    <KonstaApp theme="ios" safeAreas className="k-ios-app">
      {/* Vaul scales this wrapper smoothly like native iOS 26 when a bottom sheet opens */}
      <div data-vaul-drawer-wrapper="" className="h-full w-full relative bg-[#f5f6f8]">
        <Page ref={pageRef} className="gallery-page bg-[#f5f6f8]">
          {/* Konsta UI v5 iOS 26 Large Title Translucent Liquid Glass Navbar (rendered as <header>) */}
          <Navbar
            component="header"
            large
            transparent
            centerTitle={false}
            title={data.title}
            subtitle={`${isFiltered ? `${visibleCount} / ` : ''}${data.films.length} 部视频`}
            className="site-header"
            bgClassName="navbar-glass-bg"
            innerClassName="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-10 !justify-between"
            titleClassName="mr-auto"
            rightClassName={!hasOtherRoutes ? 'hidden md:flex' : ''}
            right={
              data.films.length > 1 || hasOtherRoutes ? (
                <div className="flex items-center gap-2 px-1">
                  {data.films.length > 1 && (
                    <div className="hidden md:flex items-center relative">
                      <Search className="w-3.5 h-3.5 text-[#6e6e73] absolute left-2.5 pointer-events-none" />
                      <input
                        id="gallerySearch"
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="搜索视频或章节"
                        aria-label="搜索视频或章节"
                        autoComplete="off"
                        className="h-8 w-[176px] focus:w-[220px] pl-8 pr-3 rounded-full text-[13px] text-[#1d1d1f] placeholder:text-[#86868b] bg-transparent border-0 outline-none transition-all duration-300"
                      />
                    </div>
                  )}
                  <RouteMenu
                    routes={data.routes}
                    activeCollection={activeCollection}
                    variant="light"
                  />
                </div>
              ) : undefined
            }
          />

          {/* Main Editorial Page Container */}
          <div className="page-shell mx-auto w-full max-w-[1240px] px-4 sm:px-6 lg:px-10 pt-2 pb-28 md:pb-16">
            {/* Swiper 14 Editorial Hero Showcase */}
            <HeroCarousel
              films={data.films}
              collections={data.collections}
              onWatch={handleWatch}
              onWarm={warmPlayerBundle}
              hidden={isFiltered}
            />

            {/* Konsta UI v5 iOS 26 Segmented Collection Switcher + Shelf/Grid Toggle */}
            {hasCollections && (
              <div className="mb-5 md:mb-6 flex items-center justify-between gap-3 flex-wrap">
                <div className="w-full sm:w-auto max-w-full overflow-x-auto no-scrollbar">
                  <Segmented
                    strong
                    rounded
                    className="collections !w-auto min-w-[240px] max-w-full bg-black/[0.055]"
                  >
                    {usedCollections.map((col) => (
                      <SegmentedButton
                        key={col.key || '__all'}
                        active={activeCollection === col.key}
                        onClick={() => selectCollection(col.key)}
                        className="px-4 whitespace-nowrap !text-[13px]"
                      >
                        {col.label}
                      </SegmentedButton>
                    ))}
                  </Segmented>
                </div>
                <div className="flex items-center gap-2.5 ml-auto">
                  <span className="hidden sm:inline text-[13px] text-[#6e6e73] tabular-nums">
                    {isFiltered
                      ? `显示 ${visibleCount} / ${data.films.length} 部`
                      : `共 ${data.films.length} 部作品`}
                  </span>
                  {!isFiltered && (
                    <div
                      role="group"
                      aria-label="布局视图"
                      className="inline-flex items-center p-0.5 rounded-full bg-black/[0.055] border border-black/[0.04]"
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode('shelf')}
                        aria-pressed={viewMode === 'shelf'}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium border-0 cursor-pointer transition-all ${
                          viewMode === 'shelf'
                            ? 'bg-white text-[#1d1d1f] shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                            : 'bg-transparent text-[#6e6e73] hover:text-[#1d1d1f]'
                        }`}
                      >
                        <GalleryHorizontalEnd className="w-3.5 h-3.5" />
                        <span>书架</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-pressed={viewMode === 'grid'}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium border-0 cursor-pointer transition-all ${
                          viewMode === 'grid'
                            ? 'bg-white text-[#1d1d1f] shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                            : 'bg-transparent text-[#6e6e73] hover:text-[#1d1d1f]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>网格</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Active Search / Filter Indicator on Mobile */}
            {isFiltered && (
              <div className="mb-4 flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-white/75 backdrop-blur-md border border-black/[0.06] text-[13px] text-[#3a3a3c] md:hidden">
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
                  className="shrink-0 text-[#5b52d6] font-medium bg-transparent border-0 cursor-pointer p-0"
                >
                  清除
                </button>
              </div>
            )}

            {/* Editorial Horizontal Snap Shelves OR Responsive Card Grid */}
            {showShelves ? (
              <main className="space-y-8">
                {shelfGroups.map((group) => (
                  <section key={group.key || '__ungrouped'} className="shelf-section">
                    <div className="flex items-baseline justify-between gap-3 mb-3.5">
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <h3 className="m-0 text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-[#1d1d1f] truncate">
                          {group.label}
                        </h3>
                        <span className="text-[12px] text-[#86868b] tabular-nums shrink-0">
                          {group.items.length} 部
                        </span>
                      </div>
                      {group.key && (
                        <button
                          type="button"
                          onClick={() => selectCollection(group.key)}
                          className="inline-flex items-center gap-0.5 text-[13px] font-medium text-[#5b52d6] hover:text-[#3f35a3] bg-transparent border-0 p-0 cursor-pointer shrink-0"
                        >
                          <span>查看全部</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="shelf-track grid grid-flow-col auto-cols-[78vw] sm:auto-cols-[310px] lg:auto-cols-[356px] gap-4 sm:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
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
              <main className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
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
            )}

            {visibleCount === 0 && data.films.length > 0 && (
              <div
                id="galleryEmpty"
                className="my-14 py-12 px-6 text-center rounded-[22px] bg-white/70 backdrop-blur-md border border-black/[0.05] text-[#6e6e73]"
              >
                <p className="m-0 text-[15px] font-medium text-[#1d1d1f]">未找到匹配的视频或章节</p>
                <button
                  type="button"
                  onClick={() => {
                    selectCollection('');
                    setSearchQuery('');
                  }}
                  className="mt-3 px-4 py-1.5 rounded-full bg-[#5b52d6] text-white text-[13px] font-medium border-0 cursor-pointer"
                >
                  显示全部作品
                </button>
              </div>
            )}

            {/* Credits Footer */}
            {data.credits.length > 0 && (
              <footer className="credits mt-12 pt-6 border-t border-black/[0.07] text-[13px] text-[#6e6e73] space-y-1">
                <h2 className="m-0 mb-2 text-[14px] font-semibold text-[#1d1d1f]">致谢 / Credits</h2>
                {data.credits.map((line, i) => (
                  <p key={i} className="m-0 leading-relaxed">
                    {line}
                  </p>
                ))}
              </footer>
            )}
          </div>

          {/* Mobile iOS 26 Floating Liquid Glass Dock (Konsta UI v5 Tabbar + ToolbarPane Draggable Lens + Search Orb) */}
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 pointer-events-none">
            {mobileSearchOpen ? (
              <div className="px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2 pointer-events-auto">
                <Glass className="lg-mobile-searchbar flex items-center gap-2.5 h-14 px-4 rounded-full">
                  <Search className="w-4.5 h-4.5 text-[#5b52d6] shrink-0" />
                  <input
                    ref={mobileSearchRef}
                    id="mobileSearchInput"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索视频或章节…"
                    aria-label="移动端搜索"
                    autoComplete="off"
                    className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[15px] text-[#1d1d1f] placeholder:text-[#86868b]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="清空"
                      onClick={() => setSearchQuery('')}
                      className="w-6 h-6 rounded-full bg-black/10 flex items-center justify-center text-[#3a3a3c] border-0 cursor-pointer"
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
                    className="text-[14px] font-semibold text-[#5b52d6] bg-transparent border-0 cursor-pointer shrink-0 pl-1"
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
                      pageRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    icon={<Film className="w-5.5 h-5.5" />}
                    label="片库"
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
                      className="w-full h-full rounded-full flex items-center justify-center text-[#1d1d1f] bg-transparent border-0 cursor-pointer active:scale-95 transition-transform"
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

      {/* Vaul iOS Spring Bottom Sheets (Collections & Routes) */}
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
        onClose={handleClosePlayer}
      />
    </KonstaApp>
  );
};
