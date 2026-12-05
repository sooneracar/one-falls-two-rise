"""Screenshots of every Stake view (base game and free spins) with console errors, for review.

    python3 frontend/tools/check_views.py [--url http://localhost:8765/index.html] [--out /tmp/views]

Serve the frontend first (python3 -m http.server 8765 inside frontend/). Needs Python Playwright and a Chromium/Chrome.
"""
import argparse
import asyncio
import os

from playwright.async_api import async_playwright

VIEWS = [
    ("desktop", 1920, 1080), ("laptop", 1366, 768), ("popout_l", 1024, 576), ("popout_s", 480, 270),
    ("mobile", 390, 844), ("mobile_small", 360, 640), ("landscape", 844, 390), ("landscape_small", 640, 360),
]


async def shoot(browser, url, name, w, h, out, errors):
    for state, query, wait_after_spin in (("base", "", 0), ("freespins", "?demo_force=bonus", 16000)):
        page = await browser.new_page(viewport={"width": w, "height": h})
        page.on("pageerror", lambda e: errors.append(f"{name}/{state}: {e}"))
        page.on("console", lambda m: errors.append(f"{name}/{state}: {m.text}") if m.type == "error" else None)
        await page.goto(url + query)
        await page.wait_for_timeout(3000)
        if wait_after_spin:
            await page.click("#btn-spin")
            await page.wait_for_timeout(wait_after_spin)
        await page.screenshot(path=os.path.join(out, f"{name}_{state}.png"))
        overlap = await page.evaluate("""() => {
            const boxes = [...document.querySelectorAll('#ui-stage > button, #buy-box > button, #spin-box > button, #info-bar')]
              .filter(e => !e.hidden && e.offsetParent !== null).map(e => [e.id || e.className, e.getBoundingClientRect()]);
            const out = [];
            for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i][1], b = boxes[j][1];
              if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(boxes[i][0] + ' x ' + boxes[j][0]);
            }
            const off = boxes.filter(([n, r]) => r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(([n]) => n);
            return {overlap: out, offscreen: off};
        }""")
        if overlap["overlap"] or overlap["offscreen"]:
            errors.append(f"{name}/{state}: overlap {overlap['overlap']} offscreen {overlap['offscreen']}")
        await page.close()


async def main(url, out):
    os.makedirs(out, exist_ok=True)
    errors = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
                                          args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        for name, w, h in VIEWS:
            await shoot(browser, url, name, w, h, out, errors)
        await browser.close()
    print("\n".join(errors) if errors else "all views: no console errors, no overlapping or off-screen UI")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8765/index.html")
    parser.add_argument("--out", default="/tmp/views")
    args = parser.parse_args()
    asyncio.run(main(args.url, args.out))
