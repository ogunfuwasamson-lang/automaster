# usage: python3 -I fit_images.py <dir with key.png files> <out dir>
# each PNG -> a 1600x900 JPEG (cover crop), quality 85, under 1 MB, for X and LinkedIn
import os, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
for f in sorted(os.listdir(src)):
    if not f.endswith(".png"):
        continue
    im = Image.open(os.path.join(src, f)).convert("RGB")
    w, h = im.size
    target = 16 / 9
    if w / h > target:
        nw = int(h * target); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w / target); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im = im.resize((1600, 900), Image.LANCZOS)
    dst = os.path.join(out, f[:-4] + ".jpg")
    q = 85
    while True:
        im.save(dst, "JPEG", quality=q, optimize=True, progressive=True)
        if os.path.getsize(dst) < 1_000_000 or q <= 60:
            break
        q -= 5
    print(f, (w, h), "->", dst, os.path.getsize(dst) // 1024, "KB, q", q)
