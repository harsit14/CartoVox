#!/usr/bin/env python3
"""Stamp styles, scripts, fonts, branding and product screenshots with hashes.

    python3 tools/stamp-assets.py

Content hashes make changed assets fetch under new URLs, including branding
images cached for a month. Run this last, after any generator has written its
files. Manifest icon URLs are stamped before hashing the manifest itself.

It also turns any direct GitHub release link pasted into a page (a release
file, a release page, or latest) into the site's counted form under /get/
(worker/downloads.js), so a release edit can paste GitHub's own addresses.
"""
from __future__ import annotations

import hashlib
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ("css/kit.css", "js/kit.js", "js/collection.js", "js/binary.js", "js/replay.js", "css/about.css", "css/site.css", "css/guide.css", "css/home.css", "css/gallery.css", "js/gallery.js", "js/site.js",
          "js/guide.js", "js/tour.js", "js/studio.js", "js/paths.js", "css/paths.css", "js/globe.js", "js/home.js", "img/windrose.svg",
          "css/lane.css", "js/lane.js", "css/checklist.css", "js/checklist.js", "img/instruments.svg",
          "js/islands.js", "js/stars.js", "js/tokens.js",
          "css/free-tools.css", "js/free-tools.js", "js/names.js", "js/flags.js", "js/journey.js",
          "css/calendar.css", "js/calendar-core.js", "js/calendar.js", "css/compare.css", "js/eruption.js", "img/orelan-ash.webp", "img/orelan-ash.json",
          "img/orelan-events.webp", "img/orelan-events.json")
BRANDING = ("img/nav-mark-v3.svg", "img/wordmark-v3.svg", "img/lockup-v3.svg",
            "favicon.ico", "img/icon-32.png", "img/icon-64.png", "img/icon-180.png",
            "img/icon-192.png", "img/icon-512.png", "img/social-card.jpg")
# The map furniture and the home page's globe (tools/build-furniture.py,
# tools/build-worlds.py, tools/build-tour.py) appear in CSS and HTML.
TOUR = tuple(p.relative_to(ROOT).as_posix() for p in sorted((ROOT / "img" / "tour").glob("*.webp")))
COMPACT = tuple(p.relative_to(ROOT).as_posix() for p in sorted((ROOT / "img/compact").glob("*.webp")))
FURNITURE = (*TOUR, *COMPACT, "img/orelan-relief.webp", "img/orelan-temperature.webp", "img/orelan-realms.webp",
             "img/orelan-relief-winter.webp", "img/orelan-relief-summer.webp",
             "img/orelan-temperature-winter.webp", "img/orelan-temperature-summer.webp",
             "img/worlds/poster.webp", "img/meridian-ring.svg",
             "img/rose.svg", "img/rose-paper.svg", "img/rose-small.svg")
FONTS = tuple(path.relative_to(ROOT).as_posix() for path in sorted((ROOT / "fonts").glob("*"))
              if path.suffix in {".woff2", ".ttf"})
SCREENSHOTS = tuple(path.relative_to(ROOT).as_posix()
                    for path in [*sorted((ROOT / "img").glob("app-*.webp")),
                                 *sorted((ROOT / "img" / "worlds").glob("*.webp"))])


def stamp(text: str, rel: str, digest: str) -> str:
    pattern = re.compile(r"(/" + re.escape(rel) + r")(?:(?:\?v=)[0-9a-f]+)?")
    return pattern.sub(lambda m: f"{m.group(1)}?v={digest}", text)


RELEASES = "https://github.com/harsit14/cartovox-releases/releases/"
# GitHub release addresses and their counted /get/ forms; the Worker
# redirects each back to exactly the address on the left.
RELEASE_LINKS = (
    (re.compile(re.escape(RELEASES) + r"download/(v[0-9][0-9A-Za-z.-]*)/([A-Za-z0-9][A-Za-z0-9._+-]*)"), r"/get/\1/\2"),
    (re.compile(re.escape(RELEASES) + r"latest/download/([A-Za-z0-9][A-Za-z0-9._+-]*)"), r"/get/latest/\1"),
    (re.compile(re.escape(RELEASES) + r"tag/(v[0-9][0-9A-Za-z.-]*)"), r"/get/\1"),
    (re.compile(re.escape(RELEASES) + r"latest(?![/A-Za-z0-9])"), "/get/latest"),
)


def count_download_links(text: str) -> str:
    for pattern, replacement in RELEASE_LINKS:
        text = pattern.sub(replacement, text)
    return text


def main() -> None:
    font_stamps = {}
    for rel in FONTS:
        digest = hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()[:10]
        font_stamps[rel] = digest
    for rel in FURNITURE:
        font_stamps[rel] = hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()[:10]
    for name in ("kit.css", "about.css", "site.css", "home.css", "gallery.css", "paths.css", "checklist.css", "free-tools.css"):
        css_path = ROOT / "css" / name
        css = original_css = css_path.read_text(encoding="utf-8")
        for rel, digest in font_stamps.items():
            css = stamp(css, rel, digest)
        if css != original_css:
            css_path.write_text(css, encoding="utf-8")

    stamps = {}
    for rel in (*ASSETS, *BRANDING, *SCREENSHOTS):
        digest = hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()[:10]
        stamps[rel] = digest
    manifest_path = ROOT / "site.webmanifest"
    manifest = original_manifest = manifest_path.read_text(encoding="utf-8")
    for rel, digest in stamps.items():
        manifest = stamp(manifest, rel, digest)
    if manifest != original_manifest:
        manifest_path.write_text(manifest, encoding="utf-8")
    stamps["site.webmanifest"] = hashlib.sha256(manifest_path.read_bytes()).hexdigest()[:10]
    changed = 0
    for page in ROOT.rglob("*.html"):
        if ".git" in page.parts:
            continue
        text = original = page.read_text(encoding="utf-8")
        text = count_download_links(text)
        for rel, digest in {**font_stamps, **stamps}.items():
            text = stamp(text, rel, digest)
        if text != original:
            page.write_text(text, encoding="utf-8")
            changed += 1
    for rel, digest in stamps.items():
        print(f"  {rel} → ?v={digest}")
    for rel, digest in font_stamps.items():
        print(f"  {rel} → ?v={digest}")
    print(f"  {changed} page(s) restamped")
    subprocess.run([sys.executable, str(ROOT / "tools" / "build-sitemap.py")], check=True)


if __name__ == "__main__":
    main()
