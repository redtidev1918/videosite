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
    cards, panels = [], []
    used = set()
    for i, film in enumerate(data["films"]):
        name = escape(str(film["title"]))
        poster = escape(film["poster"])
        poster_s = escape(film.get("poster_s") or film["poster"])
        poster_hd = escape(film.get("poster_hd") or film["poster"])
        playlist = f'media/{data["release"]}/{film["id"]}/index.m3u8'
        heights = levels(pages / playlist)
        orientation = " portrait" if film["aspect"] < 1 else ""
        group = film.get("collection", "")
        if not isinstance(group, str) or (group and group not in collections):
            raise ValueError(f"Unknown collection for {film['id']}")
        used.add(group)
        chapters = parse_chapters(film)
        chapters_json = escape(json.dumps(chapters, ensure_ascii=False))
        search_terms = " ".join([str(film["title"]), *(ch["title"] for ch in chapters)]).lower()
        group_link = (f'<a class="collection-link" href="#{group}">{escape(collections[group])}</a>'
                      if group else "")
        cards.append(f"""
    <article data-collection="{group}" data-search="{escape(search_terms)}">
      <button class="cover" data-watch="{i}" aria-label="播放 {name}">
        <img src="{poster_s}" data-hd="{poster_hd}" data-fallback="{poster}" loading="lazy" decoding="async" alt="">
        <span class="start" aria-hidden="true"></span>
        <span class="duration">{stamp(round(film["duration"]))}</span>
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
    if used & collections.keys():
        links = ['<a href="#">全部</a>']
        links.extend(f'<a href="#{key}">{escape(label)}</a>' for key, label in collections.items() if key in used)
        collection_nav = '<nav class="collections" aria-label="作品分组">' + "".join(links) + '</nav>'
    search_box = (
        '<input id="gallerySearch" class="gallery-search" type="search" placeholder="搜索视频或章节" aria-label="搜索视频或章节" autocomplete="off">'
        if len(cards) > 1 else ""
    )
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#ffffff">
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
    {collection_nav}
    <main>{''.join(cards)}
    </main>
    <p class="gallery-empty" id="galleryEmpty" hidden>未找到匹配的视频或章节。</p>
    {credits}
  </div>
  <dialog id="screen" aria-labelledby="film-title">
    <div class="dialog-ambient" aria-hidden="true"></div>
    <div class="toolbar">
      <h2 id="film-title"></h2>
      {alternate}
      <button aria-label="关闭">×</button>
    </div>{''.join(panels)}
  </dialog>
</body>
</html>
"""
