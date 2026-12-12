#!/usr/bin/env python3
"""Copy the app's equirectangular maps for the homepage globe."""
import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORLDS = ("ringed-world", "snowball", "shattered-archipelago", "tidally-locked")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path)
    source = parser.parse_args().app / "web/assets/discover"
    target = ROOT / "img/worlds"
    target.mkdir(exist_ok=True)
    for world in WORLDS:
        shutil.copyfile(source / world / "map.webp", target / f"{world}.webp")
    shutil.copyfile(source / "ringed-world/globe.webp", target / "poster.webp")
