import sys
import numpy as np
from PIL import Image
from collections import deque

path = sys.argv[1]
bg_hex = sys.argv[2] if len(sys.argv) > 2 else 'EFEBE4'
tol = int(sys.argv[3]) if len(sys.argv) > 3 else 26

im = Image.open(path).convert('RGB')
W, H = im.size
arr = np.asarray(im, np.float32)
bg = np.array([int(bg_hex[i:i + 2], 16) for i in (0, 2, 4)], np.float32)

dist = np.sqrt(((arr - bg) ** 2).sum(2))
is_bg_color = dist <= tol

# flood fill from border over background-coloured pixels (4-connected)
seen = np.zeros((H, W), bool)
q = deque()
for x in range(W):
    for y in (0, H - 1):
        if is_bg_color[y, x] and not seen[y, x]:
            seen[y, x] = True
            q.append((y, x))
for y in range(H):
    for x in (0, W - 1):
        if is_bg_color[y, x] and not seen[y, x]:
            seen[y, x] = True
            q.append((y, x))

while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and not seen[ny, nx] and is_bg_color[ny, nx]:
            seen[ny, nx] = True
            q.append((ny, nx))

mask = ~seen
ys, xs = np.nonzero(mask)
print('FILE %s %dx%d  tol=%d' % (path, W, H, tol))
print('mask covers %.1f%%' % (mask.mean() * 100))
print('mask bbox %s  margins L%d T%d R%d B%d' % ((int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())),
      xs.min(), ys.min(), W - 1 - xs.max(), H - 1 - ys.max()))
print('mask on border: T%d B%d L%d R%d' % (mask[0].sum(), mask[-1].sum(), mask[:, 0].sum(), mask[:, -1].sum()))
print('mask bbox size %dx%d ratio %.4f' % (xs.max() - xs.min() + 1, ys.max() - ys.min() + 1,
      (xs.max() - xs.min() + 1) / (ys.max() - ys.min() + 1)))

out = sys.argv[4] if len(sys.argv) > 4 else None
if out:
    rgba = np.dstack([arr.astype(np.uint8), (mask * 255).astype(np.uint8)])
    Image.fromarray(rgba, 'RGBA').save(out)
    print('saved mask to', out)
