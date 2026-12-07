#!/usr/bin/env python3
"""Write worker/download-snapshot.json: the cumulative installer downloads of
every CartoVox release, from GitHub's own counts.

The homepage's live count (worker/public-downloads.js) asks GitHub from
Cloudflare, whose shared addresses often use up GitHub's anonymous allowance.
This snapshot, taken from a normal connection when the site is released, is
what the worker serves until it gets a live answer. Run it at every site
release, after the GitHub release is published:

    python3 tools/build-download-snapshot.py

It counts exactly what the worker counts (installers only, not update
manifests, checksums or the Mac update archive) and never writes a smaller
total over a larger one.
"""
from __future__ import annotations

import json
import re
import ssl
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

RELEASES = "https://api.github.com/repos/harsit14/cartovox-releases/releases"
OUT = Path(__file__).resolve().parent.parent / "worker" / "download-snapshot.json"
KEYS = ("total", "windows", "macos", "linux")


def tls_context() -> ssl.SSLContext:
    # python.org builds on macOS ship without CA certificates; use the system's.
    for cafile in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt"):
        if Path(cafile).exists():
            return ssl.create_default_context(cafile=cafile)
    return ssl.create_default_context()


def platform_of(name: str) -> str | None:
    if name == "cartovox-update.json" or re.match(r"SHA256SUMS", name, re.I) or name.endswith("-update.zip"):
        return None
    for word, platform in (("Windows", "windows"), ("macOS", "macos"), ("Linux", "linux")):
        if word in name:
            return platform
    return None


def fetch_releases() -> list[dict]:
    releases: list[dict] = []
    context = tls_context()
    for page in range(1, 6):
        request = urllib.request.Request(
            f"{RELEASES}?per_page=100&page={page}",
            headers={"User-Agent": "cartovox.org", "Accept": "application/vnd.github+json"},
        )
        with urllib.request.urlopen(request, timeout=30, context=context) as response:
            batch = json.load(response)
        releases.extend(batch)
        if len(batch) < 100:
            break
    return releases


def tally(releases: list[dict]) -> dict:
    counts = dict.fromkeys(KEYS, 0)
    for release in releases:
        for asset in release.get("assets") or []:
            platform = platform_of(str(asset.get("name") or ""))
            count = asset.get("download_count")
            if platform is None or not isinstance(count, int) or count < 0:
                continue
            counts[platform] += count
            counts["total"] += count
    return counts


def main() -> int:
    counts = tally(fetch_releases())
    previous = json.loads(OUT.read_text()) if OUT.exists() else {}
    if previous.get("total", 0) > counts["total"]:
        print(f"kept {OUT.name}: GitHub reports {counts['total']}, below the saved {previous['total']}")
        return 0
    counts["updated"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    OUT.write_text(json.dumps(counts, indent=2) + "\n")
    print(f"{OUT.name}: {counts['total']} downloads "
          f"(Windows {counts['windows']}, macOS {counts['macos']}, Linux {counts['linux']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
