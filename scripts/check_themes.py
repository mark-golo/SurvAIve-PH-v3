"""
SurvAIve PH - Theme Brightness Diagnostic
Checks all mapped screenshots to identify any that may still be dark-themed.

Usage:
  python scripts/check_themes.py

Reports average brightness for each of the 24 extra (non-main-pipeline)
screenshots that appear in image_mapping.json.
"""
from pathlib import Path
from PIL import Image
import json

PROJECT_ROOT = Path(__file__).parent.parent
UNANN_DIR    = PROJECT_ROOT / "User_Manual_Screenshots_Unannotated"
MAPPING_FILE = Path(__file__).parent / "image_mapping.json"

# Extra screenshots (not in the 42-route main pipeline) that appear in the docx
EXTRA_SCREENSHOTS = [
    "v_sos_notes.png",
    "r_home_lower.png",
    "v_tracking_responder.png",
    "v_tracking_completed.png",
    "r_detail.png",
    "r_detail_enroute.png",
    "r_detail_notes.png",
    "r_detail_rescued.png",
    "r_qr_scan.png",
    "a_evac_qr.png",
    "a_evac_qr_dup.png",
    "a_evac_departure_form.png",
    "a_evac_assessment.png",
    "a_evac_occupancy.png",
    "a_evac_form.png",
    "a_evac_overview.png",
    "a_rescue_updates.png",
    "a_policy_brief.png",
    "a_staff_add_admin.png",
    "a_staff_add_agency.png",
    "a_staff_admins_tab.png",
    "a_staff_responders.png",
    "a_settings_alerts.png",
    "a_test_alert.png",
    # Mesh screenshots (being removed, included for reference)
    "v_mesh_status.png",
    "r_relay.png",
]

# Known-dark screenshots (intentional)
INTENTIONALLY_DARK = {
    "v_landing.png",
    "v_profile_login.png",
    "staff_login_form.png",
    "staff_login_roles.png",
}

def avg_brightness(path: Path) -> float:
    img = Image.open(path).convert("L")  # grayscale
    pixels = list(img.getdata())
    return sum(pixels) / len(pixels)

def main():
    print(f"Checking screenshots in: {UNANN_DIR}\n")
    print(f"{'Screenshot':<35} {'Brightness':>10}  {'Status'}")
    print("-" * 65)

    dark = []
    light = []
    missing = []

    for stem in EXTRA_SCREENSHOTS:
        path = UNANN_DIR / stem
        if not path.exists():
            missing.append(stem)
            print(f"  {stem:<35} {'MISSING':>10}  ⚠️  not found")
            continue

        brightness = avg_brightness(path)
        is_mesh = stem in ("v_mesh_status.png", "r_relay.png")
        label = "REMOVING" if is_mesh else ("DARK?" if brightness < 110 else "OK")
        icon  = "[REMOVING]" if is_mesh else ("[DARK]" if brightness < 110 else "[light]")
        print(f"  {stem:<35} {brightness:>10.1f}  {icon}")

        if not is_mesh:
            if brightness < 110:
                dark.append((stem, brightness))
            else:
                light.append((stem, brightness))

    print("\n" + "=" * 65)
    print(f"Summary: {len(light)} light, {len(dark)} possibly dark, {len(missing)} missing")

    if dark:
        print("\n⚠️  Possibly dark (brightness < 110):")
        for stem, b in dark:
            print(f"    {stem}  (brightness={b:.1f})")
    if missing:
        print("\n⚠️  Missing files (need to capture):")
        for stem in missing:
            print(f"    {stem}")

if __name__ == "__main__":
    main()
