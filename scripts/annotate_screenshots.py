"""
SurvAIve PH - Screenshot Annotation Tool
Reads unannotated screenshots and adds callout boxes/labels per annotations_config.json.

Usage:
  python scripts/annotate_screenshots.py

After running capture_screenshots.py, review the unannotated screenshots and update
annotations_config.json with [x1, y1, x2, y2] box coordinates for key UI elements,
then re-run this script to regenerate annotated versions.
"""
import json
import sys
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    print("ERROR: Pillow not installed. Run: pip install pillow")
    sys.exit(1)

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
PROJECT_ROOT    = Path(__file__).parent.parent
SOURCE_DIR      = PROJECT_ROOT / "User_Manual_Screenshots_Unannotated"
ANNOTATED_DIR   = PROJECT_ROOT / "User_Manual_Screenshots"
CONFIG_FILE     = Path(__file__).parent / "annotations_config.json"

# Annotation style
BOX_WIDTH       = 2       # px for the callout rectangle border
LABEL_FONT_SIZE = 14
LABEL_PAD       = 4
LABEL_CIRCLE_R  = 12

COLOR_MAP = {
    "red":    ("#ef4444", "#fecaca"),
    "yellow": ("#f59e0b", "#fef3c7"),
    "blue":   ("#3b82f6", "#dbeafe"),
    "green":  ("#22c55e", "#dcfce7"),
    "purple": ("#8b5cf6", "#ede9fe"),
}

# ---------------------------------------------------------------------------
# Annotation drawing
# ---------------------------------------------------------------------------
def draw_annotations(img: Image.Image, annotations: list) -> Image.Image:
    img = img.copy()
    draw = ImageDraw.Draw(img, "RGBA")

    try:
        font = ImageFont.truetype("arial.ttf", LABEL_FONT_SIZE)
        font_bold = ImageFont.truetype("arialbd.ttf", LABEL_FONT_SIZE)
    except OSError:
        font = ImageFont.load_default()
        font_bold = font

    for ann in annotations:
        color_key = ann.get("color", "red")
        stroke_color, fill_color = COLOR_MAP.get(color_key, COLOR_MAP["red"])
        label = str(ann.get("label", ""))

        if "box" in ann:
            x1, y1, x2, y2 = ann["box"]
            # Semi-transparent fill
            draw.rectangle([x1, y1, x2, y2],
                           fill=fill_color + "33",
                           outline=stroke_color,
                           width=BOX_WIDTH)

        if label and "box" in ann:
            x1, y1, x2, y2 = ann["box"]
            cx = x1 + LABEL_CIRCLE_R + 2
            cy = y1 - LABEL_CIRCLE_R - 2
            # Circle background
            draw.ellipse([cx - LABEL_CIRCLE_R, cy - LABEL_CIRCLE_R,
                          cx + LABEL_CIRCLE_R, cy + LABEL_CIRCLE_R],
                         fill=stroke_color)
            # Label text
            bbox = draw.textbbox((0, 0), label, font=font_bold)
            tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
            draw.text((cx - tw // 2, cy - th // 2), label, fill="white", font=font_bold)

        if ann.get("arrow"):
            ax1, ay1, ax2, ay2 = ann["arrow"]
            draw.line([ax1, ay1, ax2, ay2], fill=stroke_color, width=2)
            # Arrowhead
            import math
            angle = math.atan2(ay2 - ay1, ax2 - ax1)
            head_len = 10
            left  = (ax2 - head_len * math.cos(angle - math.pi/6),
                     ay2 - head_len * math.sin(angle - math.pi/6))
            right = (ax2 - head_len * math.cos(angle + math.pi/6),
                     ay2 - head_len * math.sin(angle + math.pi/6))
            draw.polygon([(ax2, ay2), left, right], fill=stroke_color)

    return img

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    if not SOURCE_DIR.exists():
        print(f"ERROR: Source dir not found: {SOURCE_DIR}")
        print("Run capture_screenshots.py first.")
        sys.exit(1)

    ANNOTATED_DIR.mkdir(exist_ok=True)

    # Load annotations config
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE, encoding="utf-8") as f:
            config = json.load(f)
    else:
        print(f"⚠️  No annotations_config.json found at {CONFIG_FILE}")
        print("   Copying unannotated screenshots without annotations.")
        config = {}

    source_files = list(SOURCE_DIR.glob("*.png"))
    if not source_files:
        print(f"No PNG files found in {SOURCE_DIR}")
        sys.exit(1)

    ok = skip = 0
    for src in sorted(source_files):
        stem = src.stem
        dest = ANNOTATED_DIR / src.name
        annotations = config.get(stem, config.get(src.name, []))

        try:
            img = Image.open(src)
            if annotations:
                img = draw_annotations(img, annotations)
                print(f"  ✓ {src.name}  ({len(annotations)} annotation(s))")
            else:
                print(f"  — {src.name}  (no annotations, copied as-is)")
            img.save(str(dest))
            ok += 1
        except Exception as e:
            print(f"  ✗ {src.name}: {e}")
            skip += 1

    print(f"\n✅ Done: {ok} processed, {skip} failed → {ANNOTATED_DIR}")

if __name__ == "__main__":
    main()
