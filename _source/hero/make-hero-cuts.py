# -*- coding: utf-8 -*-
"""
Картинка дома для первого экрана из файла рендера
(_source/дизайн/polza-1795871337391.png, полный кадр 1376x768).

ЧТО ПИШЕТСЯ В site/src/assets/hero/
-----------------------------------
  house-photo-1x.webp / house-photo-2x.webp
      сам файл целиком: полный кадр, без кропа и без вырезания по контуру,
      688 и 1376 px по ширине. Именно это показывает первый экран —
      «по краям дом не обрезай».

  house-mask-1x.webp
      только альфа-силуэт дома того же кадра (фон-крем в прозрачность).
      Используется исключительно как маска для анимации «сканера осмотра»
      в hero-plate.css, чтобы полоса света шла по дому, а не по полю.

Как отделяется фон для маски: заливка «кремовых» пикселей от границы кадра
(поэтому светлые участки внутри фасада не выбиваются в дырки) + мягкая кромка
1 px. Дом при этом не трогается: ни одна строка/столбец для фото не режется.

Запуск:  python _source/hero/make-hero-cuts.py
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RENDER = os.path.join(ROOT, "_source", "дизайн", "polza-1795871337391.png")
RENDER_ALT = os.path.join(ROOT, "polza-1795871337391.png")
MASTER_OLD = os.path.join(HERE, "house-master.png")          # прежняя альфа: согласование кромки
OUT = os.path.join(ROOT, "site", "src", "assets", "hero")

PHOTO = [(688, "house-photo-1x.webp"), (1376, "house-photo-2x.webp")]
MASK = (688, "house-mask-1x.webp")

BG_TOL = 60       # для заливки от края: мягкая виньетка вокруг дома — тоже фон


def cream_reference(rgb):
    """Цвет кремового фона — медиана четырёх угловых площадок."""
    h, w, _ = rgb.shape
    k = 24
    corners = np.concatenate([
        rgb[:k, :k].reshape(-1, 3), rgb[:k, -k:].reshape(-1, 3),
        rgb[-k:, :k].reshape(-1, 3), rgb[-k:, -k:].reshape(-1, 3),
    ])
    return np.median(corners, axis=0)


def background_mask(rgb, cream, tol=BG_TOL, iters=1200):
    """Фон = кремовые пиксели, связанные с краем кадра (заливка от границы)."""
    near = (np.abs(rgb - cream).max(axis=2) <= tol)
    seed = np.zeros_like(near)
    seed[0, :] = seed[-1, :] = True
    seed[:, 0] = seed[:, -1] = True
    bg = near & seed
    for _ in range(iters):
        grow = bg.copy()
        grow[1:, :] |= bg[:-1, :]
        grow[:-1, :] |= bg[1:, :]
        grow[:, 1:] |= bg[:, :-1]
        grow[:, :-1] |= bg[:, 1:]
        new = near & grow
        if new.sum() == bg.sum():
            break
        bg = new
    return bg


def soften(alpha, blur=0.9, lo=0.35, hi=0.65):
    """Мягкая кромка 1 px: сгладить и переназначить переход вокруг 0.5."""
    img = Image.fromarray((alpha * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(blur))
    a = np.array(img, dtype=np.float32) / 255.0
    a = np.clip((a - lo) / (hi - lo), 0.0, 1.0)
    a[a < 0.04] = 0.0
    a[a > 0.96] = 1.0
    return a


def paste_old_alpha(alpha, old, offset):
    """Подставить вычищенную альфу прежнего мастера в его прямоугольник."""
    x0, y0 = offset
    a_old = np.array(old.split()[-1].convert("L"), dtype=np.float32) / 255.0
    h, w = a_old.shape
    hh, ww = alpha.shape
    if y0 + h > hh or x0 + w > ww:
        print("[hero] ВНИМАНИЕ: старый мастер выходит за кадр, пропускаю согласование")
        return alpha
    region = alpha[y0:y0 + h, x0:x0 + w]
    alpha[y0:y0 + h, x0:x0 + w] = np.maximum(region, a_old)
    return alpha


def resize_photo(rgb, width):
    """Ресайз фото: обычный LANCZOS по RGB, без работы с альфой."""
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
    h = int(round(img.height * width / img.width))
    return img.resize((width, h), Image.LANCZOS)


def resize_mask(alpha, width):
    """Ресайз маски: альфа LANCZOS, RGB не нужен (маска читает только альфу)."""
    h = int(round(alpha.shape[0] * width / alpha.shape[1]))
    al = Image.fromarray(np.clip(alpha * 255, 0, 255).astype(np.uint8), "L")
    al = al.resize((width, h), Image.LANCZOS)
    out = np.zeros((h, width, 4), dtype=np.uint8)
    out[:, :, :3] = 255
    out[:, :, 3] = np.array(al)
    out[:, :, 3][out[:, :, 3] < 2] = 0
    return Image.fromarray(out, "RGBA")


def main():
    src = RENDER if os.path.exists(RENDER) else RENDER_ALT
    if not os.path.exists(src):
        sys.exit("нет рендера: " + RENDER)
    print("[hero] исходник:", os.path.relpath(src, ROOT))

    render = Image.open(src).convert("RGB")
    rgb = np.array(render, dtype=np.float32)
    cream = cream_reference(rgb)
    print("[hero] кадр %dx%d, крем фона %s" % (render.width, render.height, cream.round().astype(int).tolist()))

    # 1. фото как есть — полный кадр
    for width, name in PHOTO:
        img = resize_photo(rgb, width)
        path = os.path.join(OUT, name)
        img.save(path, "WEBP", quality=90, method=6)
        print("[hero] %s: %dx%d  %5.1f KB" % (name, img.width, img.height, os.path.getsize(path) / 1024))

    # 2. альфа-силуэт того же кадра — только маска для сканера
    bg = background_mask(rgb, cream)
    alpha = (~bg).astype(np.float32)
    if os.path.exists(MASTER_OLD):
        old = Image.open(MASTER_OLD).convert("RGBA")
        # прежний мастер — кроп рендера, смещение проверено по альфе (IoU 0.97)
        alpha = paste_old_alpha(alpha, old, (100, 112))
    alpha = soften(alpha)

    width, name = MASK
    img = resize_mask(alpha, width)
    path = os.path.join(OUT, name)
    img.save(path, "WEBP", quality=88, method=6)
    print("[hero] %s: %dx%d  %5.1f KB (маска сканера)" % (name, img.width, img.height, os.path.getsize(path) / 1024))


if __name__ == "__main__":
    main()
