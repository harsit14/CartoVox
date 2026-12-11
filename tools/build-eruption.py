"""Bake two Cataclysm Lab runs into a small texture for the web player.

python3 -B tools/build-eruption.py <app>/worlds/world_90ae45f361f3
"""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

world = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(world.parents[1]))
from world import cataclysm
from world.seasonal_temperature import season_temperature_grids

# Same crop as build-orelan.py. The solve grid has one cell per 3 x 3 map units.
# Each row of the texture contains one time step, summer then winter.
out = Path(__file__).resolve().parents[1] / "img"
with np.load(Path(world) / "world_data.npz") as data:
    temperatures = season_temperature_grids(data, ("midsummer", "midwinter"))
frames = []
readings = {}
# Orelan's port is south of the equator. The engine uses northern seasons.
for local, season in (("winter", "midsummer"), ("summer", "midwinter")):
    run = cataclysm.simulate(str(world), {
        "kind": "eruption", "lat": -13.375, "lon": -67.375,  # x=360, y=173
        "season": season, "volume_km3": 4500,
    })
    ash = run["ash"]
    assert ash["deposit"].shape == (24, 240, 480) and run["end"] == 10
    # Store log-scaled density in red (airborne) and green (settled).
    # Keep the exact port measurement separate from visual smoothing.
    layers = [ash[key][:, 80:214, 30:230] for key in ("airborne", "deposit")]
    density = np.log1p(np.stack(layers, axis=-1) * 10000) * 30
    texture = np.zeros((*density.shape[:-1], 3), dtype=np.uint8)
    texture[..., :2] = np.clip(density, 0, 255)
    frames.append(texture.reshape(-1, 200, 3))
    port = ash["deposit"][:, (240 + 226) // 3, (90 + 407) // 3]
    readings[local] = {
        "temperature": round(float(temperatures[season][240 + 226, 90 + 407])),
        "depth": [round(float(m) * 1000, 2) for m in port],
    }
Image.fromarray(np.vstack(frames)).save(out / "orelan-ash.webp", lossless=True, method=6)
(out / "orelan-ash.json").write_text(json.dumps(readings, indent=2) + "\n")
print(readings)
