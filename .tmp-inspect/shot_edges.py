import sys
import numpy as np
from PIL import Image

path = sys.argv[1]
bg = tuple(int(sys.argv[2][i:i + 2], 16) for i in (0, 2, 4)) if len(sys.argv) > 2 else (239, 235, 228)
tol = 18

im = Image.open(path).convert('RGB')
W, H = im.size
arr = np.asarray(im, np.float32)
dist = np.sqrt(((arr - np.array(bg, np.float32)) ** 2).sum(2))
fg = dist > tol

print('FILE', path, W, H, 'non-bg %.1f%%' % (fg.mean() * 100))
print('border non-bg: top %d bottom %d left %d right %d (of %d/%d)' % (
    fg[0].sum(), fg[-1].sum(), fg[:, 0].sum(), fg[:, -1].sum(), W, H))

# rows/cols profile: where content starts/ends
def profile(fg):
    rows = fg.any(1)
    cols = fg.any(0)
    r0 = int(np.argmax(rows)); r1 = int(len(rows) - 1 - np.argmax(rows[::-1]))
    c0 = int(np.argmax(cols)); c1 = int(len(cols) - 1 - np.argmax(cols[::-1]))
    return (c0, r0, c1, r1)

print('content bbox %s' % (profile(fg),))

# opaque mass per 3px border band
for band in (1, 2, 3, 6):
    print('  band %dpx: T%d B%d L%d R%d' % (
        band, fg[:band].sum(), fg[-band:].sum(), fg[:, :band].sum(), fg[:, -band:].sum()))

# column occupancy near left/right edges to spot a hard vertical cut
left_cols = fg[:, :6].sum(0).tolist()
right_cols = fg[:, -6:].sum(0).tolist()
print('left cols occupancy', left_cols)
print('right cols occupancy', right_cols)
top_rows = fg[:6].sum(1).tolist()
bot_rows = fg[-6:].sum(1).tolist()
print('top rows occupancy', top_rows)
print('bottom rows occupancy', bot_rows)
