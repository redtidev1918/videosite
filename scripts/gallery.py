"""Render a self-contained gallery with relative links for subpath hosting."""
from html import escape
import json
import math
import re
from urllib.parse import urlsplit


def stamp(seconds):
    minutes, seconds = divmod(int(seconds), 60)
    if minutes >= 60:
        return f"{minutes // 60}:{minutes % 60:02}:{seconds:02}"
    return f"{minutes:02}:{seconds:02}"


def parse_chapters(film):
    parsed = []
    for chapter in film.get("chapters", []):
        item = chapter if isinstance(chapter, dict) else {"time": chapter}
        at = item["time"]
        if type(at) not in (int, float) or not math.isfinite(at) or not 0 <= at < film["duration"]:
            raise ValueError(f"Invalid chapter time for {film['id']}")
        parsed.append({"time": at, "title": str(item.get("title", ""))})
    return parsed


def moments(index, chapters):
    links = [
        f'<button data-watch="{index}" data-start="{ch["time"]}">'
        f'<span>{stamp(ch["time"])}</span>{escape(ch["title"])}</button>'
        for ch in chapters
    ]
    return '<div class="moments">' + "".join(links) + '</div>' if links else ""


def levels(master):
    variants = []
    for line in master.read_text("utf8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            if not re.fullmatch(r"[1-9][0-9]*\.m3u8", line):
                raise ValueError(f"Unexpected playlist reference in {master}")
            variants.append(line.split(".")[0])
    if not variants:
        raise ValueError(f"Empty playlist {master}")
    return ",".join(sorted(variants, key=int, reverse=True))


def route_menu(data):
    routes = data.get("routes", [])
    if not isinstance(routes, list):
        raise ValueError("routes must be a list")
    if data.get("backup_url"):
        if routes:
            raise ValueError("Choose routes or backup_url")
        routes = [{"name": "备用站", "url": data["backup_url"]}]
    links = []
    seen = set()
    for route in routes:
        if not isinstance(route, dict):
            raise ValueError("Each route needs a name and URL")
        name, base = route.get("name"), route.get("url")
        if not isinstance(name, str) or not name.strip() or not isinstance(base, str):
            raise ValueError("Each route needs a name and URL")
        url = urlsplit(base)
        if (url.scheme != "https" or not url.hostname or url.username is not None
                or any(c in base for c in "?#\\") or any(c.isspace() or ord(c) < 32 for c in base)):
            raise ValueError("Expected an HTTPS site URL without credentials, query or fragment")
        path = url.path.removesuffix("/index.html").rstrip("/")
        key = (url.hostname, url.port if url.port is not None else 443, path)
        if key in seen:
            raise ValueError("Duplicate route URL")
        seen.add(key)
        links.append(f'<a href="{escape(base)}">{escape(name.strip())}</a>')
    if not links:
        return ""
    return ('<details class="routes" hidden><summary>切换线路</summary><div>'
            + "".join(links) + '</div></details>')


def credits_footer(credits):
    if not isinstance(credits, list) or any(not isinstance(text, str) or not text.strip() for text in credits):
        raise ValueError("credits must be a list of nonempty strings")
    if not credits:
        return ""
    entries = "".join(f"<p>{escape(text)}</p>" for text in credits)
    return f'<footer class="credits"><h2>致谢 / Credits</h2>{entries}</footer>'


BROWSER_GUARD = (
    '<script>(function(){try{if(window.HTMLDialogElement&&window.CSS&&CSS.supports&&'
    'CSS.supports("selector(:has(*))")&&window.AbortController)return;}catch(e){}'
    'document.documentElement.dataset.legacyBrowser="1";})();</script>'
)


def render(data, pages):
    title = escape(str(data.get("title", "Video Gallery")))
    alternate = route_menu(data)
    credits = credits_footer(data.get("credits", []))
    collections = data.get("collections", {})
    if not isinstance(collections, dict) or any(
        not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", key) or not isinstance(label, str) or not label.strip()
        for key, label in collections.items()
    ):
        raise ValueError("collections must map lowercase IDs to nonempty titles")

    cards, panels, hero_slides = [], [], []
    used = set()
    for i, film in enumerate(data["films"]):
        name = escape(str(film["title"]))
        poster = escape(film["poster"])
        poster_s = escape(film.get("poster_s") or film["poster"])
        poster_hd = escape(film.get("poster_hd") or film["poster"])
        playlist = f'media/{data["release"]}/{film["id"]}/index.m3u8'
        heights = levels(pages / playlist)
        max_h = heights.split(",")[0]
        orientation = " portrait" if film["aspect"] < 1 else ""
        group = film.get("collection", "")
        if not isinstance(group, str) or (group and group not in collections):
            raise ValueError(f"Unknown collection for {film['id']}")
        used.add(group)
        chapters = parse_chapters(film)
        chapters_json = escape(json.dumps(chapters, ensure_ascii=False))
        search_terms = " ".join([str(film["title"]), *(ch["title"] for ch in chapters)]).lower()
        group_label = escape(collections[group]) if group else ""
        group_link = (f'<a class="collection-link" href="#{group}">{group_label}</a>'
                      if group else "")

        if len(hero_slides) < 5:
            meta_bits = [f"{max_h}p HLS", stamp(round(film["duration"]))]
            if group_label:
                meta_bits.insert(0, group_label)
            meta_text = " · ".join(meta_bits)
            active_cls = " is-active" if not hero_slides else ""
            hero_slides.append(f"""
      <div class="hero-slide{active_cls}" data-hero-index="{len(hero_slides)}" data-collection="{group}">
        <img class="hero-bg" src="{poster_hd}" data-fallback="{poster}" loading="eager" decoding="async" alt="">
        <div class="hero-scrim" aria-hidden="true"></div>
        <div class="hero-content">
          <div class="hero-eyebrow">{meta_text}</div>
          <h2 class="hero-title">{name}</h2>
          <div class="hero-actions">
            <button type="button" class="lg-btn lg-btn-primary" data-hero-watch="{i}">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.4v13.2c0 .9 1 1.4 1.7.9l10.2-6.6c.7-.4.7-1.4 0-1.8L9.7 4.5C9 4 8 4.5 8 5.4z"/></svg>
              <span>立即播放</span>
            </button>
          </div>
        </div>
      </div>""")

        cards.append(f"""
    <article data-collection="{group}" data-search="{escape(search_terms)}">
      <button class="cover" data-watch="{i}" aria-label="播放 {name}">
        <img src="{poster_s}" data-hd="{poster_hd}" data-fallback="{poster}" loading="lazy" decoding="async" alt="">
        <span class="start lg-glass-dark" aria-hidden="true"></span>
        <span class="duration lg-glass-dark">{stamp(round(film["duration"]))}</span>
      </button>
      <h2><button data-watch="{i}">{name}</button></h2>
      {moments(i, chapters)}
      {group_link}
    </article>""")

        panels.append(f"""
    <div class="player{orientation}" data-title="{name}" data-film="{escape(film["id"])}" data-collection="{group}" data-chapters="{chapters_json}" hidden>
      <video preload="none" playsinline
             poster="{poster_s}" data-poster-hd="{poster_hd}" data-playlist="{escape(playlist)}" data-levels="{heights}"
             data-step="{int(film["step"])}" data-mp4="{escape(film["mp4"])}"></video>
    </div>""")

    collection_nav = ""
    has_collections = bool(used & collections.keys())
    if has_collections:
        links = ['<a href="#">全部</a>']
        links.extend(f'<a href="#{key}">{escape(label)}</a>' for key, label in collections.items() if key in used)
        collection_nav = (
            '<nav class="collections lg-segmented" aria-label="作品分组">'
            '<span class="lg-seg-pill" aria-hidden="true"></span>'
            + "".join(links) + '</nav>'
        )

    hero_dots = ""
    if len(hero_slides) > 1:
        hero_dots = '<div class="hero-dots" aria-label="精选轮播">' + "".join(
            f'<button type="button" class="hero-dot{" is-active" if idx == 0 else ""}" data-hero-dot="{idx}" aria-label="第 {idx + 1} 张"></button>'
            for idx in range(len(hero_slides))
        ) + '</div>'

    hero_html = (
        f'<section class="hero-showcase" id="heroShowcase" aria-label="精选推荐">'
        f'<div class="hero-stage">{"".join(hero_slides)}</div>{hero_dots}</section>'
        if hero_slides else ""
    )

    search_box = (
        '<input id="gallerySearch" class="gallery-search lg-glass" type="search" placeholder="搜索视频或章节" aria-label="搜索视频或章节" autocomplete="off">'
        if len(cards) > 1 else ""
    )

    # Mobile iOS 26 Floating Liquid Glass Dock (tabs + separate circular search pill)
    dock_tabs = [
        '<button type="button" class="lg-dock-tab is-active" data-dock-tab="home">'
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<rect x="3" y="4" width="18" height="14" rx="3"/><path d="M10 9l5 2.5L10 14V9z" fill="currentColor" stroke="none"/><path d="M8 21h8"/></svg>'
        '<span>片库</span></button>'
    ]
    if has_collections:
        dock_tabs.append(
            '<button type="button" class="lg-dock-tab" data-dock-tab="collections">'
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/>'
            '<rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>'
            '<span>分组</span></button>'
        )
    dock_tabs.append(
        '<button type="button" class="lg-dock-tab" data-dock-tab="routes" id="dockRoutesTab" hidden>'
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>'
        '<span>线路</span></button>'
    )
    dock_search_btn = (
        '<button type="button" class="lg-dock-orb lg-glass" id="dockSearchBtn" aria-label="搜索视频">'
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">'
        '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></button>'
        if len(cards) > 1 else ""
    )

    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#f8f9fb">
  <meta name="color-scheme" content="light">
  <title>{title}</title>
  <link rel="manifest" href="manifest.webmanifest">
  {BROWSER_GUARD}
  <link rel="stylesheet" href="media/gallery.css">
  <script defer src="media/player.js"></script>
</head>
<body>
  <header class="site-header">
    <div class="header-inner">
      <div class="header-title">
        <h1>{title}</h1>
        <span class="header-count" id="galleryCount">{len(cards)} 部视频</span>
      </div>
      <div class="header-actions">
        {search_box}
        {alternate}
      </div>
    </div>
  </header>

  <div class="page-shell">
    {hero_html}
    {collection_nav}
    <main>{''.join(cards)}
    </main>
    <p class="gallery-empty" id="galleryEmpty" hidden>未找到匹配的视频或章节。</p>
    {credits}
  </div>

  <!-- Mobile iOS 26 Floating Liquid Glass Dock -->
  <div class="lg-dock-shell" id="lgDockShell" aria-label="底部导航">
    <div class="lg-dock-searchbar lg-glass" id="lgDockSearchBar" hidden>
      <svg class="lg-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
      <input id="mobileSearchInput" type="search" placeholder="搜索视频或章节…" aria-label="移动端搜索" autocomplete="off">
      <button type="button" class="lg-search-cancel" id="dockSearchCancel">取消</button>
    </div>
    <div class="lg-dock-row" id="lgDockRow">
      <nav class="lg-dock-pill lg-glass" id="lgDockPill">
        <span class="lg-dock-lens" id="lgDockLens" aria-hidden="true"></span>
        {''.join(dock_tabs)}
      </nav>
      {dock_search_btn}
    </div>
  </div>

  <!-- Mobile Liquid Glass Bottom Sheet (Collections / Routes) -->
  <div class="lg-sheet-backdrop" id="lgSheetBackdrop" hidden>
    <div class="lg-sheet lg-glass" id="lgSheet" role="dialog" aria-modal="true" aria-labelledby="lgSheetTitle">
      <div class="lg-sheet-grabber" aria-hidden="true"><span></span></div>
      <div class="lg-sheet-head">
        <h3 id="lgSheetTitle">选择</h3>
        <button type="button" class="lg-sheet-close" id="lgSheetClose" aria-label="关闭">×</button>
      </div>
      <div class="lg-sheet-body" id="lgSheetBody"></div>
    </div>
  </div>

  <!-- Cinema / Mobile Full-Sheet Player Dialog -->
  <dialog id="screen" aria-labelledby="film-title">
    <div class="dialog-ambient" aria-hidden="true"></div>
    <div class="sheet-grabber" id="playerGrabber" aria-hidden="true"><span></span></div>
    <div class="toolbar">
      <h2 id="film-title"></h2>
      {alternate}
      <button aria-label="关闭">×</button>
    </div>
    <div class="player-stage">{''.join(panels)}</div>
    <div class="player-drawer" id="playerDrawer" hidden>
      <div class="player-drawer-head">
        <span class="player-drawer-label">章节速览</span>
        <span class="player-drawer-meta" id="playerDrawerMeta"></span>
      </div>
      <div class="player-drawer-chapters" id="playerDrawerChapters"></div>
    </div>
  </dialog>
</body>
</html>
"""
