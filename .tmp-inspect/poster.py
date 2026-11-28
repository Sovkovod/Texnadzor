import sys
import numpy as np
from PIL import Image

path = sys.argv[1]
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 100

im = Image.open(path).convert('RGBA')
W, H = im.size
rows = max(8, int(cols * H / W * 0.5))  # terminal cells are ~2x tall

small = im.resize((cols, rows), Image.BOX)
arr = np.array(small).astype(np.float32)
alpha = arr[:, :, 3]
rgb = arr[:, :, :3]

# palette: hand-picked anchors for a photo of a house on a site
palette = [
    ('_', (239, 235, 228), 'cream/paper'),
    ('.', (205, 205, 204), 'light grey'),
    ('s', (168, 168, 166), 'mid grey'),
    (',', (120, 116, 110), 'dark grey'),
    ('w', (173, 142, 114), 'light wood'),
    ('W', (150, 118, 92),  'wood'),
    ('D', (105, 82, 62),   'dark wood'),
    ('k', (60, 55, 50),    'near black'),
    ('g', (110, 120, 95),  'green'),
    ('b', (140, 160, 175), 'blue/sky'),
    ('y', (200, 175, 120), 'sand'),
]
print('FILE %s  %dx%d -> %dx%d cells' % (path, W, H, cols, rows))
legend = '  '.join('%s=%s' % (ch, name) for ch, _, name in palette)
print('LEGEND ' + legend)
for gy in range(rows):
    line = []
    for gx in range(cols):
        a = alpha[gy, gx]
        if a < 30:
            line.append(' ')
            continue
        c = rgb[gy, gx]
        best, dist = '?', 1e9
        for ch, ref, _ in palette:
            d = ((c[0] - ref[0]) ** 2 + (c[1] - ref[1]) ** 2 + (c[2] - ref[2]) ** 2) ** .5
            if d < dist:
                best, dist = ch, d
        if a < 140 and best != ' ':
            best = best.lower() if best.isupper() else best
        line.append(best)
    print('%3d|%s' % (gy, ''.join(line)))
