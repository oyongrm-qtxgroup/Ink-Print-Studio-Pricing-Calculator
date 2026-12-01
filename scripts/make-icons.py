"""Make every app icon from one logo image.
Usage, from the repo root: python3 scripts/make-icons.py brand/logo.png . [--bg #RRGGBB]
Needs Pillow (pip install pillow). Then bump SHELL in public/sw.js so installed apps refresh.
- badge-192 / badge-512 / app/icon.png: the badge on transparent, trimmed to it, small margin.
- badge-maskable-512: the badge inside Android's safe zone (inner 80% circle) on a solid background.
- badge-apple-180 / app/apple-icon.png: iOS shows no transparency, so a solid background.
When the logo changes, give the files new names (and update app/manifest.ts, app/layout.tsx and
public/sw.js), so phones that stored the old icons cannot keep showing them.
"""
import sys
from PIL import Image, ImageChops

src, repo = sys.argv[1], sys.argv[2]
bg_arg = sys.argv[sys.argv.index("--bg") + 1] if "--bg" in sys.argv else None

im = Image.open(src).convert("RGBA")
# Trim the empty margin: transparent pixels, or near-white ones if the file has a white backdrop.
alpha = im.getchannel("A")
if alpha.getextrema()[0] < 250:
    box = alpha.point(lambda a: 255 if a > 16 else 0).getbbox()
else:
    rgb = im.convert("RGB")
    diff = ImageChops.difference(rgb, Image.new("RGB", rgb.size, (255, 255, 255))).convert("L")
    box = diff.point(lambda v: 255 if v > 24 else 0).getbbox()
    # Make the white backdrop outside the badge transparent: keep only the inscribed circle.
    from PIL import ImageDraw
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).ellipse(box, fill=255)
    im.putalpha(mask)
badge = im.crop(box)
side = max(badge.size)
square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
square.paste(badge, ((side - badge.width) // 2, (side - badge.height) // 2))

# Background for the solid icons: the badge's own outer ring color, unless given.
if bg_arg:
    bg = tuple(int(bg_arg.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
else:
    px = square.getpixel((side // 2, max(2, side // 60)))
    bg = px[:3] + (255,)

def on(size, scale, background):
    canvas = Image.new("RGBA", (size, size), background)
    s = round(size * scale)
    canvas.alpha_composite(square.resize((s, s), Image.LANCZOS), ((size - s) // 2, (size - s) // 2))
    return canvas

clear = (0, 0, 0, 0)
on(192, 0.96, clear).save(f"{repo}/public/icons/badge-192.png", optimize=True)
on(512, 0.96, clear).save(f"{repo}/public/icons/badge-512.png", optimize=True)
on(192, 0.96, clear).save(f"{repo}/app/icon.png", optimize=True)
on(512, 0.78, bg).convert("RGB").save(f"{repo}/public/icons/badge-maskable-512.png", optimize=True)
on(180, 0.9, bg).convert("RGB").save(f"{repo}/public/icons/badge-apple-180.png", optimize=True)
on(180, 0.9, bg).convert("RGB").save(f"{repo}/app/apple-icon.png", optimize=True)
print("background", "#%02X%02X%02X" % bg[:3])
