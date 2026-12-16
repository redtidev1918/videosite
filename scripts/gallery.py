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


def render(data, pages):
    title = escape(str(data.get("title", "Video Gallery")))
    backup = data.get("backup_url")
    alternate = ""
    if backup:
        url = urlsplit(backup)
        if (url.scheme != "https" or not url.hostname or url.username is not None
                or url.query or url.fragment or "\\" in backup or any(c.isspace() for c in backup)):
            raise ValueError("backup_url must be an HTTPS site URL without credentials, query or fragment")
        alternate = f'<a href="{escape(backup)}">切换线路</a>'
    cards, panels = [], []
    for i, film in enumerate(data["films"]):
        name = escape(str(film["title"]))
        poster = escape(film["poster"])
        playlist = f'media/{data["release"]}/{film["id"]}/index.m3u8'
        heights = levels(pages / playlist)
        orientation = " portrait" if film["aspect"] < 1 else ""
        cards.append(f"""
    <article>
      <button class="cover" data-watch="{i}" aria-label="播放 {name}">
        <img src="{poster}" loading="lazy" alt="">
        <span class="start" aria-hidden="true"></span>
        <span class="duration">{stamp(round(film["duration"]))}</span>
      </button>
      <h2><button data-watch="{i}">{name}</button></h2>
      {moments(i, film)}
    </article>""")
        panels.append(f"""
    <div class="player{orientation}" data-title="{name}" hidden>
      <video class="video-js vjs-big-play-centered" preload="none" playsinline
             poster="{poster}" data-playlist="{escape(playlist)}" data-levels="{heights}"
             data-step="{int(film["step"])}" data-mp4="{escape(film["mp4"])}"></video>
    </div>""")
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
  </header>
  <main>{''.join(cards)}
  </main>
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
