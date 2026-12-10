"""Draw low-fidelity wireframes from the DOM layout recorded at capture time.

    python scripts/manual/wireframe.py [id-prefix ...]

Reads meta/<id>.json and writes User_Manual_Screenshots_Wireframe_low_fidelity/<id>.png.
Grayscale only: boxes for containers, bars for text, outlined pills for buttons,
crossed boxes for images/maps, simple glyphs for charts and icons.
"""
from __future__ import annotations

import json
import sys

from PIL import Image, ImageDraw, ImageFont

from common import DIR_WIREFRAME, META_DIR

BG = (255, 255, 255)
LINE = (120, 120, 120)
SOFT = (200, 200, 200)
FILL = (244, 244, 244)
TEXT = (205, 205, 205)
HEAD = (150, 150, 150)
DARK = (90, 90, 90)


def font(size, bold=False):
    return ImageFont.truetype("C:/Windows/Fonts/" + ("arialbd.ttf" if bold else "arial.ttf"), size)


ORDER = {"container": 0, "nav": 1, "map": 2, "chart": 2, "image": 2, "avatar": 3, "input": 4, "toggle": 5,
         "button": 6, "heading": 7, "text": 7, "icon": 8}


def crossed(d, x0, y0, x1, y1, label=None, s=1):
    d.rectangle([x0, y0, x1, y1], fill=FILL, outline=LINE, width=max(2, int(1.5 * s)))
    d.line([x0, y0, x1, y1], fill=SOFT, width=max(2, int(s)))
    d.line([x0, y1, x1, y0], fill=SOFT, width=max(2, int(s)))
    if label and (x1 - x0) > 120 and (y1 - y0) > 50:
        f = font(int(16 * s), True)
        w = d.textlength(label, font=f)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        d.rectangle([cx - w / 2 - 10, cy - 14 * s, cx + w / 2 + 10, cy + 14 * s], fill=BG, outline=LINE)
        d.text((cx - w / 2, cy - 10 * s), label, fill=DARK, font=f)


def draw(meta: dict) -> Image.Image:
    s = meta["scale"]
    vw, vh = meta["viewport"]["width"], meta["viewport"]["height"]
    W, H = int(vw * s), int(vh * s)
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    els = [e for e in meta["layout"]["els"]
           # drop decorative blurred blobs: large, fully round containers
           if not (e["type"] in ("container", "avatar") and min(e["w"], e["h"]) > 120
                   and e.get("radius", 0) * 2 >= min(e["w"], e["h"]) * 0.9)]
    # big containers first so smaller ones paint on top
    els = sorted(els, key=lambda e: (ORDER.get(e["type"], 9), -(e["w"] * e["h"]) if e["type"] in ("container", "nav") else 0))
    lw = max(2, int(1.2 * s))
    for e in els:
        t = e["type"]
        x0, y0 = e["x"] * s, e["y"] * s
        x1, y1 = (e["x"] + e["w"]) * s, (e["y"] + e["h"]) * s
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W - 1, x1), min(H - 1, y1)
        if x1 - x0 < 2 or y1 - y0 < 2:
            continue
        rad = min(int(e.get("radius", 8) * s), int((y1 - y0) / 2), int((x1 - x0) / 2))
        if t == "container":
            d.rounded_rectangle([x0, y0, x1, y1], radius=max(rad, 0), fill=BG, outline=SOFT, width=lw)
        elif t == "nav":
            d.rectangle([x0, y0, x1, y1], fill=FILL, outline=SOFT, width=lw)
        elif t == "map":
            crossed(d, x0, y0, x1, y1, "MAP", s)
        elif t == "chart":
            d.rectangle([x0, y0, x1, y1], fill=BG, outline=LINE, width=lw)
            n = 6
            bw = (x1 - x0) / (n * 2 + 1)
            for k in range(n):
                hh = (y1 - y0) * (0.25 + 0.1 * ((k * 37) % 6))
                bx = x0 + bw * (1 + 2 * k)
                d.rectangle([bx, y1 - hh - 6 * s, bx + bw, y1 - 6 * s], fill=SOFT)
        elif t == "image":
            crossed(d, x0, y0, x1, y1, None, s)
        elif t == "avatar":
            d.ellipse([x0, y0, x1, y1], fill=FILL, outline=LINE, width=lw)
        elif t == "input":
            d.rounded_rectangle([x0, y0, x1, y1], radius=int(6 * s), fill=FILL, outline=LINE, width=lw)
            bh = min(10 * s, (y1 - y0) * 0.3)
            cy = (y0 + y1) / 2
            d.rounded_rectangle([x0 + 10 * s, cy - bh / 2, x0 + (x1 - x0) * 0.45, cy + bh / 2], radius=int(3 * s), fill=TEXT)
        elif t == "toggle":
            d.rounded_rectangle([x0, y0, x1, y1], radius=int((y1 - y0) / 2), fill=FILL, outline=LINE, width=lw)
        elif t == "button":
            d.rounded_rectangle([x0, y0, x1, y1], radius=max(int(8 * s), 0) if rad == 0 else rad, fill=BG,
                                outline=DARK, width=lw)
            bh = min(9 * s, (y1 - y0) * 0.28)
            bw = min((x1 - x0) * 0.55, 120 * s)
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            if x1 - x0 > 24 * s:
                d.rounded_rectangle([cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2], radius=int(3 * s), fill=HEAD)
            else:
                d.ellipse([cx - 5 * s, cy - 5 * s, cx + 5 * s, cy + 5 * s], outline=DARK, width=lw)
        elif t in ("text", "heading"):
            h = y1 - y0
            bh = h * (0.62 if t == "heading" else 0.5)
            cy = (y0 + y1) / 2
            d.rounded_rectangle([x0, cy - bh / 2, x1, cy + bh / 2], radius=int(min(bh / 2, 4 * s)),
                                fill=HEAD if t == "heading" else TEXT)
        elif t == "icon":
            d.ellipse([x0, y0, x1, y1], outline=LINE, width=lw)
    # title strip
    strip_h = 70 if vw < 600 else 64
    out = Image.new("RGB", (W, H + strip_h), BG)
    out.paste(img, (0, strip_h))
    od = ImageDraw.Draw(out)
    od.rectangle([0, 0, W, strip_h], fill=(235, 235, 235))
    od.line([0, strip_h, W, strip_h], fill=LINE, width=2)
    od.text((24, 10), "Low-fidelity wireframe", fill=DARK, font=font(20, True))
    od.text((24, 36), f"{meta['title']}  ·  {meta['id']}", fill=DARK, font=font(20))
    return out


def main():
    prefixes = sys.argv[1:]
    DIR_WIREFRAME.mkdir(exist_ok=True)
    n = 0
    for mp in sorted(META_DIR.glob("*.json")):
        meta = json.loads(mp.read_text(encoding="utf-8"))
        if prefixes and not any(meta["id"].startswith(p) for p in prefixes):
            continue
        draw(meta).save(DIR_WIREFRAME / f"{meta['id']}.png", optimize=True)
        n += 1
    print(f"drew {n} wireframes -> {DIR_WIREFRAME}")


if __name__ == "__main__":
    main()
