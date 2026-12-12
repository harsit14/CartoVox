#!/usr/bin/env python3
"""Export the world picker from built Discover worlds, using the app's map renderers.

Pass the app source and one or more throwaway library worlds/ directories.
Build the matching Discover recipes first. A map tile cache may be written
inside these copies. Requires the app dependencies and Playwright Chromium.
"""
import argparse
import base64
import json
from pathlib import Path
import shutil
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WORLDS = (
    "great-rivers", "the-gilded-rim", "the-lantern-sea",
    "ringed-world", "six-straits", "the-hollow-crown",
    "snowball", "shattered-archipelago", "tidally-locked",
)


def png(data):
    return "data:image/png;base64," + base64.b64encode(data).decode("ascii")


def sheet(world, kind):
    if kind == "disc":
        from world.manifest import load_manifest
        from world.region_worlds import MANIFEST_KEY
        from world.region_views import render_picture
        spec = load_manifest(str(world))[MANIFEST_KEY]
        image = render_picture(str(world), spec["region"], spec["level"], 1800, 1800)
        yield dict(image=png(image))
    elif kind == "flat":
        yield dict(image=png((world / "maps/biomes.png").read_bytes()))
    else:
        from world.map_tiles import render_tile
        for y in range(2):
            for x in range(4):
                args = (str(world), "biomes", 1, x, y)
                opts = dict(rivers=True, lakes=True, graticule=False)
                raster = render_tile(*args, **opts)
                ink = render_tile(*args, **opts, geography=True)
                yield dict(image=png(raster.read_bytes()), x=x, y=y,
                           **json.loads(ink.read_text()))


# Assemble unprojected map tiles like the app viewer. Each raster has extra
# pixels around its edges, and its coasts and rivers are separate paths.
PAINT = """async tiles => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  for (const tile of tiles) {
    const image = new Image();
    image.src = tile.image;
    await image.decode();
    if (!tile.size) {
      canvas.width = image.width;
      canvas.height = image.height;
      ctx.drawImage(image, 0, 0);
      break;
    }
    const {x, y, size, bleed, paths} = tile;
    if (!x && !y) {
      canvas.width = 4 * size;
      canvas.height = 2 * size;
    }
    ctx.save();
    ctx.translate(x * size, y * size);
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();
    ctx.drawImage(image, -bleed, -bleed);
    ctx.lineJoin = ctx.lineCap = "round";
    for (const line of paths) {
      ctx.lineWidth = line.width;
      ctx.strokeStyle = line.colour;
      ctx.stroke(new Path2D(line.d));
    }
    ctx.restore();
  }
  return canvas.toDataURL("image/webp", .88).split(",")[1];
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path)
    parser.add_argument("libraries", type=Path, nargs="+")
    parser.add_argument("--only", nargs="+", choices=WORLDS, default=WORLDS)
    args = parser.parse_args()
    sys.path.insert(0, str(args.app.resolve()))
    source = args.app / "web/assets/discover"
    target = ROOT / "img/worlds"
    target.mkdir(exist_ok=True)
    data = json.loads((source / "catalogue.json").read_text())
    recipes = {r["id"]: r for r in data["worlds"] + data["entries"]}
    worlds = {json.loads(p.read_text())["seed"]: p.parent.resolve()
              for library in args.libraries for p in library.glob("*/world_config.json")}
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        for key in args.only:
            recipe = recipes[key]
            seed = recipe["recipe"]["seed"]
            if seed not in worlds:
                parser.error(f"Build {recipe['name']} (seed {seed}) in the temporary library first")
            tiles = list(sheet(worlds[seed], recipe.get("kind")))
            asset = base64.b64decode(page.evaluate(PAINT, tiles))
            (target / f"{key}.webp").write_bytes(asset)
            print(key, len(asset), "bytes")
        browser.close()
    shutil.copyfile(source / "ringed-world/globe.webp", target / "poster.webp")


if __name__ == "__main__":
    main()
