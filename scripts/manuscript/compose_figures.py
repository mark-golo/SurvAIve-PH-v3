"""Utility: stitch User_Manual_Screenshots into multi-panel composites."""

import os
from PIL import Image

_HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(_HERE))
SHOTS = os.path.join(ROOT, "User_Manual_Screenshots")
OUT_DIR = os.path.join(_HERE, "composites")


def compose(names, out_name, target_h=580, gap=12):
    """Create a horizontal composite from named screenshots.

    names   – list of base names (without .png) from User_Manual_Screenshots/
    out_name – output filename (without path), e.g. "fig08.png"
    Returns absolute path of saved composite, or None on failure.
    """
    os.makedirs(OUT_DIR, exist_ok=True)
    panels = []
    for name in names:
        p = os.path.join(SHOTS, f"{name}.png")
        if not os.path.exists(p):
            print(f"  WARN compose: {name}.png missing, skipping panel")
            continue
        img = Image.open(p).convert("RGB")
        w, h = img.size
        scale = target_h / h
        panels.append(img.resize((max(1, int(w * scale)), target_h), Image.LANCZOS))

    if not panels:
        print(f"  ERROR compose: no panels found for {out_name}")
        return None

    total_w = sum(p.width for p in panels) + gap * (len(panels) - 1)
    out = Image.new("RGB", (total_w, target_h), (255, 255, 255))
    x = 0
    for panel in panels:
        out.paste(panel, (x, 0))
        x += panel.width + gap

    out_path = os.path.join(OUT_DIR, out_name)
    out.save(out_path, "PNG")
    print(f"  → {out_name}  ({len(panels)} panels, {total_w}×{target_h})")
    return out_path


# Map of manuscript figure number → screenshot names
FIGURE_PANELS = {
    8:  ["s_landing", "v_login", "v_signup_1", "v_guest_1"],
    9:  ["v_home", "v_home_lower", "v_sos_center", "v_guest_home"],
    10: ["v_sos_form", "v_sos_sent"],
    11: ["v_tracking_detail", "v_tracking_timeline", "v_history"],
    12: ["v_feedback_form", "v_feedback_done"],
    13: ["v_map", "v_map_finder", "v_map_route", "v_settings_qr"],
    14: ["cm_dashboard", "cm_evacuees", "cm_welfare", "cm_settings"],
    15: ["s_staff_roles", "r_home", "r_queue", "r_detail"],
    16: ["r_detail_actions", "r_qr_scanner", "r_history"],
    17: ["a_command_center"],
    18: ["g_command_center"],
    19: ["a_victims"],
    20: ["g_victims"],
    21: ["a_rescue_updates", "a_rescue_assign"],
    22: ["a_constituents"],
    23: ["a_evac_overview"],
    24: ["a_evac_ai"],
    25: ["a_evac_occupancy", "a_evac_arrival"],
    26: ["a_brgy_compare"],
    27: ["a_sitrep"],
    28: ["a_sa_zones"],
    29: ["a_policy"],
    30: ["a_policy_brief"],
    31: ["a_response_feedback"],
    32: ["a_audit"],
}


def compose_all():
    """Compose all UI figures and return {fig_num: out_path}."""
    result = {}
    for num, names in FIGURE_PANELS.items():
        path = compose(names, f"fig{num:02d}.png")
        if path:
            result[num] = path
    return result


if __name__ == "__main__":
    paths = compose_all()
    print(f"\nComposed {len(paths)} figures into {OUT_DIR}")
