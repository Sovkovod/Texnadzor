import sys
from PIL import Image

path = sys.argv[1]
c = int(sys.argv[2]) if len(sys.argv) > 2 else 12
r = int(sys.argv[3]) if len(sys.argv) > 3 else 8

im = Image.open(path).convert('RGBA')
W, H = im.size
print('FILE', path, W, H)
print('GRID %dx%d  (cell = avg RGB | alpha)' % (c, r))
cw, ch = W / c, H / r
for gy in range(r):
    cells = []
    for gx in range(c):
        box = (int(gx * cw), int(gy * ch), max(int(gx * cw) + 1, int((gx + 1) * cw)), max(int(gy * ch) + 1, int((gy + 1) * ch)))
        px = im.crop(box).resize((1, 1), Image.BOX).tobytes()
        cells.append('%02X%02X%02X/%3d' % (px[0], px[1], px[2], px[3]))
    print('%2d| %s' % (gy, '  '.join(cells)))

print()
print('EDGE STRIPS (x=0..2 avg, and x=W-3..W-1) per 5%% band')
for gy in range(20):
    y0, y1 = int(H * gy / 20), max(int(H * gy / 20) + 1, int(H * (gy + 1) / 20))
    left = im.crop((0, y0, 3, y1)).resize((1, 1), Image.BOX).tobytes()
    right = im.crop((W - 3, y0, W, y1)).resize((1, 1), Image.BOX).tobytes()
    print('%2d y=%4d..%4d  L %02X%02X%02X/a%3d   R %02X%02X%02X/a%3d' % (
        gy, y0, y1, left[0], left[1], left[2], left[3], right[0], right[1], right[2], right[3]))
