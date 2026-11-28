import sys
from PIL import Image

path = sys.argv[1]
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 110
rows = int(sys.argv[3]) if len(sys.argv) > 3 else 44

im = Image.open(path).convert('RGBA')
W, H = im.size
a = im.getchannel('A')

print('FILE', path)
print('SIZE', W, H, 'ratio %.4f' % (W / H))

px = a.load()

# --- edge occupancy: how much opaque mass sits on each frame edge
def edge_counts():
    top = sum(1 for x in range(W) if px[x, 0] > 24)
    bottom = sum(1 for x in range(W) if px[x, H - 1] > 24)
    left = sum(1 for y in range(H) if px[0, y] > 24)
    right = sum(1 for y in range(H) if px[W - 1, y] > 24)
    return top, bottom, left, right

t, b, l, r = edge_counts()
print('EDGE_OPAQUE top=%d/%d bottom=%d/%d left=%d/%d right=%d/%d' % (t, W, b, W, l, H, r, H))

# --- coarse ascii of alpha
step_x = max(1, W // cols)
step_y = max(1, H // rows)
ramp = ' .:-=+*#%@'
out = []
for gy in range(rows):
    line = []
    for gx in range(cols):
        x0, x1 = gx * step_x, min(W, (gx + 1) * step_x)
        y0, y1 = gy * step_y, min(H, (gy + 1) * step_y)
        if x1 <= x0 or y1 <= y0:
            line.append(' ')
            continue
        # mean alpha in the cell
        box = a.crop((x0, y0, x1, y1))
        stat = box.resize((1, 1), Image.BOX).getdata()[0]
        idx = min(len(ramp) - 1, int(stat / 256 * len(ramp)))
        line.append(ramp[idx])
    out.append(''.join(line))
print('ALPHA_ASCII cols=%d rows=%d' % (cols, rows))
for i, line in enumerate(out):
    print('%3d|%s' % (i, line))
