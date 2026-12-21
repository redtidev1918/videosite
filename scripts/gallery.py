"""Render a self-contained gallery with relative links for subpath hosting."""
from html import escape
import math
import re
from urllib.parse import urlsplit


def stamp(seconds):
    minutes, seconds = divmod(int(seconds), 60)
    if minutes >= 60:
        return f"{minutes // 60}:{minutes % 60:02}:{seconds:02}"
    return f"{minutes:02}:{seconds:02}"


def moments(index, film):
    links = []
    for chapter in film.get("chapters", []):
        item = chapter if isinstance(chapter, dict) else {"time": chapter}
        at = item["time"]
        if type(at) not in (int, float) or not math.isfinite(at) or not 0 <= at < film["duration"]:
            raise ValueError(f"Invalid chapter time for {film['id']}")
        label = escape(str(item.get("title", "")))
        links.append(f'<button data-watch="{index}" data-start="{at}">'
                     f'<span>{stamp(at)}</span>{label}</button>')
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
        playlist = f'media/{data["release"]}/{film["id"]}/index.m3u8'
        heights = levels(pages / playlist)
        orientation = " portrait" if film["aspect"] < 1 else ""
        group = film.get("collection", "")
        if not isinstance(group, str) or (group and group not in collections):
            raise ValueError(f"Unknown collection for {film['id']}")
        used.add(group)
        group_link = (f'<a class="collection-link" href="#{group}">{escape(collections[group])}</a>'
                      if group else "")
        cards.append(f"""
    <article data-collection="{group}">
      <button class="cover" data-watch="{i}" aria-label="播放 {name}">
        <img src="{poster}" loading="lazy" alt="">
        <span class="start" aria-hidden="true"></span>
        <span class="duration">{stamp(round(film["duration"]))}</span>
      </button>
      <h2><button data-watch="{i}">{name}</button></h2>
      {moments(i, film)}
      {group_link}
    </article>""")
        panels.append(f"""
    <div class="player{orientation}" data-title="{name}" data-film="{escape(film["id"])}" data-collection="{group}" hidden>
      <video class="video-js vjs-big-play-centered" preload="none" playsinline
             poster="{poster}" data-playlist="{escape(playlist)}" data-levels="{heights}"
             data-step="{int(film["step"])}" data-mp4="{escape(film["mp4"])}"></video>
    </div>""")
    collection_nav = ""
    if used & collections.keys():
        links = ['<a href="#">全部</a>']
        links.extend(f'<a href="#{key}">{escape(label)}</a>' for key, label in collections.items() if key in used)
        collection_nav = '<nav class="collections" aria-label="作品分组">' + "".join(links) + '</nav>'
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>{title}</title>
  <link rel="stylesheet" href="media/gallery.css">
  <script defer src="media/player.js"></script>
</head>
<body>
  <header>
    <h1>{title}</h1>
    <span>{len(cards)} 部视频</span>
    {alternate}
  </header>
  {collection_nav}
  <main>{''.join(cards)}
  </main>
  {credits}
  <dialog id="screen" aria-labelledby="film-title">
    <div class="toolbar">
      <h2 id="film-title"></h2>
      {alternate}
      <button aria-label="关闭">×</button>
    </div>{''.join(panels)}
  </dialog>
</body>
</html>
"""
