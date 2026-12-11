"""Render homepage maps from CartoVox grids, plans and Discover geometry.
Run python3 -B tools/build-tour.py ../FantasyMap, then tools/stamp-assets.py.
"""
import json
import math
import random
import runpy
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

APP = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(APP))
from world import city_plans

WORLD = APP / "worlds/world_90ae45f361f3"
OUT = Path(__file__).resolve().parents[1] / "img/tour"
OUT.mkdir(exist_ok=True)
utils = runpy.run_path(str(Path(__file__).with_name("build-orelan.py")))
sample, edge, palette = (utils[key] for key in ("sample", "edge", "palette"))
W, H = 1800, 1200


def save(name, rgb, quality=78):
    Image.fromarray(np.clip(rgb, 0, 255).astype("uint8")).save(
        OUT / (name + ".webp"), quality=quality, method=5)


def grids(data):
    rng = np.random.default_rng(3645)
    y, x = np.indices((H, W), dtype="f") / 3

    def noise(period):
        grid = rng.standard_normal((int(400/period)+2, int(600/period)+2), dtype="f")
        return sample(grid, x/period, y/period)

    grain = sum(noise(2**i) * 1.44**i for i in range(-2, 3)) * .4
    paper = noise(.37) * 4 + noise(6) * 1.4
    # Natural relief around the equatorial coasts of Caelaceleb.
    u, v = 270 + x + grain * .6, 180 + y + noise(2) * .6
    height = sample(data["elevation"], u, v)
    land = sample(data["land"], u, v) > .5
    relief = np.maximum(height, 0)
    ridges = 1 - abs(grain + .6 * noise(6))
    terrain = relief + ridges * (50 + relief**.8)
    dy, dx = np.gradient(terrain)
    light = (dx + dy) / np.sqrt(dx**2 + dy**2 + 100**2)
    rock = palette(terrain, [(0, (75, 108, 79)), (580, (116, 121, 72)),
                             (1200, (187, 141, 77)), (2600, (124, 87, 63)),
                             (4800, (215, 188, 150)), (6200, (251, 249, 236))])
    water = palette(-height + grain * 90, [(0, (38, 139, 142)), (450, (18, 89, 108)),
                                            (1800, (10, 51, 76)), (5000, (6, 20, 38))])
    rgb = np.where(land[..., None], rock * (1 + light * .54)[..., None], water)
    rgb[(sample(data["is_river"], u, v) > .5) & land] = (82, 170, 178)
    rgb[edge(land)] = (244, 217, 153)
    save("coasts", rgb + paper[..., None])

    # Two vector fields, side by side. Encode direction in red and green
    # and compress speed so slow gyres and fast jets are both legible.
    fields = []
    for key, factor in [("wind", 9), ("current", .14)]:
        a, b = [data[key+"_"+k][180:580:2, 270:870:2].astype("f") for k in "uv"]
        speed = np.hypot(a, b)
        scale = 125 * np.tanh(np.sqrt(speed / factor)) / np.maximum(speed, 1e-6)
        fields.append(np.stack([128 + scale*a, 128 - scale*b, np.zeros_like(a)], axis=-1))
    Image.fromarray(np.hstack(fields).round().astype("uint8")).save(
        OUT / "flow.webp", lossless=True, method=6)

    # A closer chart of the voyage between Selathilion and Duinidor.
    u, v = 430 + (x + grain) / 5, 445 + (y + noise(1)) / 5
    height = sample(data["elevation"], u, v)
    land = sample(data["land"], u, v) > .5
    topo = height + grain * 56
    ink = palette(topo, [(-4700, (66, 104, 110)), (-900, (96, 140, 141)),
                         (-100, (135, 170, 155)), (0, (177, 194, 159))])
    ground = palette(topo, [(0, (245, 223, 172)), (550, (226, 200, 145)),
                            (1600, (185, 149, 101)), (3200, (132, 103, 76)),
                            (4800, (244, 220, 162))])
    dy, dx = np.gradient(topo)
    rgb = np.where(land[..., None], ground, ink)
    rgb += (paper * 1.55 + 26 * (dx + dy) / np.sqrt(dx**2 + dy**2 + 65**2))[..., None]
    rgb[edge(np.floor(topo/420))] *= .89
    rgb[land & (sample(data["is_river"], u, v) > .53)] = (81, 118, 120)
    rgb[edge(land)] = (76, 55, 35)
    save("passage", rgb)


def atlas():
    # Identical coverage in two exports from Render Studio.
    for name, folder in [("paint", "full-4096px-537b248c243944189cb0e7ce589cd41b"),
                         ("borders", "full-4096px")]:
        subprocess.run(["cwebp", "-quiet", "-crop", "190", "676", "1800", "1200",
                        "-q", "85", str(WORLD / "renders" / folder / "composite.png"),
                        "-o", str(OUT / (name + ".webp"))], check=True)


def city(data):
    summary = json.loads((WORLD / "world_summary.json").read_text())
    seed = json.loads((WORLD / "world_config.json").read_text())["seed"]
    sites = city_plans.city_sites(summary["names"], summary["cradles"],
                                  summary["secondary_centres"], [], data["realm"])
    port = next(site for site in sites if site["key"] == "s10")
    plan = city_plans.plan_city(port, city_plans.terrain_context(port, data), seed)
    cx, cy = plan["centre"]

    def point(x, y):
        return round(1200 + (x-cx)*2800), round(600 + (y-cy)*2800)

    def path(line):
        return [point(*p) for p in line]

    for night in (True, False):
        rng = random.Random(521)
        sheet = Image.new("RGB", (W, H), "#162b31" if night else "#a6a77a")
        draw = ImageDraw.Draw(sheet)
        lamps = Image.new("L", (W, H))
        glow = ImageDraw.Draw(lamps)
        for _ in range(3600):
            x, y = rng.randrange(W), rng.randrange(H)
            r = rng.randrange(3, 23)
            draw.ellipse((x-r, y-r, x+r, y+r), rng.choice(
                ["#1c353a", "#162d35", "#182f32"] if night else ["#a19f72", "#acac7e", "#a4a275"]))
        for grove in plan["woods"]:
            x, y = point(grove["x"], grove["y"])
            for _ in range(350):
                a, b = int(rng.gauss(x, 70)), int(rng.gauss(y, 65))
                r = rng.randint(4, 18)
                draw.ellipse((a-r,b-r,a+r,b+r), "#10232a" if night else "#526337",
                             "#284343" if night else "#768752", 2)
        for block in plan["blocks"]:
            draw.polygon(path(block["polygon"]), "#323842" if night else "#d4b78a")
        for road in plan["roads"] + plan["streets"]:
            draw.line(path(road), "#82674e" if night else "#edd8a5", 6, joint="curve")
        for width,colour in [(62, "#091e2b"), (58, "#73949b"), (55, "#10445a" if night else "#539da9")]:
            draw.line(path(plan["river"]), colour, width, joint="curve")
        for road in plan["avenues"]:
            draw.line(path(road), "#412d24", 18, joint="curve")
            draw.line(path(road), "#bf8853" if night else "#f1d8a3", 14, joint="curve")
            for x, y in path(road)[::2]:
                glow.ellipse((x-3,y-3,x+3,y+3), 240)
        for b in plan["buildings"]:
            poly = path(b["polygon"])
            draw.polygon([(x+3, y+5) for x,y in poly], "#091825" if night else "#866743")
            fill = rng.choice(["#535467", "#435264", "#3e5263", "#39485a"] if night
                              else ["#b96749", "#bd8560", "#d79e6e", "#916345"])
            draw.polygon(poly, fill, "#0d1622" if night else "#523e31", 2)
            draw.line(poly[:2], "#dfac69" if night else "#ffe1a2", 2)
            if rng.random() < .8:
                a, b = poly[:2]
                x, y = (a[0]+b[0])//2, (a[1]+b[1])//2
                glow.ellipse((x-2,y-2,x+2,y+2), rng.randint(120,255))
        for lm in plan["landmarks"]:
            angle, dist = lm["angle"], lm["distance"]
            x, y = point(cx+math.cos(angle)*dist, cy+math.sin(angle)*dist)
            draw.ellipse((x-27,y-27,x+27,y+27), "#433938" if night else "#c58951", "#efc88d", 3)
            glow.ellipse((x-6,y-6,x+6,y+6),255)
        rgb = np.asarray(sheet).astype("f")
        if night:
            from PIL import ImageFilter
            rgb += (np.asarray(lamps, "f") + sum(np.asarray(lamps.filter(
                ImageFilter.GaussianBlur(r)), "f")*k for r,k in [(4, 3), (16, 9), (46, 11)]))[...,None] * [1,.55,.18]
        grain = np.random.default_rng(17).standard_normal((H,W,1), dtype="f") * 7
        save("lanterns" if night else "streets", rgb + grain, 85)


def tabletop():
    """Light the Drowned Lantern using the locations in its saved scene."""
    scene = json.loads((APP / "web/assets/discover/the-drowned-lantern/scene.json").read_text())
    board = Image.new("RGB", (W, H), "#1a2532")
    draw = ImageDraw.Draw(board)
    rng = random.Random(161)
    scale = 15
    def point(x, y):
        return round(1200 + (x-50)*scale), round(600 + (y-50)*scale)

    def box(x, y, a, b):
        return x-a, y-b, x+a, y+b

    for obj in scene["objects"]:
        if obj["kind"] != "rectangle":
            continue
        x, y = point(obj["x"], obj["y"])
        a = round(obj["size"]*scale/2)
        b = round(a*obj["aspect"])
        draw.rectangle(box(x,y,a,b), "#725134")
        for j in range(y-b,y+b,16):
            left = x-a
            while left < x+a:
                right = min(left+rng.randint(60,160), x+a)
                colour = rng.choice(["#b2926f","#ae8967","#a88760","#bf966a","#b89264"])
                draw.rectangle((left+1,j+1,right,min(j+15,y+b)), colour)
                for _ in range(5):
                    px = rng.randint(left,right)
                    py = j+rng.randrange(3,14)
                    draw.line((px,py,min(right,px+rng.randint(4,60)),py),"#9e7b59")
                left = right
    for obj in sorted(scene["objects"], key=lambda o: o["kind"]!="rug"):
        k = obj["kind"]
        if k=="rectangle":
            continue
        x,y = point(obj["x"], obj["y"])
        r = round(obj["size"]*scale/2)
        if k=="path":
            pts = [(x+a*r,y+b*r) for a,b in obj["points"]]
            for lw,ink in [(22,"#201815"),(13,"#685646"),(6,"#3f332b")]:
                draw.line(pts, ink, lw)
            continue
        a,b = r,r
        if k in ("table_long","door","fireplace"):
            b = round(r*.36)
        if k=="bed":
            a = int(r*.64)
        if obj.get("angle",0)%180:
            a,b = b,a
        if k in ("table_round","stool","barrel"):
            draw.ellipse(box(x+3,y+5,r,r), "#493428")
            draw.ellipse(box(x,y,r,r), obj["fill"], "#35291e", 3)
            draw.ellipse(box(x,y,r-5,r-5), outline="#c09057", width=2)
            if k=="table_round":
                for ox,oy in [(12,4),(-15,-8)]:
                    draw.ellipse(box(x+ox,y+oy,8,8),"#e1c795","#674422",2)
            continue
        draw.rectangle(box(x+4,y+5,a,b), "#452e1b")
        draw.rectangle(box(x,y,a,b), obj["fill"], "#301f13", 3)
        draw.rectangle(box(x,y,a-5,b-5), outline="#e0b678", width=2)
        if k=="rug":
            for n in range(4):
                t = r - n*8 - 10
                draw.polygon([(x-t,y),(x,y-t),(x+t,y),(x,y+t)],outline="#d79c51",width=2)
        if k in ("table_long","trapdoor","stairs","crate","door"):
            for dy in range(10,2*b-5,12):
                draw.line((x-a+5,y-b+dy,x+a-5,y-b+dy),"#493223",2)
        if k=="fireplace":
            draw.rectangle(box(x,y,a-8,b-8),"#361d14")
    yy,xx = np.indices((H,W),dtype="f")
    rgb = np.asarray(board, "f") + np.random.default_rng(34).standard_normal((H,W,1), dtype="f")*6
    rgb *= np.array([.83,.84,.98])
    for light in scene["lighting"]["lights"]:
        x,y = point(light["x"],light["y"])
        dist = np.hypot(xx-x,yy-y)
        strength = .8*np.exp(-dist**2/(light["radius"]*scale)**2) + 3*np.exp(-dist/32)
        rgb += strength[...,None] * [112,65,14]
    save("inn",rgb,85)


if __name__ == "__main__":
    with np.load(WORLD / "world_data.npz") as fields:
        grids(fields)
        city(fields)
    atlas()
    tabletop()
