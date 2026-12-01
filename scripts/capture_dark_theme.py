"""
SurvAIve PH - Dark Theme Screenshot Capture
Re-captures Landing Page and Login Pages in dark theme.

Usage:
  python scripts/capture_dark_theme.py

Overwrites these files in both Unannotated and Annotated folders:
  - v_landing.png       (LandingAuth)
  - v_profile_login.png (ProfileLogin)
  - staff_login_form.png (StaffLogin)
"""
import asyncio
import sys
from pathlib import Path

try:
    from playwright.async_api import async_playwright
except ImportError:
    print("ERROR: playwright not installed. Run: pip install playwright && playwright install chromium")
    sys.exit(1)

BASE_URL      = "http://localhost:5173"
PROJECT_ROOT  = Path(__file__).parent.parent
UNANN_DIR     = PROJECT_ROOT / "User_Manual_Screenshots_Unannotated"
ANN_DIR       = PROJECT_ROOT / "User_Manual_Screenshots"
MOBILE_VP     = {"width": 390, "height": 844}
DESKTOP_VP    = {"width": 1440, "height": 900}

DARK_PAGES = [
    # (filename_stem, hash_path, viewport)
    ("v_landing",         "/",            MOBILE_VP),
    ("v_profile_login",   "/login",       MOBILE_VP),
    ("staff_login_form",  "/staff-login", DESKTOP_VP),
]

async def set_dark_theme(page):
    """Set dark theme for victim and staff, leave other theme keys untouched."""
    dark_keys = [
        "survAIve-victim-theme",
        "survAIve-resp-theme",
        "survAIve-admin-theme",
        "survAIve-agency-theme",
        "survAIve-superadmin-theme",
    ]
    for key in dark_keys:
        await page.evaluate(f"() => localStorage.setItem('{key}', 'dark')")

async def main():
    UNANN_DIR.mkdir(exist_ok=True)
    ANN_DIR.mkdir(exist_ok=True)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)

        # Group by viewport to minimize context switches
        for viewport, pages in [
            (MOBILE_VP,  [p for p in DARK_PAGES if p[2] == MOBILE_VP]),
            (DESKTOP_VP, [p for p in DARK_PAGES if p[2] == DESKTOP_VP]),
        ]:
            if not pages:
                continue
            context = await browser.new_context(viewport=viewport)
            page    = await context.new_page()

            # Seed localStorage with dark theme, then reload so Zustand re-reads it
            await page.goto(BASE_URL, wait_until="domcontentloaded", timeout=10000)
            await set_dark_theme(page)
            await page.reload(wait_until="domcontentloaded", timeout=10000)
            await page.wait_for_timeout(1000)

            for stem, path, _vp in pages:
                url = f"{BASE_URL}/#{path}" if path != "/" else BASE_URL
                try:
                    await page.goto(url, wait_until="domcontentloaded", timeout=12000)
                    await page.wait_for_timeout(2000)
                    out = UNANN_DIR / f"{stem}.png"
                    await page.screenshot(path=str(out))
                    print(f"  ✓ {stem}.png (dark theme)")
                except Exception as e:
                    print(f"  ✗ {stem}: {e}")

            await context.close()

        await browser.close()

    # Re-run annotation for the 3 updated files
    print("\nRe-annotating dark-theme screenshots...")
    import json
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        print("  Pillow not found — skipping annotation. Run: pip install pillow")
        return

    config_path = Path(__file__).parent / "annotations_config.json"
    config = json.loads(config_path.read_text(encoding="utf-8")) if config_path.exists() else {}

    COLOR_MAP = {
        "red":    ("#ef4444", "#fecaca"),
        "yellow": ("#f59e0b", "#fef3c7"),
        "blue":   ("#3b82f6", "#dbeafe"),
        "green":  ("#22c55e", "#dcfce7"),
        "purple": ("#8b5cf6", "#ede9fe"),
    }

    for stem, _, _ in DARK_PAGES:
        src  = UNANN_DIR / f"{stem}.png"
        dest = ANN_DIR   / f"{stem}.png"
        if not src.exists():
            continue
        anns = config.get(stem, [])
        img  = Image.open(src).copy()
        if anns:
            draw = ImageDraw.Draw(img, "RGBA")
            try:
                font = ImageFont.truetype("arialbd.ttf", 14)
            except OSError:
                font = ImageFont.load_default()

            for ann in anns:
                stroke, fill = COLOR_MAP.get(ann.get("color", "red"), COLOR_MAP["red"])
                if "box" in ann:
                    x1, y1, x2, y2 = ann["box"]
                    draw.rectangle([x1, y1, x2, y2], fill=fill + "33",
                                   outline=stroke, width=2)
                    label = str(ann.get("label", ""))
                    if label:
                        r = 12
                        cx, cy = x1 + r + 2, y1 - r - 2
                        draw.ellipse([cx-r, cy-r, cx+r, cy+r], fill=stroke)
                        bb = draw.textbbox((0, 0), label, font=font)
                        draw.text((cx-(bb[2]-bb[0])//2, cy-(bb[3]-bb[1])//2),
                                  label, fill="white", font=font)
        img.save(str(dest))
        note = f"({len(anns)} annotation(s))" if anns else "(no annotations)"
        print(f"  ✓ annotated {stem}.png {note}")

    print("\n✅ Dark-theme capture and annotation complete.")

if __name__ == "__main__":
    asyncio.run(main())
