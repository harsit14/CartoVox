"""Browser smoke checks for the seven free tools, portable kit and homepage replays.

Run with Python Playwright and its Chromium and WebKit browsers installed.
Serves the checkout on loopback with the site's production CSP.
"""
import functools
import io
import json
import re
import struct
import threading
import zipfile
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

    def keep(count):
        locate("#kit-save").click()
        expect(locate("#kit-status")).to_contain_text("Saved")
        expect(locate("[data-kit-count]")).to_have_text(str(count))

    def png_size(button):
        data = download(button)
        assert data.startswith(b"\x89PNG")
        return struct.unpack(">II", data[16:24])

    page.goto(base + "/features/")
    if locate("#nav-toggle").is_visible():
        locate("#nav-toggle").click()
    locate('.nav-links a[href="/free-tools/"]').click()
    page.wait_for_url("**/free-tools/")
    assert page.evaluate("""() => {
        const kit = document.querySelector(".kit-banner").getBoundingClientRect();
        const island = document.querySelector(".archipelago").getBoundingClientRect();
        const gap = parseFloat(getComputedStyle(document.querySelector(".tool-shelf")).rowGap);
        return kit.left === island.left && kit.right === island.right &&
            gap > 0 && Math.abs(island.top - kit.bottom - gap) < 1;
    }"""), "The kit and island should share both edges and the tool grid's row gap"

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
    keep(1)

    open_tool("/free-tools/islands/")
    locate("#shape").select_option("ring")
    locate("#seed").fill("Shore + sea #4")
    page.wait_for_url("**/*seed=Shore+%2B+sea+%234*")
    url = page.url
    assert png_size("#png") == (2400, 1560)
    page.goto(base + "/free-tools/")
    page.goto(url)
    assert locate("#seed").input_value() == "Shore + sea #4"
    assert locate("#shape").input_value() == "ring"
    expect(locate("#kit-towns")).to_be_hidden()
    height = download("#heightmap")
    assert struct.unpack(">IIBB", height[16:26]) == (1404, 702, 16, 0)
    assert b"cartovox:heightmap\x00" in height
    keep(2)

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
    keep(3)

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
    locate("#kit-art select").select_option(index=1)
    locate("#crop").wait_for()
    keep(4)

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
    keep(5)
    open_tool("/free-tools/islands/")
    locate("#kit-towns").click()
    assert page.evaluate("new URLSearchParams(location.hash.slice(1)).get('town')") == name

    open_tool("/free-tools/flags/")
    locate("#cut").select_option("fork")
    locate("#emblem-size").fill("110")
    locate("#layout").select_option("diamond")
    locate("#symbol").select_option("wave")
    locate('[aria-label="Ocean palette"]').click()
    svg = download("#svg")
    assert b"#133552" in svg and ElementTree.fromstring(svg).get("viewBox") == "0 0 1200 800"
    assert png_size("#png") == (3600, 2400)
    keep(6)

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
    expect(locate("#kit-destinations option").first).to_have_attribute("value", name)
    keep(7)
    page.goto(base + "/free-tools/kit/")
    cards = locate("#kit-grid article")
    expect(cards).to_have_count(7)
    archive = download("#pack")
    with zipfile.ZipFile(io.BytesIO(archive)) as kit:
        assert kit.testzip() is None
        assert kit.read("02-islands-heightmap.png") == height
        assert json.loads(kit.read("01-calendar.json"))["theme"] == "Midnight"
        assert name in kit.read("Worldbook.md").decode()
        assert b"![[06-flags.png]]" in kit.read("Worldbook.md")
    # A damaged backup must leave the collection intact.
    locate("#archive").set_input_files({"name": "kit.zip", "mimeType": "application/zip", "buffer": archive[:-50]})
    expect(locate("#kit-status")).to_contain_text("Couldn’t read")
    expect(cards).to_have_count(7)
    locate("#archive").set_input_files({"name": "kit.zip", "mimeType": "application/zip", "buffer": archive})
    expect(cards).to_have_count(14)
    page.reload()
    expect(cards).to_have_count(14)
    page.once("dialog", lambda dialog: dialog.accept())
    cards.first.get_by_text("Remove").click()
    expect(cards).to_have_count(13)
    locate('a[href^="/calendar-maker/#kit="]').first.click()
    locate('.cal-sheet[data-theme="Midnight"]').wait_for()
    # Exercise the navigation and the actual public replay route under CSP.
    page.route("**/downloads.json", lambda route: route.fulfill(json={"total": 1234}))
    page.goto(base + "/?replay=impact&layer=2&challenge=1")
    expect(locate("#aftermath")).to_contain_text("challenge")
    expect(locate("#terrain")).to_have_attribute("src", re.compile(".*temperature"))
    expect(locate(".download-reach")).to_contain_text("1,234")
    locate(".replay-actions button").click()
    assert png_size("#save-print") == (1800, 772)
    with page.expect_download(timeout=45000) as pending:
        locate("#save-film").click()
    animation = pending.value.path().read_bytes()
    assert animation.startswith(b"\x89PNG") and b"acTL" + struct.pack(">I", 48) in animation
    page.keyboard.press("Escape")
    locate("#reset").click()
    expect(locate(".replay-actions")).to_be_hidden()
    locate('[aria-label="Next world"]').click()
    expect(locate(".spotlight-stories article:visible h2")).to_have_text("Einea")
    if locate("#nav-toggle").is_visible():
        locate("#nav-toggle").click()
    locate(".nav-more button").click()
    expect(locate("#more-links a")).to_have_count(6)
    locate('#more-links a[href="/about/"]').click()
    page.wait_for_url(base + "/about/")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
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
                print(f"ok - seven tools, kit, homepage and navigation in {engine.name} at {width}px")
        finally:
            server.shutdown()
