"""Export three local Cataclysm Lab scenarios for the Orelan homepage map.

python3 -B tools/build-cataclysms.py <app>/worlds/world_90ae45f361f3
"""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

world = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(world.parents[1]))
from world import cataclysm

out = Path(__file__).resolve().parents[1] / "img"
model = cataclysm.world_for(str(world))
assert model.full_shape == (720, 1440)
crop = np.s_[240:640, 90:690]  # Orelan, in the map's 600 x 400 coordinate system
port = (240 + 226, 90 + 407)
cell = tuple(n // 3 for n in port)


def simulate(kind, x, y, **options):
    return cataclysm.simulate(str(world), dict(kind=kind, lat=90-(240+y+.5)/4,
                                               lon=(90+x+.5)/4-180, **options))


def channel(values, end):
    # Zero is a cell never reached during this replay.
    return np.where(values <= end, 1 + np.rint(np.minimum(values, end) / end * 254), 0).astype(np.uint8)


def interpolate(values):
    # Smooth only the displayed front between neighbouring solve cells.
    # Exclude unreachable cells and keep the port readings on the native grid.
    cells = model.to_full(values)[crop]
    valid = np.isfinite(cells)
    def smooth(a):
        for axis in (0, 1):
            a = (a + np.roll(a, 1, axis) + np.roll(a, -1, axis)) / 3
        return a
    weights = smooth(valid.astype(float))
    return np.where(valid, smooth(np.where(valid, cells, 0)) / np.maximum(weights, .001), np.inf)


impact = simulate("impact", 360, 173, diameter_m=18000)
assert impact["unit"] == "minutes"
flight = np.sqrt(2 * impact["distance_km"] * 1000 / model.gravity)
end_s = round(impact["end"] * 60)
debris = channel(interpolate(np.where(impact["ejecta_m"] >= .001, flight, np.inf)), end_s)

quake = simulate("megathrust", 438, 242, magnitude=9.5)
wave = quake["wave"]
# Show the first six hours around the gulf, not a whole planet crossing.
end_min = 360
arrivals = np.where(wave["runup_m"] > .1, wave["coast_arrival_h"], wave["arrival_h"])
times = interpolate(arrivals)
waves = channel(times * 60, end_min)

flood = cataclysm.simulate(str(world), dict(kind="flood", rise_m=300))
threshold = flood["drowns"][crop]
levels = channel(np.maximum(0, threshold), flood["end"])
area = model.full_area_km2[crop]
lost = [round(100 * area[threshold < rise].sum() / area[model.land_full[crop]].sum(), 1)
        for rise in range(301)]

facts = {
    "impact": {"end": end_s, "arrival": round(float(flight[cell])),
               "depth": round(float(impact["ejecta_m"][cell]) * 100),
               "crater": round(impact["crater_km"])},
    "quake": {"end": end_min, "arrival": round(float(arrivals[cell]) * 60),
              "runup": round(float(wave["runup_m"][cell]), 1),
              "strike": round(quake["facts"]["strike_deg"], 1)},
    "flood": {"end": 300, "arrival": int(flood["drowns"][port]) + 1, "lost": lost}
}
for name, scenario in facts.items():
    assert 0 < scenario["arrival"] < scenario["end"]
    print(name, {k:v for k,v in scenario.items() if k != "lost"})
print("Orelan land submerged at 300 m:", lost[-1], "%")
Image.fromarray(np.stack([debris, waves, levels], axis=-1)).save(
    out / "orelan-events.webp", lossless=True, method=6)
(out / "orelan-events.json").write_text(json.dumps(facts, allow_nan=False) + "\n")
