import sys
import numpy as np
from PIL import Image

def probe(path):
    im = Image.open(path).convert('RGBA')
    W, H = im.size
    arr = np.array(im)
    a = arr[:, :, 3]
    solid = a > 200
    ys, xs = np.nonzero(solid)
    print('==', path)
    print('   size %dx%d ratio %.3f  solid_px %.1f%%' % (W, H, W / H, solid.mean() * 100))
    if len(xs) == 0:
        print('   no solid pixels')
        return
    bx = (xs.min(), ys.min(), xs.max(), ys.max())
    print('   solid bbox %s  margins L%d T%d R%d B%d' % (
        bx, bx[0], bx[1], W - 1 - bx[2], H - 1 - bx[3]))
    band = max(1, int(min(W, H) * 0.02))
    print('   solid within 2%% band of edges: L%d T%d R%d B%d (px)' % (
        solid[:, :band].sum(), solid[:band, :].sum(),
        solid[:, W - band:].sum(), solid[H - band:, :].sum()))
    # semi-transparent veil = alpha between 8 and 200 (haze that reads as bitten edge)
    veil = (a > 8) & (a <= 200)
    print('   semi-transparent px %.1f%%' % (veil.mean() * 100))
    # top rows veil profile
    prof = [int((a[y] > 8).sum()) for y in range(0, min(H, 60), 6)]
    print('   rows 0..60 step6 (any-alpha count): %s' % prof)

for p in sys.argv[1:]:
    probe(p)
