# -*- coding: utf-8 -*-
"""
Пересборка выреза дома для первого экрана (house-cut-1x/2x/3x.webp).

Зачем: исходный мастер (_source/hero/house-master.png) нормальный, но из него
раньше нарезали размеры «в лоб» — ресайз RGBA без премультиплая. Из-за этого:
  * цвет дома «размазывался» в прозрачную зону, и вся кромка шла мутно-коричневой
    каймой шириной 3–6 px (на кремовом фоне читается как обгрызенный край);
  * полупрозрачная бахрома после ресайза становилась рваной.

Здесь:
  1) альфа-канал чистится: бинаризация -> медиана 3x3 (убирает пыль и дырки
     в 1 px) -> мягкая кромка 1 px;
  2) RGB «доращивается» под прозрачные пиксели цветом ближайшего объекта
     (edge extend) — именно это убирает коричневый ореол;
  3) уменьшение делается в премультиплай-альфе, потом обратно в прямой alpha;
  4) пишутся те же три ширины: 660 / 1320 / 2160.

Запуск:  python _source/hero/make-hero-cuts.py
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(HERE, "house-master.png")
OUT = os.path.join(ROOT, "site", "src", "assets", "hero")

WIDTHS = [(660, "house-cut-1x.webp"), (1320, "house-cut-2x.webp"), (2160, "house-cut-3x.webp")]


def edge_extend(rgb, valid, steps=40):
    """Залить прозрачные пиксели цветом ближайшей непрозрачной области."""
    rgb = rgb.astype(np.float32).copy()
    valid = valid.copy()
    for _ in range(steps):
        todo = ~valid
        if not todo.any():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(valid.shape, dtype=np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0:
                    continue
                v = np.roll(np.roll(valid, dy, 0), dx, 1)
                c = np.roll(np.roll(rgb, dy, 0), dx, 1)
                acc += c * v[:, :, None]
                cnt += v
        fill = todo & (cnt > 0)
        if not fill.any():
            break
        rgb[fill] = acc[fill] / cnt[fill][:, None]
        valid |= fill
    return rgb


def clean_alpha(alpha, sharpness=0.40):
    """Сузить мягкую кромку исходника до ~1 px, сохранив положение контура.

    В мастере альфа-переход шириной ~4 px: контур один, но «юбка» тянется
    далеко в обе стороны, поэтому край выглядит рыхлым и обсосанным.
    Пересчитываем контраст вокруг середины перехода (0.5), не сдвигая контур.
    """
    a = alpha / 255.0
    a[a < 0.12] = 0.0
    a[a > 0.88] = 1.0
    lo, hi = 0.5 - sharpness / 2, 0.5 + sharpness / 2
    a = np.clip((a - lo) / (hi - lo), 0.0, 1.0)
    img = Image.fromarray((a * 255).astype(np.uint8), "L").filter(ImageFilter.MedianFilter(5))
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    a = np.array(img, dtype=np.float32) / 255.0
    a[a < 0.04] = 0.0
    a[a > 0.96] = 1.0
    return a


def resize_premultiplied(rgb_ext, alpha, size):
    h, w = size[1], size[0]
    prem = rgb_ext * alpha[:, :, None]
    prem_img = Image.fromarray(np.clip(prem, 0, 255).astype(np.uint8), "RGB")
    al_img = Image.fromarray(np.clip(alpha * 255, 0, 255).astype(np.uint8), "L")
    prem_s = np.array(prem_img.resize(size, Image.LANCZOS), dtype=np.float32)
    al_s = np.array(al_img.resize(size, Image.LANCZOS), dtype=np.float32) / 255.0
    out = np.zeros((h, w, 4), dtype=np.float32)
    safe = al_s > 0.0
    out[:, :, :3][safe] = prem_s[safe] / al_s[safe][:, None]
    out[:, :, :3][~safe] = rgb_ext.reshape(-1, 3)[0]
    out[:, :, 3] = al_s * 255.0
    out[:, :, :3] = np.clip(out[:, :, :3], 0, 255)
    out[:, :, 3][out[:, :, 3] < 2] = 0
    return Image.fromarray(out.round().astype(np.uint8), "RGBA")


def main():
    if not os.path.exists(SRC):
        sys.exit("нет файла: " + SRC)
    master = Image.open(SRC).convert("RGBA")
    arr = np.array(master, dtype=np.float32)
    rgb, alpha = arr[:, :, :3], arr[:, :, 3]

    a = clean_alpha(alpha)
    valid = a >= 1.0
    rgb_ext = edge_extend(rgb, valid)

    w0, h0 = master.size
    for width, name in WIDTHS:
        height = int(round(h0 * width / w0))
        img = resize_premultiplied(rgb_ext, a, (width, height))
        path = os.path.join(OUT, name)
        img.save(path, "WEBP", quality=92, method=6)
        print(f"[cut] {name}: {width}x{height}  {os.path.getsize(path)/1024:.1f} KB")


if __name__ == "__main__":
    main()
