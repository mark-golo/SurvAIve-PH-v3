"""Add numbered callouts, a title strip and a legend to every captured screenshot.

    python scripts/manual/annotate.py [id-prefix ...]

Reads User_Manual_Screenshots_Unannotated/<id>.png + meta/<id>.json and writes
User_Manual_Screenshots/<id>.png.
"""
from __future__ import annotations

import json
import sys
import textwrap

from PIL import Image, ImageDraw, ImageFont

from common import DIR_ANNOTATED, DIR_RAW, META_DIR

ACCENT = (215, 38, 61)        # callout red
ACCENT_FILL = (215, 38, 61, 28)
INK = (17, 24, 39)
MUTED = (75, 85, 99)
PANEL = (248, 250, 252)
RULE = (226, 232, 240)
STRIP = (11, 37, 69)          # dark navy title strip

FONT_DIR = "C:/Windows/Fonts/"


def font(size, bold=False):
    return ImageFont.truetype(FONT_DIR + ("arialbd.ttf" if bold else "arial.ttf"), size)


def wrap(draw, text, fnt, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=fnt) <= width:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines or [""]


def badge(draw, cx, cy, r, n):
    draw.ellipse([cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3], fill=(255, 255, 255))
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=ACCENT)
    f = font(int(r * 1.15), True)
    s = str(n)
    w = draw.textlength(s, font=f)
    draw.text((cx - w / 2, cy - r * 0.62), s, fill=(255, 255, 255), font=f)


def render_shot(meta: dict) -> Image.Image:
    """The screenshot with highlight boxes and numbered badges (no legend, no title strip)."""
    raw = Image.open(DIR_RAW / f"{meta['id']}.png").convert("RGB")
    s = raw.width / meta["viewport"]["width"]          # device scale
    mobile = meta["viewport"]["width"] < 600
    shot = raw.convert("RGBA")
    overlay = Image.new("RGBA", shot.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    r = int(15 * s) if mobile else int(13 * s)
    placed = []
    for c in meta["callouts"]:
        x, y, w, h = [v * s for v in c["box"]]
        pad = 3 * s
        x0, y0 = max(2, x - pad), max(2, y - pad)
        x1, y1 = min(shot.width - 3, x + w + pad), min(shot.height - 3, y + h + pad)
        od.rounded_rectangle([x0, y0, x1, y1], radius=int(6 * s), fill=ACCENT_FILL, outline=ACCENT + (255,),
                             width=max(3, int(2.2 * s)))
        # badge at the top-left corner, clamped inside the image, nudged off other badges
        if (y1 - y0) < 3.2 * r and x0 > 2 * r + 12:
            cx, cy = x0 - r - 8, (y0 + y1) / 2          # small element: badge on its left
        elif (y1 - y0) < 3.2 * r and x1 < shot.width - 2 * r - 12:
            cx, cy = x1 + r + 8, (y0 + y1) / 2          # ...or on its right
        else:
            cx, cy = x0 + r * 0.2, y0 + r * 0.2         # large area: top-left corner
        cx = min(max(cx, r + 4), shot.width - r - 4)
        cy = min(max(cy, r + 4), shot.height - r - 4)
        for _ in range(20):
            if all((cx - px) ** 2 + (cy - py) ** 2 > (2.3 * r) ** 2 for px, py in placed):
                break
            cx = min(cx + 2.4 * r, shot.width - r - 4)
            if cx >= shot.width - r - 5:
                cx, cy = r + 4, min(cy + 2.4 * r, shot.height - r - 4)
        placed.append((cx, cy))
        c["_badge"] = (cx, cy)
    shot = Image.alpha_composite(shot, overlay)
    d = ImageDraw.Draw(shot)
    for c in meta["callouts"]:
        badge(d, *c["_badge"], r, c["n"])
    return shot.convert("RGB")


def annotate(meta: dict) -> Image.Image:
    shot = render_shot(meta)
    s = shot.width / meta["viewport"]["width"]
    mobile = meta["viewport"]["width"] < 600

    # ── legend ───────────────────────────────────────────────────────────────
    items = meta["callouts"]
    lab_f, desc_f = font(int(30 if mobile else 27), True), font(int(27 if mobile else 25))
    title_f, sub_f = font(int(34 if mobile else 32), True), font(int(24 if mobile else 23))
    strip_h = int(86 if mobile else 80)
    lr = 20
    if items:
        if mobile:
            pw = 640
            tmp = ImageDraw.Draw(Image.new("RGB", (10, 10)))
            blocks = []
            for c in items:
                lines = wrap(tmp, c["desc"], desc_f, pw - 110) if c["desc"] else []
                blocks.append((c, lines, 44 + 34 * len(lines) + 26))
            canvas = Image.new("RGB", (shot.width + pw, shot.height + strip_h), PANEL)
            canvas.paste(shot, (0, strip_h))
            d = ImageDraw.Draw(canvas)
            d.line([shot.width, strip_h, shot.width, canvas.height], fill=RULE, width=3)
            yy = strip_h + 40
            d.text((shot.width + 36, yy), "CALLOUTS", fill=MUTED, font=font(24, True))
            yy += 56
            for c, lines, bh in blocks:
                badge(d, shot.width + 36 + lr, yy + lr + 2, lr, c["n"])
                d.text((shot.width + 92, yy), c["label"], fill=INK, font=lab_f)
                for k, ln in enumerate(lines):
                    d.text((shot.width + 92, yy + 42 + 34 * k), ln, fill=MUTED, font=desc_f)
                yy += bh
        else:
            cols = 2 if len(items) > 2 else len(items)
            colw = (shot.width - 80) // cols
            tmp = ImageDraw.Draw(Image.new("RGB", (10, 10)))
            rows = [items[i:i + cols] for i in range(0, len(items), cols)]
            row_h = []
            for row in rows:
                hmax = 0
                for c in row:
                    lines = wrap(tmp, c["desc"], desc_f, colw - 110) if c["desc"] else []
                    c["_lines"] = lines
                    hmax = max(hmax, 42 + 32 * len(lines) + 22)
                row_h.append(hmax)
            ph = 70 + sum(row_h) + 20
            canvas = Image.new("RGB", (shot.width, shot.height + strip_h + ph), PANEL)
            canvas.paste(shot, (0, strip_h))
            d = ImageDraw.Draw(canvas)
            top = strip_h + shot.height
            d.line([0, top, shot.width, top], fill=RULE, width=3)
            d.text((40, top + 26), "CALLOUTS", fill=MUTED, font=font(22, True))
            yy = top + 66
            for row, hh in zip(rows, row_h):
                for k, c in enumerate(row):
                    xx = 40 + k * colw
                    badge(d, xx + lr, yy + lr + 2, lr, c["n"])
                    d.text((xx + 56, yy), c["label"], fill=INK, font=lab_f)
                    for j, ln in enumerate(c["_lines"]):
                        d.text((xx + 56, yy + 40 + 32 * j), ln, fill=MUTED, font=desc_f)
                yy += hh
    else:
        canvas = Image.new("RGB", (shot.width, shot.height + strip_h), PANEL)
        canvas.paste(shot, (0, strip_h))
        d = ImageDraw.Draw(canvas)

    # ── title strip ──────────────────────────────────────────────────────────
    d.rectangle([0, 0, canvas.width, strip_h], fill=STRIP)
    d.text((32, 12), meta["title"], fill=(255, 255, 255), font=title_f)
    sub = f"SurvAIve PH  ·  {meta['id']}.png" + (f"  ·  /#{meta['route']}" if meta.get("route") else "")
    d.text((32, strip_h - 36), sub, fill=(186, 200, 222), font=sub_f)
    return canvas


def main():
    prefixes = sys.argv[1:]
    DIR_ANNOTATED.mkdir(exist_ok=True)
    n = 0
    for mp in sorted(META_DIR.glob("*.json")):
        meta = json.loads(mp.read_text(encoding="utf-8"))
        if prefixes and not any(meta["id"].startswith(p) for p in prefixes):
            continue
        annotate(meta).save(DIR_ANNOTATED / f"{meta['id']}.png", optimize=True)
        n += 1
    print(f"annotated {n} screenshots -> {DIR_ANNOTATED}")


if __name__ == "__main__":
    main()
