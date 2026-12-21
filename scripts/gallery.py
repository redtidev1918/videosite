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


def parse_routes(data):
    routes = data.get("routes", [])
    if not isinstance(routes, list):
        raise ValueError("routes must be a list")
    if data.get("backup_url"):
        if routes:
            raise ValueError("Choose routes or backup_url")
        routes = [{"name": "备用站", "url": data["backup_url"]}]
    parsed = []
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
        parsed.append({"name": name.strip(), "url": base})
    return parsed


def route_menu(data):
    routes = parse_routes(data)
    if not routes:
        return ""
    links = [f'<a href="{escape(r["url"])}">{escape(r["name"])}</a>' for r in routes]
    return ('<details class="routes" hidden><summary>切换线路</summary><div>'
            + "".join(links) + '</div></details>')


def validate_credits(credits):
    if not isinstance(credits, list) or any(not isinstance(text, str) or not text.strip() for text in credits):
        raise ValueError("credits must be a list of nonempty strings")
    return list(credits)


def render(data, pages):
    title_text = str(data.get("title", "Video Gallery"))
    title = escape(title_text)
    routes = parse_routes(data)
    credits = validate_credits(data.get("credits", []))
    collections = data.get("collections", {})
    if not isinstance(collections, dict) or any(
        not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", key) or not isinstance(label, str) or not label.strip()
        for key, label in collections.items()
    ):
        raise ValueError("collections must map lowercase IDs to nonempty titles")

    films_payload = []
    for film in data["films"]:
        playlist = f'media/{data["release"]}/{film["id"]}/index.m3u8'
        heights = levels(pages / playlist).split(",")
        group = film.get("collection", "")
        if not isinstance(group, str) or (group and group not in collections):
            raise ValueError(f"Unknown collection for {film['id']}")
        chapters = parse_chapters(film)
        films_payload.append({
            "id": str(film["id"]),
            "title": str(film["title"]),
            "duration": float(film["duration"]),
            "aspect": float(film["aspect"]),
            "step": int(film["step"]),
            "poster": str(film["poster"]),
            "poster_s": str(film.get("poster_s") or film["poster"]),
            "poster_hd": str(film.get("poster_hd") or film["poster"]),
            "playlist": playlist,
            "levels": heights,
            "mp4": str(film["mp4"]),
            "collection": group,
            "chapters": chapters,
        })

    payload = {
        "title": title_text,
        "release": str(data["release"]),
        "collections": collections,
        "routes": routes,
        "credits": credits,
        "films": films_payload,
    }
    # Escape closing tags so embedded JSON can never break out of <script>.
    payload_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <meta name="darkreader-lock">
  <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f5f5f7">
  <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b0c10">
  <title>{title}</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%235b52d6'/%3E%3Cpath d='M25 20v24l20-12z' fill='%23fff'/%3E%3C/svg%3E">
  <link rel="manifest" href="manifest.webmanifest">
  <script>(function(){{try{{var t=localStorage.getItem("videosite.theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;if(t==="dark")document.documentElement.classList.add("dark");}}catch(e){{}}}})();</script>
  <link rel="stylesheet" href="media/app/app.css">
  <script id="videosite-data" type="application/json">{payload_json}</script>
  <script type="module" src="media/app/app.js"></script>
</head>
<body>
  <div id="root"></div>
  <noscript><p style="padding:2rem;font-family:system-ui">请启用 JavaScript 以浏览视频画廊。</p></noscript>
</body>
</html>
"""
