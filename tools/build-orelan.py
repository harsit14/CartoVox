"""Render the website's Orelan illustration from Ixrixenrond's simulation.
Usage: python3 -B tools/build-orelan.py <app>/worlds/world_90ae45f361f3
Requires NumPy, Pillow and CartoVox's world module. Coordinates in the HTML are relative to this crop.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'img'
SCALE = 3
HEIGHT, WIDTH = 400 * SCALE, 600 * SCALE


def sample(field, x, y):
    """Bilinear interpolation on the simulation grid."""
    i, j = x.astype(np.int32), y.astype(np.int32)
    dx, dy = x - i.astype('f'), y - j.astype('f')
    return ((1 - dy) * ((1 - dx) * field[j, i] + dx * field[j, i+1])
            + dy * ((1 - dx) * field[j+1, i] + dx * field[j+1, i+1]))


def edge(mask):
    border = np.zeros_like(mask, dtype=bool)
    border[1:] = mask[1:] != mask[:-1]
    border[:, 1:] |= mask[:, 1:] != mask[:, :-1]
    return border


def palette(field, stops):
    values, colours = zip(*stops)
    return np.stack([np.interp(field, values, channel).astype('f')
                     for channel in zip(*colours)], axis=-1)


def render(data, temperatures):
    rng = np.random.default_rng(943767500)
    y, x = np.indices((HEIGHT, WIDTH), dtype='f') / SCALE

    def noise(period):
        grid = rng.standard_normal((int(400/period)+2, int(600/period)+2), dtype='f')
        return sample(grid, x/period, y/period)

    def grain():
        return sum(noise(2**i) * 1.48**i for i in range(-2, 3)) * .38

    # A little irregularity to break up the simulation cells at print scale.
    u, v = x + 90 + grain(), y + 240 + grain()
    height = sample(data['elevation'], u, v)
    land = sample(data['land'], u, v) > .5
    texture = grain()
    relief = np.maximum(0, height)
    ridges = 1 - abs(grain() + .5 * noise(7))
    terrain = relief + (ridges + .3 * texture) * (48 + relief**.78)
    dy, dx = np.gradient(terrain)
    shade = (dx + dy) / np.sqrt(dx**2 + dy**2 + 120**2)
    light = (1 + .41 * shade + .08 * texture)[..., None]

    # Teal shelves, depth contours, and a fine brass coastline.
    depth = -height + 95 * texture
    water = palette(depth, [(0, (44, 106, 113)), (500, (29, 80, 92)),
                            (2300, (17, 53, 68)), (5400, (9, 29, 43))])
    water += (texture * 4 + 7 * edge(np.floor(depth/550)))[..., None]
    water[edge(land)] = (252, 218, 142)
    river = sample(data['is_river'], u, v) > .53
    lakes = sample(data['lake'], u, v) > .5
    physical = palette(terrain, [(-200, (44, 93, 75)), (280, (77, 116, 84)),
                                 (750, (160, 152, 93)), (1400, (202, 163, 99)),
                                 (2500, (154, 113, 75)), (3800, (116, 94, 79)),
                                 (5000, (207, 190, 155)), (6800, (255, 247, 219))])
    realms = data['realm'][v.round().astype(int), u.round().astype(int)]
    inks = np.array([(207, 132, 83), (139, 114, 164), (105, 162, 141),
                     (99, 131, 158), (210, 170, 85), (158, 164, 110),
                     (76, 142, 142), (180, 106, 85), (192, 106, 88),
                     (120, 144, 170), (150, 118, 133), (124, 132, 85),
                     (134, 131, 170), (153, 131, 91), (134, 128, 103)], dtype='f')
    political = inks[realms]
    political[edge(realms)] = (252, 223, 159)
    scale = [(-25, (217, 232, 239)), (-5, (117, 153, 194)),
             (5, (87, 167, 161)), (12, (137, 169, 105)),
             (18, (229, 191, 83)), (26, (202, 104, 66)), (34, (144, 59, 56))]
    temperature = palette(sample(data['temp_annual'], u, v), scale)
    paper = rng.standard_normal((HEIGHT, WIDTH, 1), dtype='f') * 5

    def save(name, colour, sea=water, quality=78):
        field = np.where((land & ~edge(land))[..., None], colour * light, sea)
        field[(river | lakes) & land] = (43, 100, 125)
        rgb = np.clip(field + paper, 0, 255).astype('uint8')
        Image.fromarray(rgb).save(OUT / f'orelan-{name}.webp', quality=quality, method=5)

    save('relief', physical)
    save('realms', political)
    save('temperature', temperature)

    # The port and vent lie south of the equator. Use the local season for
    # the filenames, and the northern orbital season for the saved grids.
    for local, orbit in [('winter', 'midsummer'), ('summer', 'midwinter')]:
        temp = sample(temperatures[orbit], u, v)
        save('temperature-' + local, palette(temp, scale), quality=65)

        # Illustrative snow line, cold scrub, grasslands and warm lowlands.
        # Keep the ridges, rivers and coast registered to the original map.
        surface = palette(temp + texture * 1.8, [
            (-10, (235, 248, 255)), (0, (199, 227, 243)), (4, (128, 161, 180)),
            (10, (86, 113, 126)), (16, (99, 134, 117)), (22, (78, 130, 73)),
            (27, (100, 150, 62)), (32, (213, 175, 81))])
        rock = (np.clip((terrain - 400) / 2000, 0, 1) * np.clip(temp / 12, 0, .72))[..., None]
        ground = surface * (1 - rock) + physical * rock
        if local == 'winter':
            ground *= (.81, .99, 1.14)
            sea = water * (.78, 1.06, 1.36)
        else:
            ground *= (1.15, 1.03, .9)
            sea = water * (.79, 1.22, 1.07)
        sea[edge(land)] = (193, 231, 252) if local == 'winter' else (255, 218, 122)
        save('relief-' + local, ground, sea, quality=70)


if __name__ == '__main__':
    path = Path(sys.argv[1]).resolve()
    sys.path.insert(0, str(path.parents[1]))
    from world.seasonal_temperature import season_temperature_grids
    with np.load(path / 'world_data.npz') as world:
        render(world, season_temperature_grids(world, ('midsummer', 'midwinter')))
