#!/usr/bin/env python3
"""Build /memory-lane/: one seed, built again by every tagged version.

    python3 tools/build-memory-lane.py ~/.cvx-tools/memory-lane

<captures> holds what each tag produced when it was run from source:

    keep/<tag>/01_relief.png      the world map that version drew (quick build)
    shots/<tag>-world.png         the app with that world open (2x, 1440x900)
    shots/<tag>-home.png          the app's first screen, used when no world shot exists

The captures come from running `generate.py --quick --seed 943767500` and
`studio.py` in a detached worktree of each tag, with the data folder pointed at
a scratch directory. Versions, dates and headlines are read from
releases/index.html, so this page cannot disagree with the release archive.
Pictures are written to img/lane/. Run tools/stamp-assets.py and
tools/build-sitemap.py afterwards.
"""
from __future__ import annotations

import html
import hashlib
import re
import sys
from datetime import date
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import site_chrome  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "img" / "lane"
PAGE = ROOT / "memory-lane" / "index.html"
SEED = 943767500

# Versions with no entry in the release archive.
EXTRA = {"0.1.0": ("2026-08-23", "The first invited technical alpha")}
# Tags whose screenshot should be the first screen rather than the open world.
USE_HOME: set[str] = set()

ERAS = [  # id, title, blurb, first version, last version
    ("cartovox-1", "CartoVox 1", "Free public releases.", "1.0.0", "9"),
    ("delta", "Delta builds", "Invited testers, sixteen builds in seven weeks.", "0.9.2", "0.9.18"),
    ("named", "The new name", "Atlas Studio becomes CartoVox.", "0.8.3", "0.9.1"),
    ("atlas-studio", "Atlas Studio", "The first three weeks, under the first name.", "0.1.0", "0.8.2"),
]
DELTA = {"0.9.2": "V1", "0.9.4": "V3", "0.9.5": "V4", "0.9.6": "V5", "0.9.7": "V6",
         "0.9.8": "V7", "0.9.9": "V8", "0.9.10": "V9", "0.9.11": "V10", "0.9.12": "V11",
         "0.9.13": "V12", "0.9.14": "V13", "0.9.15": "V14", "0.9.16": "V15",
         "0.9.17": "V16", "0.9.18": "V16.1"}


def key(version: str) -> tuple[int, ...]:
    return tuple(int(p) for p in version.split("."))


def tag_of(version: str) -> str:
    return f"v{version}"


def product(version: str) -> str:
    if key(version) < (0, 8, 3):
        return f"Atlas Studio {version}"
    if version in DELTA:
        return f"CartoVox Delta {DELTA[version]}"
    return f"CartoVox {version}"


def long_date(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%B %Y')}"


def archive() -> dict[str, tuple[str, str, str]]:
    """version -> (iso date, headline, href) from the release archive."""
    text = (ROOT / "releases" / "index.html").read_text(encoding="utf-8")
    rows = re.findall(
        r'<a class="release-row" id="v([^"]+)" href="([^"]+)"><span class="rv">[^<]*</span>'
        r'<time datetime="([^"]+)">[^<]*</time><span class="rh">(.*?)</span></a>', text)
    return {v: (iso, head, href) for v, href, iso, head in rows}


def encode(src: Path, dest: Path, width: int, quality: int = 80) -> tuple[int, int]:
    im = Image.open(src).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=quality, method=6)
    return im.size


def picture(name: str, size: tuple[int, int], alt: str, eager: bool = False) -> str:
    load = 'fetchpriority="high"' if eager else 'loading="lazy" decoding="async"'
    return (f'<img src="/img/lane/{name}" width="{size[0]}" height="{size[1]}" '
            f'alt="{html.escape(alt)}" {load}>')


def main() -> None:
    captures = Path(sys.argv[1])
    keep, shots = captures / "keep", captures / "shots"
    notes = archive()
    versions = sorted({d.name[1:] for d in keep.iterdir()
                       if (d / "01_relief.png").exists()}, key=key)
    if not versions:
        raise SystemExit("no captures found")

    entries = {}
    for v in versions:
        tag = tag_of(v)
        iso, head, href = notes.get(v, (*EXTRA.get(v, ("", "")), ""))
        slug = v.replace(".", "-")
        m = encode(keep / tag / "01_relief.png", OUT / f"{slug}-map.webp", 1440, 84)
        shot = shots / f"{tag}-world.png"
        if tag in USE_HOME or not shot.exists():
            shot = shots / f"{tag}-home.png"
        a = encode(shot, OUT / f"{slug}-app.webp", 1280, 78) if shot.exists() else None
        entries[v] = dict(v=v, slug=slug, iso=iso, head=head, href=href, map=m, app=a)

    first, last = versions[0], versions[-1]
    # Repeated maps share a playback image and a shorter hold. Keep every
    # original capture in the archive, including builds with UI-only changes.
    seen = {}
    for v in versions:
        e = entries[v]
        name = e["slug"] + "-map.webp"
        digest = hashlib.sha256((OUT / name).read_bytes()).digest()
        e["frame"] = seen.setdefault(digest, name)

    toc, body = [], []
    for era_id, title, blurb, lo, hi in ERAS:
        inside = [v for v in reversed(versions) if key(lo) <= key(v) <= key(hi)]
        if not inside:
            continue
        toc.append(f'      <a href="#{era_id}"><span>{title}</span><small>{len(inside)}</small></a>')
        rows = []
        for v in inside:
            e = entries[v]
            name = product(v)
            when = (f'<time datetime="{e["iso"]}">{long_date(e["iso"])}</time>' if e["iso"] else "")
            head = f'<p class="lane-head">{e["head"]}</p>' if e["head"] else ""
            link = (f'<a class="lane-notes" href="{e["href"]}">Release notes →</a>' if e["href"] else "")
            figs = [f'<figure class="lane-fig lane-map">{picture(e["slug"] + "-map.webp", e["map"], f"The world {name} built from seed {SEED}")}'
                    f'<figcaption>Seed {SEED}, as {v} built it</figcaption></figure>']
            if e["app"]:
                figs.append(f'<figure class="lane-fig lane-app">{picture(e["slug"] + "-app.webp", e["app"], f"{name} running")}'
                            f'<figcaption>The app at {v}</figcaption></figure>')
            rows.append(
                f'      <article class="lane-entry" id="v{v}" data-frame="/img/lane/{e["frame"]}">\n'
                f'        <header class="lane-meta"><h3><span class="rv">{v}</span> {html.escape(name)}</h3>{when}{link}</header>\n'
                f'        {head}\n'
                f'        <div class="lane-figs">{"".join(figs)}</div>\n'
                f'      </article>')
        body.append(
            f'    <section class="release-era lane-era" id="{era_id}" aria-labelledby="{era_id}-title">\n'
            f'      <h2 id="{era_id}-title">{title}</h2>\n      <p>{blurb}</p>\n'
            + "\n".join(rows) + "\n    </section>")

    f, l = entries[first], entries[last]
    days = (date.fromisoformat(l["iso"]) - date.fromisoformat(f["iso"])).days
    then_now = (
        '    <section class="lane-then-now" aria-label="Then and now">\n'
        f'      <figure class="lane-fig">{picture(f["slug"] + "-map.webp", f["map"], f"The world as {product(first)} drew it", True)}'
        f'<figcaption><b>{product(first)}</b> · {long_date(f["iso"])}</figcaption></figure>\n'
        f'      <figure class="lane-fig">{picture(l["slug"] + "-map.webp", l["map"], f"The same seed as {product(last)} draws it", True)}'
        f'<figcaption><b>{product(last)}</b> · {long_date(l["iso"])}</figcaption></figure>\n'
        '    </section>')

    chapters = []
    for era_id, title, _, lo, hi in reversed(ERAS):
        inside = [v for v in versions if key(lo) <= key(v) <= key(hi)]
        if inside:
            chapters.append(f'<button type="button" data-era="{era_id}">{title}</button>')
    film = f"""
  <section id="flipbook" class="film" aria-labelledby="film-title" hidden>
    <div class="film-inner">
      <header class="film-heading">
        <div>
          <p class="eyebrow">Memory lane <span>Seed {SEED}</span></p>
          <h1 id="film-title">One seed. <em>{len(versions)} versions.</em></h1>
        </div>
        <p>Watch {days} days of changes unfold. Keep an eye on the continents when Delta V3 arrives.</p>
      </header>
      <div class="film-player">
        <button type="button" class="film-picture film-world" aria-label="Enlarge world map" aria-haspopup="dialog">
          <span class="film-stack"></span>
          <span class="film-expand" aria-hidden="true"><svg class="instrument" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></svg></span>
        </button>
        <div class="film-aside">
          <button type="button" class="film-picture film-app" aria-label="Enlarge app screenshot" aria-haspopup="dialog">
            <span class="film-stack"></span>
            <span class="film-expand" aria-hidden="true">App view <svg class="instrument" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></svg></span>
          </button>
          <div class="film-copy">
            <time></time>
            <h2></h2>
            <p></p>
            <a href="#v{first}">View this entry ↓</a>
          </div>
        </div>
        <div class="film-controls" role="group" aria-label="Flipbook playback">
          <div class="film-transport">
            <button type="button" class="film-back" aria-label="Previous version"><svg class="instrument" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14m14-13-10 6 10 6z"/></svg></button>
            <button type="button" class="btn btn-gold film-play">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2l13 8-13 8z"/></svg><span>Play film</span>
            </button>
            <button type="button" class="film-next" aria-label="Next version"><svg class="instrument" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5v14M5 6l10 6-10 6z"/></svg></button>
          </div>
          <div class="film-track">
            <progress max="{len(versions)-1}" value="0" aria-hidden="true"></progress>
            <input type="range" min="1" max="{len(versions)}" value="1" aria-label="Version">
          </div>
          <span class="film-index" aria-hidden="true"></span>
          <select aria-label="Playback speed">
            <option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option>
          </select>
        </div>
        <nav class="film-chapters" aria-label="Jump to a chapter">{''.join(chapters)}</nav>
      </div>
      <span class="sr-only film-status" role="status"></span>
      <dialog class="film-screen" aria-label="Enlarged flipbook">
        <div class="film-bar">
          <span></span>
          <button type="button" class="film-swap">Show app</button>
          <button type="button" class="film-close" aria-label="Close enlarged view" autofocus>×</button>
        </div>
        <div class="film-stack"></div>
      </dialog>
    </div>
  </section>"""

    title = "A trip down memory lane — CartoVox"
    desc = (f"Play the CartoVox flipbook from {product(first)} to {product(last)}. "
            f"{len(versions)} versions in {days} days, each with the map it drew and the app as it looked.")
    toc_html = "\n".join(toc)
    page = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{html.escape(desc)}">
  <link rel="canonical" href="https://cartovox.org/memory-lane/">
  <meta name="theme-color" content="#0b0c10">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{html.escape(desc)}">
  <meta property="og:url" content="https://cartovox.org/memory-lane/">
  <meta property="og:image" content="https://cartovox.org/img/social-card.jpg">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="64x64" href="/img/icon-64.png">
  <link rel="apple-touch-icon" href="/img/icon-180.png">
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/guide.css">
  <link rel="stylesheet" href="/css/lane.css">
</head>
<body class="doc-page release-page lane-page">
<a class="skip" href="#main">Skip to content</a>
{site_chrome.header("/memory-lane/")}
<main id="main">
{film}
<div class="guide" id="album">
  <aside class="guide-toc" aria-label="Memory lane navigation">
    <p class="eyebrow">Memory lane</p>
    <nav class="toc-list">
{toc_html}
    </nav>
  </aside>
  <div class="guide-body">
    <header class="guide-head">
      <p class="eyebrow">Release album</p>
      <noscript><h1>A trip down memory lane.</h1></noscript>
      <h2>Then and now</h2>
      <p class="lede">Compare {product(first)} with {product(last)}, then browse every release below, newest first.</p>
      <p class="muted small">We ran each version from source in December 2026 with seed {SEED} at quick resolution. The same continents appeared through Delta V1. In Delta V3, a rebuilt simulation gave that seed a different geography. See what changed in the <a href="/releases/">release archive</a>.</p>
      <details class="mobile-contents"><summary>Jump to</summary><nav class="toc-list mobile-toc" aria-label="Memory lane navigation">
{toc_html}
      </nav></details>
    </header>
{then_now}
{chr(10).join(body)}
  </div>
</div>
</main>
{site_chrome.footer()}
<script src="/js/site.js" defer></script>
<script src="/js/lane.js" defer></script>
</body>
</html>
"""
    PAGE.parent.mkdir(parents=True, exist_ok=True)
    PAGE.write_text(page, encoding="utf-8")
    print(f"{len(versions)} versions, {first} to {last}, {days} days -> {PAGE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
