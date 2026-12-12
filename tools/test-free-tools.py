"""Browser smoke checks for the seven free tools.

Run with Python Playwright and its Chromium and WebKit browsers installed.
Serves the checkout on loopback with the site's production CSP.
"""
import functools
import json
import re
import struct
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright
from preview import Handler

ROOT = Path(__file__).resolve().parents[1]
CSP = next(line.strip().split(": ", 1)[1] for line in (ROOT / "_headers").read_text().splitlines()
           if "Content-Security-Policy:" in line)


class Preview(Handler):
    redirects = {}

    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP)
        super().end_headers()


def check(page, base):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    locate = page.locator

    def open_tool(path):
        page.goto(base + "/free-tools/")
        assert locate(".tool-cover").count() == 7
        locate(f'.tool-cover[href="{path}"]').click()
        page.wait_for_url(base + path)
        assert locate(".nav-links [aria-current]").text_content().strip() == "Free tools"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    def download(button):
        with page.expect_download() as pending:
            locate(button).click()
        return pending.value.path().read_bytes()

    def png_size(button):
        data = download(button)
        assert data.startswith(b"\x89PNG")
        return struct.unpack(">II", data[16:24])

    page.goto(base + "/features/")
    if locate("#nav-toggle").is_visible():
        locate("#nav-toggle").click()
    locate('.nav-links a[href="/free-tools/"]').click()
    page.wait_for_url("**/free-tools/")

    open_tool("/calendar-maker/")
    locate("#cal-example").select_option("3")
    locate('[name=theme][value=Midnight]').check()
    assert json.loads(download("#cal-save"))["theme"] == "Midnight"
    assert b"#14233c" in download("#cal-svg")
    assert png_size("#cal-png")[0] > 0
    locate("#cal-share").click()
    expect(locate("#cal-share-url")).to_have_value(re.compile("#c="))
    saved = locate("#cal-share-url").input_value()
    page.goto(base + "/free-tools/")
    page.goto(saved)
    locate('.cal-sheet[data-theme="Midnight"]').wait_for()

    open_tool("/free-tools/islands/")
    locate("#shape").select_option("ring")
    locate("#seed").fill("Shore + sea #4")
    url = page.url
    assert png_size("#png") == (2400, 1560)
    page.goto(base + "/free-tools/")
    page.goto(url)
    assert locate("#seed").input_value() == "Shore + sea #4"
    assert locate("#shape").input_value() == "ring"

    open_tool("/free-tools/stars/")
    locate("#clear").click()
    for i in [2, 7, 4]:
        locate(f'[data-star="{i}"]').click()
    locate("#next").click()
    for i in [7, 9]:
        locate(f'[data-star="{i}"]').press("Enter")
    locate("#scatter").click()
    assert locate("#sky-art polyline").count() == 0
    locate("#undo").click()
    assert locate("#sky-art polyline").count() == 2
    locate("#title").fill("Bird & <Moon>")
    svg = download("#svg")
    assert b"star-hit" not in svg and "Bird & <Moon>" in "".join(ElementTree.fromstring(svg).itertext())
    assert png_size("#png") == (2160, 1404)

    open_tool("/free-tools/tokens/")
    locate("#portrait").set_input_files(ROOT / "img/compact/coasts.webp")
    locate("#crop").wait_for()
    locate("#zoom").fill("175")
    locate("#metal").select_option("Jade")
    assert locate("#token").evaluate("""canvas => {
        const ctx = canvas.getContext("2d");
        return ctx.getImageData(0,0,1,1).data[3] === 0 && ctx.getImageData(512,512,1,1).data[3] === 255;
    }""")
    assert png_size("#png") == (1024, 1024)
    locate("#clear").click()
    assert locate("#letters").is_enabled()

    open_tool("/free-tools/names/")
    locate("#root").fill("Val")
    locate("#count").select_option("24")
    for subject in ["Island", "House", "Mountain", "Forest", "Fortress"]:
        locate("#subject").select_option(subject)
        for length in ["short", "regular", "long"]:
            locate("#length").select_option(length)
            assert len(set(locate("#batch button").all_text_contents())) == 24
    pick = locate("#batch button").first
    name = pick.inner_text()
    pick.click()
    locate("#roll").click()
    assert download("#save-list").decode() == name

    open_tool("/free-tools/flags/")
    locate("#cut").select_option("fork")
    locate("#emblem-size").fill("110")
    locate("#layout").select_option("diamond")
    locate("#symbol").select_option("wave")
    locate('[aria-label="Ocean palette"]').click()
    svg = download("#svg")
    assert b"#133552" in svg and ElementTree.fromstring(svg).get("viewBox") == "0 0 1200 800"
    assert png_size("#png") == (3600, 2400)

    open_tool("/free-tools/travel/")
    locate("#unit").select_option("mi")
    assert locate("#totals").inner_text().startswith("52.1952 mi")
    locate("#unit").select_option("km")
    locate(".remove").last.click()
    locate(".leg select").select_option("1")
    distance = locate(".leg input[type=number]")
    distance.fill("192")
    assert locate("#arrival").inner_text() == "Day 6 · 16:00"
    distance.fill("196")
    assert locate("#arrival").inner_text() == "Day 8 · 09:00"
    locate("#rest").fill("0")
    assert locate("#arrival").inner_text() == "Day 7 · 09:00"
    locate("#speed").fill("0")
    assert locate("#copy-route").is_disabled()
    locate("#speed").fill("4")
    locate("#conditions").select_option(".8")
    locate("#depart").fill("21:30")
    assert b"21:30" in download("#save-route")
    assert not errors, errors


if __name__ == "__main__":
    handler = functools.partial(Preview, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            for engine, width in [(pw.chromium, 1366), (pw.webkit, 390)]:
                browser = engine.launch()
                page = browser.new_page(viewport={"width": width, "height": 840},
                                        is_mobile=width < 500, has_touch=width < 500, reduced_motion="reduce")
                page.set_default_timeout(10000)
                check(page, f"http://127.0.0.1:{server.server_port}")
                browser.close()
                print(f"ok - seven tools in {engine.name} at {width}px")
        finally:
            server.shutdown()
