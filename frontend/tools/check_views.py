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
    ("review_popout_s", 400, 225), ("review_popout_l", 800, 450), ("review_mobile", 425, 812),
    ("mobile", 390, 844), ("mobile_small", 360, 640), ("landscape", 844, 390), ("landscape_small", 640, 360),
]


async def shoot(browser, url, name, w, h, out, errors):
    for state, query, wait_after_spin in (("splash", "", 0), ("base", "", 0), ("buy", "", -1), ("freespins", "?demo_force=bonus", 16000)):
        page = await browser.new_page(viewport={"width": w, "height": h})
        page.on("pageerror", lambda e: errors.append(f"{name}/{state}: {e}"))
        page.on("console", lambda m: errors.append(f"{name}/{state}: {m.text}") if m.type == "error" else None)
        await page.goto(url + query)
        await page.wait_for_timeout(3000)
        if state == "splash":
            await page.screenshot(path=os.path.join(out, f"{name}_{state}.png"))
            await page.close()
            continue
        if await page.locator("#loading.tap").count():  # no autoplay in headless: one tap starts the sound
            await page.mouse.click(w // 2, h // 2)
            await page.wait_for_timeout(800)
        await page.click("#splash-go")  # start screen
        await page.wait_for_timeout(500)
        if wait_after_spin > 0:
            await page.click("#btn-spin")
            await page.wait_for_timeout(wait_after_spin)
        if wait_after_spin < 0:  # buy panel open, bet raised once with its own + button
            await page.click("#btn-buy")
            await page.click("#buy-plus")
            await page.wait_for_timeout(300)
            prices = await page.evaluate("[document.getElementById('buy-bet').textContent, document.getElementById('price-bonus').textContent, document.getElementById('price-super').textContent, document.getElementById('val-bet').textContent]")
            if prices != ["$2.00", "$400.00", "$800.00", "$2.00"]:
                errors.append(f"{name}/{state}: buy panel bet/prices {prices}")
            box = await page.evaluate("""() => { const out = []; for (const id of ['buy-minus', 'buy-plus', 'buy-close']) { const r = document.getElementById(id).getBoundingClientRect(); out.push([id, r.left, r.top, r.right, r.bottom]); }
              for (const e of document.querySelectorAll('.card, .buy-bet-val')) { const r = e.getBoundingClientRect(); out.push([e.className, r.left, r.top, r.right, r.bottom]); } return out; }""")
            off = [b[0] for b in box if b[1] < 0 or b[2] < 0 or b[3] > w + 1 or b[4] > h + 1]
            if off:
                errors.append(f"{name}/{state}: off-screen in buy panel {off}")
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
