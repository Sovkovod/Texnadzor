import sys
from PIL import Image

path = sys.argv[1]
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 106
rows = int(sys.argv[3]) if len(sys.argv) > 3 else 36

im = Image.open(path).convert('RGBA')
W, H = im.size
a = im.getchannel('A')
ramp = ' .:-=+*#%@'

step_x = max(1, W // cols)
step_y = max(1, H // rows)
print('FILE', path)
print('SIZE', W, H, 'ratio %.4f' % (W / H))
print('LUMA_ASCII (transparent = space, dark = @)')
for gy in range(rows):
    line = []
    for gx in range(cols):
        x0, x1 = gx * step_x, min(W, (gx + 1) * step_x)
        y0, y1 = gy * step_y, min(H, (gy + 1) * step_y)
        if x1 <= x0 or y1 <= y0:
            line.append(' ')
            continue
        box = im.crop((x0, y0, x1, y1))
        px1 = box.resize((1, 1), Image.BOX).tobytes()
        r, g, b, al = px1[0], px1[1], px1[2], px1[3]
        if al < 12:
            line.append(' ')
            continue
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        idx = min(len(ramp) - 1, int(lum / 256 * len(ramp)))
        line.append(ramp[idx])
    print('%3d|%s' % (gy, ''.join(line)))
