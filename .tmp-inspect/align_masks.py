import sys
import numpy as np
from PIL import Image
from itertools import product

master_path = sys.argv[1]
mock_mask_path = sys.argv[2]
mx0, my0, mx1, my1 = [int(v) for v in sys.argv[3:7]]

master = Image.open(master_path).convert('RGBA')
ma = np.asarray(master)[:, :, 3] > 128
MH, MW = ma.shape

mock = np.asarray(Image.open(mock_mask_path).convert('RGBA'))[:, :, 3] > 128
region = mock[my0:my1 + 1, mx0:mx1 + 1]
RH, RW = region.shape
print('master mask %dx%d solid %d' % (MW, MH, ma.sum()))
print('mock region %dx%d solid %d' % (RW, RH, region.sum()))

def iou(a, b):
    inter = (a & b).sum()
    uni = (a | b).sum()
    return inter / uni if uni else 0.0

best = None
# try scaling master to region height, then sliding horizontally
scaled = None
for scale in (RH / MH,):
    w = int(round(MW * scale))
    im = Image.fromarray((ma * 255).astype(np.uint8), 'L').resize((w, RH), Image.LANCZOS)
    scaled = np.asarray(im) > 128
    print('master scaled to %dx%d' % (w, RH))

w = scaled.shape[1]
for dx in range(-80, 81, 4):
    canvas = np.zeros((RH, RW), bool)
    x0 = dx
    x1 = min(RW, x0 + w)
    if x1 <= 0 or x0 >= RW:
        continue
    src0 = max(0, -x0)
    canvas[:, max(0, x0):x1] = scaled[:, src0:src0 + (x1 - max(0, x0))]
    v = iou(canvas, region)
    if best is None or v > best[0]:
        best = (v, dx)
print('coarse best dx=%d IoU=%.3f' % (best[1], best[0]))

v0, dx0 = best
for dx in range(dx0 - 6, dx0 + 7):
    canvas = np.zeros((RH, RW), bool)
    x0, x1 = dx, min(RW, dx + w)
    if x1 <= 0 or x0 >= RW:
        continue
    src0 = max(0, -x0)
    canvas[:, max(0, x0):x1] = scaled[:, src0:src0 + (x1 - max(0, x0))]
    v = iou(canvas, region)
    if v > best[0]:
        best = (v, dx)
print('refined best dx=%d IoU=%.3f' % (best[1], best[0]))
