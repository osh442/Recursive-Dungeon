"""Нарязва assets/source/ui-sheet.webp (UI елементи на зелен фон) на отделни PNG.

Изпълнение:  python tools/slice_ui.py   (нужни: Pillow, NumPy)

- Зеленият фон (#00FF00) се маха с хромакей: колкото по-зелен е пикселът, толкова
  по-прозрачен става. Така отпада и зеленото в средата на рамката, до което
  наводняване от краищата не стига.
- Зеленият оттенък по ръбовете се изчиства (despill), за да няма зелен ореол.
- Резултат: assets/ui/<име>.png (изрязани плътно) и assets/ui/ui.json с размерите.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "source" / "ui-sheet.webp"
OUT = ROOT / "assets" / "ui"

# име: (x0, y0, x1, y1) върху листа 1448x1086
BOXES = {
    "board_frame": (42, 9, 684, 360),
    "panel": (741, 55, 1399, 360),
    "btn_green": (41, 403, 323, 483),
    "btn_purple": (347, 403, 631, 483),
    "btn_ochre": (656, 403, 939, 483),
    "card": (43, 517, 474, 646),
    "card_selected": (510, 517, 939, 646),
    "bar_frame": (41, 685, 478, 742),
    "bar_fill": (506, 697, 796, 728),
    "slot": (834, 669, 922, 756),
    "slider_track": (44, 783, 663, 818),
    "slider_knob": (700, 770, 758, 828),
    "play_btn": (785, 764, 857, 835),
    "icon_calls": (1011, 403, 1131, 495),
    "icon_positions": (1178, 398, 1246, 496),
    "icon_routes": (1294, 403, 1393, 496),
    "icon_time": (1026, 516, 1115, 636),
    "icon_energy": (1177, 529, 1244, 635),
    "icon_key_gold": (1296, 524, 1388, 628),
    "icon_key_red": (1018, 667, 1110, 773),
    "icon_door": (1151, 656, 1265, 783),
    "icon_crown": (1298, 672, 1403, 762),
    "deco_statue": (44, 828, 179, 1063),
    "deco_crystals": (228, 885, 408, 1056),
    "deco_books": (447, 904, 652, 1055),
    "deco_chest": (696, 906, 889, 1052),
    "deco_torch": (942, 850, 1010, 1053),
    "bg_wall": (1076, 843, 1415, 1064),
}


def key_green(rgb):
    """RGB -> RGBA: прозрачност според „зеленото“ и изчистване на зеления оттенък."""
    f = rgb.astype(float)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    greenness = g - np.maximum(r, b)  # чист фон ~ 255, обекти ~ <= 40
    alpha = np.clip(1 - (greenness - 40) / 90, 0, 1)
    # despill: зеленият канал не може да е над червения/синия в полупрозрачните ръбове
    g = np.minimum(g, np.maximum(r, b) + 12 * (1 - alpha))
    out = np.dstack([r, g, b, alpha * 255]).round().astype(np.uint8)
    return out


def without_tab(panel, top=70):
    """Панелът без табелката горе вляво: горните `top` пиксела на лявата половина
    се заменят с огледалния образ на дясната (за разтягане с border-image)."""
    w = panel.width
    half = w // 2
    strip = panel.crop((w - half, 0, w, top)).transpose(Image.FLIP_LEFT_RIGHT)
    plain = panel.copy()
    plain.paste(strip, (0, 0))
    return plain


def without_compass(card, edge=22):
    """Пергаментната карта без розата на ветровете (иначе се разтяга при широка карта):
    чист участък от хартията отдясно се копира върху лявата половина, без рамката."""
    w, h = card.size
    patch_w = int(w * 0.30)
    patch = card.crop((int(w * 0.50), edge, int(w * 0.50) + patch_w, h - edge))
    plain = card.copy()
    plain.paste(patch, (edge, edge))
    return plain


def compass_overlay(card, x1=150, edge=20):
    """Розата на ветровете като отделна прозрачна картинка: тъмните линии върху
    пергамента стават непрозрачни, самата хартия – прозрачна."""
    from scipy import ndimage

    w, h = card.size
    region = np.asarray(card.convert("RGB").crop((edge, edge, x1, h - edge))).astype(float)
    lum = region.mean(axis=2)
    paper = ndimage.median_filter(lum, size=31)  # цвят на хартията наоколо
    alpha = np.clip((paper - lum - 6) / 34, 0, 1)
    ink = np.dstack([np.full(lum.shape, 96.0), np.full(lum.shape, 66.0), np.full(lum.shape, 34.0), alpha * 255])
    img = Image.fromarray(ink.round().astype(np.uint8), "RGBA")
    bbox = img.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
    return img.crop(bbox) if bbox else img


def main():
    sheet = np.asarray(Image.open(SRC).convert("RGB"))
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {}
    for name, (x0, y0, x1, y1) in BOXES.items():
        pad = 3  # малко място, за да не се отрязват ръбовете
        crop = sheet[max(0, y0 - pad):y1 + pad, max(0, x0 - pad):x1 + pad]
        rgba = key_green(crop)
        if name == "bg_wall":  # плочката е плътна, без хромакей
            rgba = np.dstack([sheet[y0:y1, x0:x1], np.full((y1 - y0, x1 - x0), 255, np.uint8)])
        img = Image.fromarray(rgba, "RGBA")
        bbox = img.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
        if bbox:
            img = img.crop(bbox)
        img.save(OUT / f"{name}.png", optimize=True)
        meta[name] = {"w": img.width, "h": img.height}
        if name in ("card", "card_selected"):
            plain = without_compass(img)
            plain.save(OUT / f"{name}_plain.png", optimize=True)
            meta[f"{name}_plain"] = {"w": plain.width, "h": plain.height}
            if name == "card":
                rose = compass_overlay(img)
                rose.save(OUT / "compass_rose.png", optimize=True)
                meta["compass_rose"] = {"w": rose.width, "h": rose.height}
        if name == "panel":
            plain = without_tab(img)
            plain.save(OUT / "panel_plain.png", optimize=True)
            meta["panel_plain"] = {"w": plain.width, "h": plain.height}
    (OUT / "ui.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"{len(meta)} файла -> {OUT}")


if __name__ == "__main__":
    main()
