# -*- coding: utf-8 -*-
"""
Пересборка картинки дома для первого экрана (house-cut-1x/2x/3x.webp).

ЧТО ИЗМЕНИЛОСЬ
--------------
Раньше мастер (_source/hero/house-master.png) был обрезан «в размер дома»:
рамка шла ровно по краю силуэта, поэтому на экране дом стоял вплотную к краям
картинки и читался как обрезанный по бокам и сверху.

Теперь мастер собирается из исходного рендера (_source/дизайн/polza-1795871337391.png,
полный кадр 1376x768) и НЕ режет дом:
  * фон-крем отделяется от дома заливкой от границы кадра (cream-key), поэтому
    светлые участки внутри фасада не выбиваются в дырки;
  * там, где раньше лежал старый мастер, его альфа (уже вычищенная) сохраняется —
    кромка остаётся такой, какой её утвердили;
  * кадр обрезается по содержимому с полями PAD по бокам и сверху, а снизу — ровно
    по цоколю, чтобы дом по-прежнему стоял на линии уровня (hero-plate.css).
    То есть дом не обрезается: с боков и сверху остаются прозрачные поля,
    а низ совпадает с базой дома.

Затем, как и раньше:
  * RGB «доращивается» под прозрачные пиксели цветом ближайшего объекта
    (edge extend) — это убирает коричневый/кремовый ореол;
  * уменьшение делается в премультиплай-альфе, потом обратно в прямой alpha;
  * пишутся три ширины: 660 / 1320 / 1980.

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
MASTER_OLD = os.path.join(HERE, "house-master.png")          # прежняя альфа, только для согласования кромки
MASTER_OUT = os.path.join(HERE, "house-master-full.png")     # новый мастер: полный кадр с полями
OUT = os.path.join(ROOT, "site", "src", "assets", "hero")

WIDTHS = [(660, "house-cut-1x.webp"), (1320, "house-cut-2x.webp"), (1980, "house-cut-3x.webp")]

PAD = 54          # поля вокруг дома по бокам и сверху, px (на ширине 1376 это ~4%)
CREAM_TOL = 16    # допуск «это ещё крем-фон»


def cream_reference(rgb):
    """Цвет кремового фона — медиана четырёх угловых площадок."""
    h, w, _ = rgb.shape
    k = 24
    corners = np.concatenate([
        rgb[:k, :k].reshape(-1, 3), rgb[:k, -k:].reshape(-1, 3),
        rgb[-k:, :k].reshape(-1, 3), rgb[-k:, -k:].reshape(-1, 3),
    ])
    return np.median(corners, axis=0)


def background_mask(rgb, cream, tol=CREAM_TOL, iters=1200):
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
        print("[cut] ВНИМАНИЕ: старый мастер выходит за кадр, пропускаю согласование")
        return alpha
    region = alpha[y0:y0 + h, x0:x0 + w]
    alpha[y0:y0 + h, x0:x0 + w] = np.maximum(region, a_old)
    return alpha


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
    src = RENDER if os.path.exists(RENDER) else RENDER_ALT
    if not os.path.exists(src):
        sys.exit("нет рендера: " + RENDER)
    print("[cut] исходник:", os.path.relpath(src, ROOT))

    render = Image.open(src).convert("RGB")
    rgb = np.array(render, dtype=np.float32)
    cream = cream_reference(rgb)
    print("[cut] крем фона:", cream.round().astype(int).tolist())

    bg = background_mask(rgb, cream)
    alpha = soften((~bg).astype(np.float32))

    if os.path.exists(MASTER_OLD):
        old = Image.open(MASTER_OLD).convert("RGBA")
        # прежний мастер — кроп рендера, смещение проверено по альфе (IoU 0.97)
        alpha = paste_old_alpha(alpha, old, (100, 112))
        print("[cut] кромка согласована со старым мастером, смещение (100,112)")

    solid = alpha > 0.5
    # рамку кадра считаем по «явному» содержимому: край кадра иногда ловит
    # одиночные почти-кремовые пылинки и мягкую виньетку, из-за которых дом
    # выглядел прижатым к краю. Явное содержимое — непрозрачное и заметно
    # отличное от кремового фона.
    strong = solid & (np.abs(rgb - cream).max(axis=2) > 40)
    col_need = max(2, int(0.002 * strong.shape[0]))
    row_need = max(2, int(0.002 * strong.shape[1]))
    cols = np.where(strong.sum(axis=0) >= col_need)[0]
    rows = np.where(strong.sum(axis=1) >= row_need)[0]
    x_min, x_max = int(cols.min()), int(cols.max())
    y_min, y_max = int(rows.min()), int(rows.max())
    print("[cut] силуэт в рендере: x %d..%d, y %d..%d" % (x_min, x_max, y_min, y_max))

    # поля по бокам и сверху; снизу — ровно по цоколю (дом стоит на линии уровня)
    x0 = max(0, x_min - PAD)
    x1 = min(rgb.shape[1], x_max + 1 + PAD)
    y0 = max(0, y_min - PAD)
    y1 = y_max + 1
    print("[cut] кадр: x %d..%d, y %d..%d  (%dx%d)" % (x0, x1, y0, y1, x1 - x0, y1 - y0))

    alpha_c = alpha[y0:y1, x0:x1]
    rgb_c = rgb[y0:y1, x0:x1]
    rgb_ext = edge_extend(rgb_c, alpha_c >= 1.0)

    master = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    master[:, :, :3] = np.clip(rgb_ext, 0, 255).astype(np.uint8)
    master[:, :, 3] = np.clip(alpha_c * 255, 0, 255).astype(np.uint8)
    Image.fromarray(master, "RGBA").save(MASTER_OUT, "PNG", optimize=True)
    print("[cut] мастер: %s" % os.path.relpath(MASTER_OUT, ROOT))

    w0, h0 = x1 - x0, y1 - y0
    for width, name in WIDTHS:
        height = int(round(h0 * width / w0))
        img = resize_premultiplied(rgb_ext, alpha_c, (width, height))
        path = os.path.join(OUT, name)
        img.save(path, "WEBP", quality=92, method=6)

        a = np.array(img)[:, :, 3]
        solid = a > 40
        ys, xs = np.where(solid)
        left, right = int(xs.min()), width - 1 - int(xs.max())
        top, bottom = int(ys.min()), height - 1 - int(ys.max())
        print("[cut] %s: %dx%d  %5.1f KB  поля L/R/T/B = %d/%d/%d/%d px"
              % (name, width, height, os.path.getsize(path) / 1024, left, right, top, bottom))
        if min(left, right, top) < 8:
            print("[cut] ВНИМАНИЕ: дом прижат к краю — поля меньше 8 px")


if __name__ == "__main__":
    main()
