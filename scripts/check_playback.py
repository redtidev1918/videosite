"""Run against a local HTTP server with Range support, using Python Playwright."""
import os
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright


URL = os.getenv("SITE_URL", "http://127.0.0.1:8765/")
VIDEO = "document.querySelector('.player:not([hidden]) video')"


def check(browser, mode):
    page = browser.new_page()
    page.set_default_timeout(16000)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(urlsplit(r.url).path))
    if mode == "fallback":
        page.route("**/*.m3u8", lambda r: r.fulfill(status=404))
    if mode == "native":
        page.route("**/hls*.js*", lambda r: r.abort())
    page.goto(URL)
    assert not any(p.endswith((".ts",".mp4",".m3u8")) for p in requests)

    def wait(expr, timeout=None):
        try:
            page.wait_for_function(f"() => {{const v={VIDEO}; return v && !v.seeking && ({expr})}}", timeout=timeout)
        except Exception:
            print(expr, page.evaluate(f"""()=>{{const v={VIDEO};return [
                v.currentTime,v.videoHeight,v.paused,v.readyState,v.error?.message,
                document.querySelector('.play-status').textContent]}}"""), errors, requests[-6:], flush=True)
            raise

    def close():
        page.keyboard.press("Escape")
        page.locator("#screen").wait_for(state="hidden")
        assert page.evaluate("(window.__videositeHlsCount || 0) === 0")
        assert not errors, errors

    levels = page.locator("video").evaluate_all("els=>els.map(el=>el.dataset.levels.split(','))")
    assert levels
    for i in range(len(levels)):
        button = page.locator(f'[data-watch="{i}"]').first
        start = len(requests)
        button.click()
        wait("!v.paused && v.currentTime > .1 && v.videoHeight")
        if mode == "normal":
            assert not any(p.endswith(".mp4") for p in requests[start:])
            assert any(p.endswith(".ts") for p in requests[start:])
            menu = page.locator("select.film-quality option").evaluate_all("els=>els.map(el=>el.value)")
            assert menu == ["auto", *levels[i]], (menu, levels[i])
            print("auto", page.evaluate(f"{VIDEO}.videoHeight"), flush=True)
            # Move from the cover to the controls, even if the initial
            # cursor position coincides with the video centre.
            page.locator("video:visible").hover(position={"x":40,"y":40})
            page.locator("video:visible").hover(position={"x":80,"y":90})
            page.locator(".art-control-progress").hover()
            page.locator(".art-control-thumbnails").wait_for(state="visible")
            assert page.locator(".art-control-thumbnails").evaluate("""async el => {
                const raw = el.style.backgroundImage || "";
                const match = raw.match(/url\\(["']?([^"')]+)["']?\\)/);
                if (!match) return false;
                const img = new Image();
                img.src = match[1];
                await img.decode();
                return img.width===1280 && img.height===720;
            }""")
            if len(levels[i]) > 1:
                page.evaluate(f"{VIDEO}.pause()")
                t = page.evaluate(f"{VIDEO}.currentTime")
                page.select_option("select.film-quality", levels[i][-1])
                wait(f"v.paused && v.videoHeight==={levels[i][-1]} && Math.abs(v.currentTime-{t})<.25")
                page.locator("video:visible").evaluate("v=>v.play()")
                for height in reversed(levels[i][:-1]):
                    page.select_option("select.film-quality", height)
                    wait(f"!v.paused && v.videoHeight==={height} && v.currentTime>={t}-.1")
        elif mode == "fallback":
            assert any(p.endswith(".m3u8") for p in requests[start:])
            wait("v.currentSrc.includes('.mp4')")
        else:
            wait("v.controls && (v.currentSrc.includes('.mp4') || v.currentSrc.endsWith('.m3u8'))")
        page.evaluate(f"""()=>{{const v={VIDEO}; for(const x of [.7,.2,.85,.5]) v.currentTime=v.duration*x}}""")
        wait("!v.paused && v.currentTime>v.duration*.5 && v.currentTime<v.duration*.5+3")
        assert page.evaluate("[...document.querySelectorAll('video')].filter(v=>!v.paused).length===1")
        close()
        button.click()
        wait("v.currentTime>=v.duration*.5 && !v.paused && v.readyState>=2")
        if mode == "normal":
            assert page.input_value("select.film-quality") == (levels[i][0] if len(levels[i])>1 else "auto")
            page.select_option("select.film-quality", "auto")
            wait("v.readyState>=2 && v.currentTime>=v.duration*.5")
        close()
        print(mode, i, "OK", flush=True)
    if mode == "normal":
        for chapter in page.locator("[data-start]").all():
            t = float(chapter.get_attribute("data-start"))
            chapter.click()
            wait(f"v.currentTime>={t}-.05 && v.currentTime<{t}+2 && !v.paused && v.readyState>=2")
            close()
            print("chapter", t, "OK", flush=True)
        for i, variants in enumerate(levels):
            if len(variants) < 2:
                continue
            page.locator(f'[data-watch="{i}"]').first.click()
            wait("!v.paused && v.readyState>=2 && v.currentTime>.1")
            page.evaluate(f"{VIDEO}.pause()")
            wait("v.paused")
            t = page.evaluate(f"{VIDEO}.currentTime")
            failed_segments = []

            def fail_segment(route):
                failed_segments.append(route.request.url)
                route.fulfill(status=503)

            page.route("**/*.ts", fail_segment)
            height = page.evaluate(f"{VIDEO}.videoHeight")
            next_level = next(level for level in variants if int(level) != height)
            page.select_option("select.film-quality", next_level)
            wait(f"v.currentSrc.includes('.mp4') && v.paused && v.readyState>=2 && Math.abs(v.currentTime-{t})<.3", timeout=40000)
            assert failed_segments
            close()
            page.unroute("**/*.ts", fail_segment)
            print("segment failure recovery", i, "OK", flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=sys.argv[1] if len(sys.argv)>1 else None)
    for mode in sys.argv[2:] or ["normal","fallback","native"]:
        check(browser, mode)
    browser.close()
