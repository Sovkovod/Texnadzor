import sys
import numpy as np
from PIL import Image

path = sys.argv[1]
thr = int(sys.argv[2]) if len(sys.argv) > 2 else 128

im = Image.open(path).convert('RGBA')
W, H = im.size
a = np.asarray(im)[:, :, 3]
op = a > thr

def runs(idx_list):
    out = []
    if not idx_list:
        return out
    start = prev = idx_list[0]
    for i in idx_list[1:]:
        if i == prev + 1:
            prev = i
            continue
        out.append((start, prev))
        start = prev = i
    out.append((start, prev))
    return out

for name, vec in (('LEFT x=0..2', (op[:, :3].any(1))), ('RIGHT x=W-3..W', (op[:, -3:].any(1)))):
    idx = [int(i) for i in np.nonzero(vec)[0]]
    rr = runs(idx)
    print('%s: %d rows, runs=%s' % (name, len(idx), rr[:12]))

for name, vec in (('TOP y=0..2', (op[:3, :].any(0))), ('BOTTOM y=H-3..H', (op[-3:, :].any(0)))):
    idx = [int(i) for i in np.nonzero(vec)[0]]
    rr = runs(idx)
    print('%s: %d cols, runs=%s' % (name, len(idx), rr[:12]))

# how deep does content reach inwards? distance of first opaque column per row (sampled)
print()
print('row : first_opaque_x .. last_opaque_x  (every 25 px)')
for y in range(0, H, 25):
    row = np.nonzero(op[y])[0]
    if len(row) == 0:
        print('%4d : (empty)' % y)
    else:
        print('%4d : %4d .. %4d   gapL=%3d gapR=%3d' % (y, row[0], row[-1], row[0], W - 1 - row[-1]))
