"""Run after building the sample gallery: python scripts/test_routes.py [chrome]."""
import sys
from pathlib import Path
from urllib.parse import urlsplit, unquote

from playwright.sync_api import sync_playwright

from gallery import render, route_menu
from media_build import config


def test():
    sites = ["https://example.org/gallery/", "https://example.org/mirror/", "https://cdn.example.org/"]
    routes = [{"name": f"Site {i}", "url": url} for i, url in enumerate(sites)]
    assert not route_menu({})
    assert sites[0] in route_menu({"backup_url": sites[0]})
    for invalid in [{"routes": routes * 2}, {"routes": routes, "backup_url": sites[0]},
                    {"backup_url": "http://example.org"}, {"backup_url": "https://user@example.org/"}]:
        try:
            route_menu(invalid)
        except ValueError:
            continue
        raise AssertionError(invalid)

    root = Path("dist/pages")
    data = config()
    data.pop("backup_url", None)
    for film in data["films"]:
        film.pop("collection", None)
    data["films"][0]["collection"] = "sample"
    data.update(routes=routes, collections={"sample": "Sample"})
    reordered = dict(data, films=list(reversed(data["films"])))

    def serve(route):
        url = route.request.url
        base = next((s for s in sites if url.startswith(s)), None)
        if not base:
            return route.abort()
        path = unquote(urlsplit(url).path[len(urlsplit(base).path):])
        if path in ("", "index.html"):
            return route.fulfill(body=render(reordered if base == sites[2] else data, root), content_type="text/html")
        src = Path(path) if path in ("media/player.js", "media/gallery.css") else root / path
        if not src.resolve().is_relative_to(root.resolve()) and path not in ("media/player.js", "media/gallery.css"):
            return route.abort()
        return route.fulfill(path=src) if src.is_file() else route.abort()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=sys.argv[1] if len(sys.argv) > 1 else "chrome")
        page = browser.new_page(viewport={"width": 375, "height": 750})
        page.route("**/*", serve)
        page.goto(sites[0] + "index.html?film=0&t=3&paused=1#sample")
        for i, site in enumerate(sites):
            targets = set(sites) - {site}
            assert set(page.locator("header a").evaluate_all("ls=>ls.map(l=>l.href)")) == {target + "#sample" for target in targets}
            assert page.locator("article:visible").count() == 1
            page.wait_for_function("""() => {
                const v = document.querySelector('.player:not([hidden]) video');
                return v && v.closest(".player").dataset.collection === "sample" && v.paused && Math.abs(v.currentTime - 3) < 0.1 && v.readyState >= 2;
            }""")
            page.click("dialog summary")
            links = page.locator("dialog .routes a")
            assert set(links.evaluate_all("ls=>ls.map(l=>l.href)")) == {
                target + f"?film={len(data['films']) - 1 if i == 2 else 0}&video={data['films'][0]['id']}&t=3.00&paused=1#sample" for target in targets}
            if i + 1 < len(sites):
                page.click(f'dialog a[href^="{sites[i + 1]}"]')
            else:
                page.keyboard.press("Escape")
                assert page.locator("dialog[open] .routes:not([open])").count() == 1
        browser.close()
    print("Route validation and paused playback across three sites OK")


if __name__ == "__main__":
    test()
