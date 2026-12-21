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


def validate_https_url(base, allow_query=False):
    if not isinstance(base, str):
        raise ValueError("Expected an HTTPS URL string")
    url = urlsplit(base)
    bad = "\\" if allow_query else "?#\\"
    if (url.scheme != "https" or not url.hostname or url.username is not None
            or any(c in base for c in bad) or any(c.isspace() or ord(c) < 32 for c in base)):
        raise ValueError("Expected an HTTPS site URL without credentials, query or fragment")
    return url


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
        url = validate_https_url(base)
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


def parse_brand(data):
    raw = data.get("brand")
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise ValueError("brand must be an object")
    name = raw.get("name", "")
    if not isinstance(name, str):
        raise ValueError("brand.name must be a string")
    accent = raw.get("accent", "")
    if accent and (not isinstance(accent, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", accent)):
        raise ValueError("brand.accent must be a 6-digit hex color like #e43e27")
    mark = raw.get("mark", "none")
    if mark not in ("none", "slashes", "dot"):
        raise ValueError("brand.mark must be none, slashes, or dot")
    links = []
    for item in raw.get("links", []):
        if not isinstance(item, dict) or not isinstance(item.get("label"), str) or not item["label"].strip():
            raise ValueError("Each brand link needs a label and HTTPS url")
        validate_https_url(item.get("url"), allow_query=True)
        links.append({"label": item["label"].strip(), "url": item["url"]})
    return {
        "name": name.strip(),
        "accent": accent,
        "mark": mark,
        "links": links,
    }


def parse_portfolio(data, collections, film_ids):
    raw = data.get("portfolio")
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise ValueError("portfolio must be an object")
    projects = []
    for item in raw.get("projects", []):
        if not isinstance(item, dict):
            raise ValueError("Each portfolio project must be an object")
        key = item.get("key", "")
        if not isinstance(key, str) or key not in collections:
            raise ValueError(f"Unknown portfolio project collection: {key}")
        primary = item.get("primary", "")
        if primary not in film_ids:
            raise ValueError(f"Unknown primary film for project {key}: {primary}")
        secondary = item.get("secondary")
        if secondary is not None and secondary not in film_ids:
            raise ValueError(f"Unknown secondary film for project {key}: {secondary}")
        projects.append({
            "key": key,
            "name": str(item.get("name", collections[key])),
            "label": str(item.get("label", "")),
            "genre": str(item.get("genre", "")),
            "description": str(item.get("description", "")),
            "primary": primary,
            "secondary": secondary,
            "secondaryLabel": str(item.get("secondaryLabel", "完整演示")),
        })
    github = raw.get("github")
    if github:
        validate_https_url(github, allow_query=True)
    return {
        "name": str(raw.get("name", "")).strip(),
        "heading": str(raw.get("heading", data.get("title", "作品集"))),
        "subtitle": str(raw.get("subtitle", "")),
        "github": github or "",
        "projects": projects,
    }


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
    film_ids = set()
    for film in data["films"]:
        playlist = f'media/{data["release"]}/{film["id"]}/index.m3u8'
        heights = levels(pages / playlist).split(",")
        group = film.get("collection", "")
        if not isinstance(group, str) or (group and group not in collections):
            raise ValueError(f"Unknown collection for {film['id']}")
        chapters = parse_chapters(film)
        fid = str(film["id"])
        film_ids.add(fid)
        films_payload.append({
            "id": fid,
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
            "summary": str(film.get("summary", "")),
        })

    brand = parse_brand(data)
    portfolio = parse_portfolio(data, collections, film_ids)
    hero_opt = data.get("hero")
    if hero_opt is not None and not isinstance(hero_opt, bool):
        raise ValueError("hero must be true or false")

    payload = {
        "title": title_text,
        "release": str(data["release"]),
        "collections": collections,
        "routes": routes,
        "credits": credits,
        "films": films_payload,
        "hero": hero_opt,
        "brand": brand,
        "portfolio": portfolio,
    }
    payload_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    accent_hex = (brand or {}).get("accent") or ""
    favicon_bg = escape(accent_hex or "#1d1d1f")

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
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='{favicon_bg.replace('#', '%23')}'/%3E%3Cpath d='M25 20v24l20-12z' fill='%23fff'/%3E%3C/svg%3E">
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
