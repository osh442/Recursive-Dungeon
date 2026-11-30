"""Нарязва генерираните sprite sheet-ове от assets/source на отделни PNG файлове.

Изпълнение:  python tools/slice_assets.py   (нужни: Pillow, NumPy, SciPy)

- tiles.png: фонът е полупрозрачна бяла мъгла, а не истинска прозрачност ->
  махаме го с "наводняване" от краищата през светли сиви пиксели.
- Листът не е на чиста решетка (подовете прелизат в долния ред) ->
  режем по свързани компоненти и ги разпределяме по клетки според центъра им.
- Записва assets/sprites/<име>.png (изрязани плътно) и assets/sprites/sprites.json
  с размерите на всеки спрайт.
- Изрязва всички позиции от листовете, включително неизползваните wall, pruned
  и cache. Тези три PNG файла са изключени от Git чрез .gitignore.
"""
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "source"

TILE_NAMES = [
    "floor1", "floor2", "floor3", "wall", "mud", "trap_off",
    "trap_on", "start", "exit", "key_K", "key_r", "key_g",
    "door_D", "door_R", "door_G", "gate_open", "gate_closed", "portal1",
    "portal2", "portal3", "hero_ne", "hero_nw", "hero_se", "hero_sw",
]
ICON_NAMES = [
    "energy", "key", "door", "trap",
    "calls", "positions", "routes", "time",
    "optimal", "pruned", "cache",
]


def flood_background(rgba):
    """Маска на фона: светли сиви пиксели, свързани с ръба на картинката."""
    r, g, b = (rgba[..., i].astype(int) for i in range(3))
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    light = (mn > 185) & ((mx - mn) < 35)
    h, w = light.shape
    seen = np.zeros_like(light)
    q = deque()
    for y in range(h):
        for x in (0, w - 1):
            if light[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for x in range(w):
        for y in (0, h - 1):
            if light[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and light[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    # Генераторът е сложил полупрозрачен слой върху целия лист: обектите са с алфа ~240+,
    # мъглата и ръбовете ѝ – под това. Ниска алфа = фон.
    faint = rgba[..., 3] < 215
    bg = seen | faint
    # ореол: светли сивкави пиксели до фона също махаме (камъкът е много по-тъмен)
    near = ndimage.binary_dilation(bg, iterations=3)
    halo = near & (mn > 125) & ((mx - mn) < 50)
    return bg | halo


def components_by_cell(opaque, cols, rows, min_size):
    """Свързани компоненти -> групирани по клетка от решетката (по центъра им)."""
    h, w = opaque.shape
    # съседни плочки се допират по ъглите си -> разделяме по границите на колоните
    cut = opaque.copy()
    for c in range(1, cols):
        x = round(c * w / cols)
        cut[:, x - 1:x + 1] = False
    labels, count = ndimage.label(cut)
    groups = {}
    for idx, sl in enumerate(ndimage.find_objects(labels), start=1):
        mask = labels[sl] == idx
        if mask.sum() < min_size:
            continue
        cy, cx = ndimage.center_of_mass(mask)
        cy += sl[0].start
        cx += sl[1].start
        cell = int(cy // (h / rows)) * cols + int(cx // (w / cols))
        groups.setdefault(cell, []).append(idx)
    return labels, groups


def export(rgba, keep, out_dir, names, labels, groups, meta):
    out_dir.mkdir(parents=True, exist_ok=True)
    for cell, name in enumerate(names):
        if cell not in groups:
            print("ЛИПСВА:", name)
            continue
        mask = ndimage.binary_dilation(np.isin(labels, groups[cell]), iterations=1) & keep
        ys, xs = np.where(mask)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        crop = rgba[y0:y1, x0:x1].copy()
        crop[..., 3] = np.where(mask[y0:y1, x0:x1], crop[..., 3], 0)
        Image.fromarray(crop).save(out_dir / f"{name}.png")
        meta[name] = {"w": int(x1 - x0), "h": int(y1 - y0)}
        print(f"{name:12s} {x1 - x0}x{y1 - y0}")


def main():
    tiles = np.array(Image.open(SRC / "tiles.png").convert("RGBA"))
    bg = flood_background(tiles)
    tiles[..., 3] = np.where(bg, 0, 255).astype(np.uint8)
    labels, groups = components_by_cell(~bg, 6, 4, min_size=400)
    meta = {}
    export(tiles, ~bg, ROOT / "assets" / "sprites", TILE_NAMES, labels, groups, meta)
    (ROOT / "assets" / "sprites" / "sprites.json").write_text(json.dumps(meta, indent=2))

    icons = np.array(Image.open(SRC / "icons.png").convert("RGBA"))
    opaque = icons[..., 3] > 0
    labels, groups = components_by_cell(ndimage.binary_dilation(opaque, iterations=2), 4, 3, min_size=2000)
    export(icons, opaque, ROOT / "assets" / "icons", ICON_NAMES, labels, groups, {})


if __name__ == "__main__":
    main()
