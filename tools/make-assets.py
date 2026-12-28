# -*- coding: utf-8 -*-
"""Generate Starport brand icons, splash and PWA icons using Pillow."""
import math
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
PUBLIC = os.path.join(ROOT, "public")
os.makedirs(ASSETS, exist_ok=True)
os.makedirs(os.path.join(PUBLIC, "icons"), exist_ok=True)

NAVY_TOP = (9, 32, 54)
NAVY_BOTTOM = (4, 15, 27)
CYAN = (126, 222, 255)
WHITE = (244, 252, 255)
ACCENT = (61, 184, 245)


def gradient(size, top, bottom):
    img = Image.new("RGB", (size, size), top)
    px = img.load()
    for y in range(size):
        t = y / max(1, size - 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        for x in range(size):
            px[x, y] = c
    return img


def add_glows(img):
    size = img.width
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    cx, cy = size * 0.5, size * 0.42
    for r, a in [(int(size * 0.58), 70), (int(size * 0.4), 85), (int(size * 0.22), 70)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(70, 175, 235, a))
    glow = glow.filter(ImageFilter.GaussianBlur(int(size * 0.09)))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    return img


def star_points(cx, cy, long_r, short_r, n=4, rot=-math.pi / 2):
    pts = []
    for i in range(n * 2):
        ang = rot + i * math.pi / n
        r = long_r if i % 2 == 0 else short_r
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    return pts


def draw_mark(draw, size, cx, cy, scale=1.0, mono=None, with_ring=True):
    """Compass-star mark with a diagonal secondary spark."""
    col = mono or WHITE
    ring = mono or CYAN
    R = size * 0.36 * scale
    if with_ring:
        w = max(2, int(size * 0.011 * scale))
        draw.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(*ring, 150), width=w)
        # notch ticks on the cardinal points
        for ang in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
            x1 = cx + (R - w * 1.6) * math.cos(ang)
            y1 = cy + (R - w * 1.6) * math.sin(ang)
            x2 = cx + (R + w * 1.6) * math.cos(ang)
            y2 = cy + (R + w * 1.6) * math.sin(ang)
            draw.line([(x1, y1), (x2, y2)], fill=(*col, 255), width=w)
    # diagonal soft spark
    diag = star_points(cx, cy, R * 0.62, R * 0.13, n=4, rot=-math.pi / 4)
    draw.polygon(diag, fill=(*CYAN, 120))
    # primary star
    star = star_points(cx, cy, R * 0.86, R * 0.24, n=4)
    draw.polygon(star, fill=(*col, 255))
    # inner accent facet
    inner = star_points(cx, cy, R * 0.34, R * 0.13, n=4)
    draw.polygon(inner, fill=(*ACCENT, 255))
    r = R * 0.06
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*WHITE, 255))


def make_icon(size=1024, transparent=False):
    ss = 2
    S = size * ss
    base = gradient(S, NAVY_TOP, NAVY_BOTTOM).convert("RGBA")
    base = add_glows(base)
    # subtle horizon arc
    arc = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ad = ImageDraw.Draw(arc)
    ad.ellipse([-S * 0.45, S * 0.55, S * 1.45, S * 1.85], fill=(40, 120, 180, 60))
    arc = arc.filter(ImageFilter.GaussianBlur(int(S * 0.02)))
    base = Image.alpha_composite(base, arc)
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    draw_mark(d, S, S / 2, S * 0.5, scale=1.0)
    base = Image.alpha_composite(base, layer)
    out = base.resize((size, size), Image.LANCZOS)
    if transparent:
        fg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        fd = ImageDraw.Draw(fg)
        draw_mark(fd, S, S / 2, S * 0.5, scale=0.74)
        out = fg.resize((size, size), Image.LANCZOS)
    return out


def make_splash():
    W = H = 2732
    img = gradient(W, NAVY_TOP, NAVY_BOTTOM).convert("RGBA")
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    cx, cy = W / 2, H * 0.43
    for r, a in [(720, 65), (500, 80), (300, 70)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(65, 170, 235, a))
    glow = glow.filter(ImageFilter.GaussianBlur(140))
    img = Image.alpha_composite(img, glow)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    draw_mark(ld, 1100, cx, cy, scale=1.0)
    # wordmark
    font_paths = [
        r"C:\Windows\Fonts\msyhbd.ttc",
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
    ]
    font = None
    for fp in font_paths:
        if os.path.exists(fp):
            try:
                font = ImageFont.truetype(fp, 148)
                break
            except Exception:
                pass
    if font:
        text = "星港"
        box = ld.textbbox((0, 0), text, font=font)
        tw = box[2] - box[0]
        ld.text((cx - tw / 2, H * 0.63), text, font=font, fill=(244, 252, 255, 255))
    try:
        latin = ImageFont.truetype(r"C:\Windows\Fonts\bahnschrift.ttf", 42)
    except Exception:
        latin = None
    if latin:
        text = "S T A R P O R T   ·   C I T I Z E N   C O M P A N I O N"
        box = ld.textbbox((0, 0), text, font=latin)
        tw = box[2] - box[0]
        ld.text((cx - tw / 2, H * 0.63 + 205), text, font=latin, fill=(150, 215, 248, 220))
    img = Image.alpha_composite(img, layer)
    return img.convert("RGB")


def main():
    icon = make_icon(1024)
    icon.save(os.path.join(ASSETS, "icon-only.png"))
    icon.save(os.path.join(PUBLIC, "icons", "icon-512.png"))
    icon.save(os.path.join(PUBLIC, "favicon.png"))

    # adaptive foreground (transparent) and background
    fg = make_icon(1024, transparent=True)
    fg.save(os.path.join(ASSETS, "icon-foreground.png"))
    bg = gradient(1024, NAVY_TOP, NAVY_BOTTOM)
    bg.save(os.path.join(ASSETS, "icon-background.png"))

    # PWA 192
    icon.resize((192, 192), Image.LANCZOS).save(os.path.join(PUBLIC, "icons", "icon-192.png"))

    splash = make_splash()
    splash.save(os.path.join(ASSETS, "splash.png"))
    splash.resize((1366, 1366), Image.LANCZOS).save(os.path.join(ASSETS, "splash-1366.png"))
    print("assets generated")


if __name__ == "__main__":
    main()
