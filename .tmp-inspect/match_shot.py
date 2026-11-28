import sys
import numpy as np
from PIL import Image

asset, shot = sys.argv[1], sys.argv[2]
bg = tuple(int(sys.argv[3][i:i + 2], 16) for i in (0, 2, 4)) if len(sys.argv) > 3 else (239, 235, 228)

a = Image.open(asset).convert('RGBA')
s = Image.open(shot).convert('RGB')
SW, SH = s.size
print('shot', SW, SH, 'bg', bg)

best = None
for w in range(int(SW * 0.85), int(SW * 1.15) + 1, 4):
    h = int(round(a.size[1] * w / a.size[0]))
    if h > SH + 40:
        continue
    plate = Image.new('RGB', (SW, SH), bg)
    r = a.resize((w, h), Image.LANCZOS)
    for dy in range(0, SH - h + 1, 4):
        canvas = plate.copy()
        canvas.paste(r, ((SW - w) // 2, dy), r)
        d = np.abs(np.asarray(canvas, np.float32) - np.asarray(s, np.float32)).mean()
        if best is None or d < best[0]:
            best = (d, w, h, (SW - w) // 2, dy)

print('best match: mean|diff| = %.2f at asset width %d (h=%d), offset x=%d y=%d' % best)
d, w, h, x, y = best
# refine around best
for w2 in range(max(1, w - 6), w + 7, 2):
    h2 = int(round(a.size[1] * w2 / a.size[0]))
    if h2 > SH:
        continue
    r = a.resize((w2, h2), Image.LANCZOS)
    for dy in range(max(0, y - 4), min(SH - h2, y + 4) + 1):
        canvas = Image.new('RGB', (SW, SH), bg)
        canvas.paste(r, ((SW - w2) // 2, dy), r)
        dd = np.abs(np.asarray(canvas, np.float32) - np.asarray(s, np.float32)).mean()
        if dd < best[0]:
            best = (dd, w2, h2, (SW - w2) // 2, dy)
print('refined: mean|diff| = %.2f at width %d h=%d x=%d y=%d' % best)
