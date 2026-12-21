"""Measure startup, seek and quality changes during browser network throttling."""
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("url")
parser.add_argument("--channel", default="chrome")
parser.add_argument("--profile", choices=("normal", "slow", "wave"), default="normal")
parser.add_argument("--warm", action="store_true")
args = parser.parse_args()
url, channel, profile, warm = args.url, args.channel, args.profile, args.warm
failed = False
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=channel)
    with browser.new_page() as gallery:
        gallery.goto(url)
        indices = gallery.locator('[data-watch]').evaluate_all(
            'buttons => [...new Set(buttons.map(b => b.dataset.watch))]')
    if not indices:
        parser.exit(1, "No videos found.\n")
    for i in indices:
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        cdp = page.context.new_cdp_session(page)
        cdp.send("Network.enable")
        sizes = []
        paths = []
        cdp.on("Network.dataReceived", lambda event: sizes.append(event["dataLength"]))
        page.on("request", lambda r: paths.append(r.url))

        def speed(mbps):
            cdp.send("Network.emulateNetworkConditions", dict(
                offline=False, latency=25 if mbps == 20 else 90,
                downloadThroughput=mbps * 125000, uploadThroughput=250000))

        speed(2 if profile == "slow" else 20)
        if warm:
            page.goto(url)
            page.locator('[data-watch]').first.hover()
            page.wait_for_function("window.videojs && videojs.options.languages['zh-cn']")
            page.wait_for_load_state("networkidle")
            sizes.clear()
            paths.clear()
        page.goto(url)
        page.wait_for_timeout(400)
        home = sum(sizes)
        assert not any(".mp4" in p or p.endswith((".ts", ".m3u8")) for p in paths)
        button = page.locator(f'[data-watch="{i}"]').first
        button.evaluate("""b => b.addEventListener('click', () => {
          const start = performance.now(), now = () => Math.round(performance.now()-start);
          const v = document.querySelectorAll('video')[b.dataset.watch];
          window.m = {frames: [], stalls: [], seek: null};
          let previous, waiting;
          function frame(t, info) {
            if (previous !== info.height) m.frames.push([now(), previous = info.height]);
            if (m.jump && Math.abs(info.mediaTime-m.target)<1 && !m.seek) m.seek=now()-m.jump;
            v.requestVideoFrameCallback(frame);
          }
          v.requestVideoFrameCallback(frame);
          v.onwaiting = () => { if(previous && !v.seeking && (!m.jump || m.seek)) waiting ??= now() };
          v.onplaying = () => { if(waiting) m.stalls.push(now()-waiting); waiting=null };
          window.jump = () => { m.jump=now(); m.target=v.duration*.72; v.currentTime=m.target };
        }, true)""")
        button.click()
        error_message = None
        try:
            page.wait_for_function("window.m?.frames.length", timeout=20000)
            if profile == "wave":
                speed(1)
            page.wait_for_timeout(4000)
            page.evaluate("jump()")
            if profile == "wave":
                page.wait_for_timeout(1500)
                speed(20)
            page.wait_for_function("m.seek", timeout=20000)
            page.wait_for_timeout(3000)
        except Exception as error:
            failed = True
            error_message = str(error)
        cached = page.evaluate("""performance.getEntriesByType('resource').filter(
            e=>e.name.includes('/vendor/') && e.transferSize===0 && e.decodedBodySize>0).length""")
        print(json.dumps(dict(browser=browser.version, channel=channel, profile=profile, warm=warm, cached=cached,
                              video=int(i), error=error_message, home=home, total=sum(sizes), metrics=page.evaluate("window.m"),
                              mp4=any(".mp4" in p for p in paths))), flush=True)
        page.close()
    browser.close()
raise SystemExit(int(failed))
