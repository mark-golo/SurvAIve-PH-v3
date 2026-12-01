"""
SurvAIve PH - Wireframe Screenshot Generator
Generates proper low-fidelity wireframe-style images for all 98 screenshots.

Phase 1: Playwright DOM analysis + Pillow drawing (42 navigable routes).
         Each page is loaded with correct auth, DOM elements are collected,
         and clean wireframe shapes are drawn with Pillow on a white canvas.
Phase 2: Pillow fallback for pre-captured extra screenshots (56 dialog/detail states).

Usage:
  python scripts/generate_wireframes.py

Output: User_Manual_Screenshots_Wireframe_low_fidelity/
"""
import asyncio
import json
import sys
from pathlib import Path

try:
    from playwright.async_api import async_playwright
except ImportError:
    print("ERROR: playwright not installed. Run: pip install playwright && playwright install chromium")
    sys.exit(1)

try:
    from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
except ImportError:
    print("ERROR: Pillow not installed. Run: pip install pillow")
    sys.exit(1)

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
BASE_URL     = "http://localhost:5173"
PROJECT_ROOT = Path(__file__).parent.parent
UNANN_DIR    = PROJECT_ROOT / "User_Manual_Screenshots_Unannotated"
WIRE_DIR     = PROJECT_ROOT / "User_Manual_Screenshots_Wireframe_low_fidelity"

MOBILE_VP    = {"width": 390,  "height": 844}
DESKTOP_VP   = {"width": 1440, "height": 900}

# Wireframe color palette (reference-matched)
WF_PAGE_BG   = (240, 242, 245)
WF_CARD_BG   = (255, 255, 255)
WF_BORDER    = (216, 221, 230)
WF_TEXT      = (208, 212, 222)
WF_HEADING   = (184, 192, 208)
WF_IMAGE_BG  = (228, 232, 240)
WF_AVATAR_BG = (221, 225, 236)
WF_BUTTON    = (200, 205, 216)
WF_INPUT_BG  = (248, 249, 251)
WF_ICON      = (192, 200, 216)

# ---------------------------------------------------------------------------
# Auth state builder (identical to capture_screenshots.py)
# ---------------------------------------------------------------------------
def make_auth_state(role: str, is_guest: bool = False) -> dict:
    if is_guest:
        return {"state": {"token": None,
                          "user": {"role": "victim", "name": "Anonymous Guest",
                                   "mode": "guest", "barangay": "Del Carmen Poblacion",
                                   "municipality": "Del Carmen"},
                          "role": "victim", "isGuest": True, "scope": None},
                "version": 0}
    users = {
        "victim":          {"id": "dev-victim-001",    "role": "victim",
                            "name": "Maria Santos",    "contact_number": "09181234567",
                            "barangay": "Del Carmen Poblacion", "municipality": "Del Carmen"},
        "responder":       {"id": "dev-responder-001", "role": "responder",
                            "name": "Juan dela Cruz",  "team_id": "TEAM-01",
                            "municipality": "Del Carmen", "zone": "Zone A"},
        "admin":           {"id": "dev-admin-001",     "role": "admin",
                            "name": "DRRM Admin",      "municipality": "Del Carmen",
                            "province": "Surigao del Norte", "agency_type": None},
        "response_agency": {"id": "dev-agency-001",    "role": "response_agency",
                            "name": "MDRRMO Del Carmen", "agency_type": "MDRRMO",
                            "municipality": "Del Carmen", "province": "Surigao del Norte"},
    }
    u = users[role]
    return {"state": {"token": "dev-bypass-token-" + role, "user": u, "role": role,
                      "isGuest": False,
                      "scope": {"municipality": u.get("municipality"),
                                "province": u.get("province"),
                                "agency_type": u.get("agency_type")}},
            "version": 0}

async def set_auth_state(page, role: str | None, is_guest: bool = False,
                         dark_landing: bool = False):
    if role:
        s = json.dumps(make_auth_state(role, is_guest))
        await page.evaluate(f"() => localStorage.setItem('survAIve-auth', JSON.stringify({s}))")
    theme_map = {
        "survAIve-victim-theme":     "dark" if dark_landing else "light",
        "survAIve-resp-theme":       "light",
        "survAIve-admin-theme":      "light",
        "survAIve-agency-theme":     "light",
        "survAIve-superadmin-theme": "light",
    }
    for k, v in theme_map.items():
        await page.evaluate(f"() => localStorage.setItem('{k}', '{v}')")

# ---------------------------------------------------------------------------
# Page definitions
# ---------------------------------------------------------------------------
STAFF_PAGES = [("staff_login_form", "/staff-login", DESKTOP_VP)]

UNAUTH_PAGES = [
    ("v_landing",       "/",       MOBILE_VP),
    ("v_profile_login", "/login",  MOBILE_VP),
    ("v_guest_1",       "/guest",  MOBILE_VP),
    ("v_signup_1",      "/signup", MOBILE_VP),
]

VICTIM_PAGES = [
    ("v_home",          "/home",           MOBILE_VP),
    ("v_sos_center",    "/sos",            MOBILE_VP),
    ("v_sos_form_top",  "/sos/new",        MOBILE_VP),
    ("v_history",       "/sos/history",    MOBILE_VP),
    ("v_tracking_list", "/sos/tracking",   MOBILE_VP),
    ("v_assistant",     "/assistant",      MOBILE_VP),
    ("v_map",           "/map",            MOBILE_VP),
    ("v_settings",      "/settings",       MOBILE_VP),
    ("v_feedback",      "/feedback",       MOBILE_VP),
    ("v_feedback_list", "/feedback/list",  MOBILE_VP),
    ("v_mesh_status",   "/mesh",           MOBILE_VP),
]

RESPONDER_PAGES = [
    ("r_home",      "/responder",               MOBILE_VP),
    ("r_queue",     "/responder/queue",          MOBILE_VP),
    ("r_history",   "/responder/queue/history",  MOBILE_VP),
    ("r_map",       "/responder/map",            MOBILE_VP),
    ("r_assistant", "/responder/assistant",      MOBILE_VP),
    ("r_settings",  "/responder/settings",       MOBILE_VP),
]

ADMIN_PAGES = [
    ("a_command_center",        "/admin",                           DESKTOP_VP),
    ("a_victim_status",         "/admin/victims",                   DESKTOP_VP),
    ("a_constituents",          "/admin/constituents",              DESKTOP_VP),
    ("a_situational_awareness", "/admin/situational-awareness",     DESKTOP_VP),
    ("a_policy",                "/admin/policy-intelligence",       DESKTOP_VP),
    ("a_responders_view",       "/admin/responders",                DESKTOP_VP),
    ("a_staff",                 "/admin/staff",                     DESKTOP_VP),
    ("a_evac",                  "/admin/evacuation-centers",        DESKTOP_VP),
    ("a_sitrep",                "/admin/sitrep",                    DESKTOP_VP),
    ("a_emergency_report",      "/admin/emergency-report",          DESKTOP_VP),
    ("a_brgy_compare",          "/admin/barangays-comparison",      DESKTOP_VP),
    ("a_credentials",           "/admin/credentials",              DESKTOP_VP),
    ("a_settings",              "/admin/settings",                  DESKTOP_VP),
    ("a_audit",                 "/admin/audit-logs",                DESKTOP_VP),
    ("a_response_feedback",     "/admin/response-feedback",        DESKTOP_VP),
    ("a_analytics",             "/admin/situational-awareness",     DESKTOP_VP),
]

AGENCY_PAGES = [
    ("g_command_center",   "/agency",                   DESKTOP_VP),
    ("g_victim_status",    "/agency/victims",           DESKTOP_VP),
    ("g_reports",          "/agency/reports",           DESKTOP_VP),
    ("g_analytics",        "/agency/analytics",         DESKTOP_VP),
    ("g_settings",         "/agency/settings",          DESKTOP_VP),
    ("g_service_feedback", "/agency/service-feedback",  DESKTOP_VP),
]

ALL_PHASE1_STEMS = set(
    [s for s, *_ in STAFF_PAGES]
    + [s for s, *_ in UNAUTH_PAGES]
    + ["v_guest_home"]
    + [s for s, *_ in VICTIM_PAGES]
    + [s for s, *_ in RESPONDER_PAGES]
    + [s for s, *_ in ADMIN_PAGES]
    + [s for s, *_ in AGENCY_PAGES]
)

# ---------------------------------------------------------------------------
# JavaScript: DOM element collector (SVG-safe, improved visibility check)
# ---------------------------------------------------------------------------
JS_COLLECT = r"""() => {
    const els = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    function elCls(el) {
        return el.getAttribute('class') || '';
    }

    function isCircle(el) {
        const s = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const br = s.borderRadius || '';
        return (br === '50%' || /^50/.test(br))
               && r.width > 0 && Math.abs(r.width - r.height) < r.width * 0.3;
    }

    function elType(el) {
        const tag = el.tagName.toLowerCase();
        const role = (el.getAttribute('role') || '').toLowerCase();
        const c = elCls(el);

        if (tag === 'img' || tag === 'picture') return isCircle(el) ? 'avatar' : 'image';
        if (tag === 'button' || role === 'button' || role === 'tab') return 'button';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'input';
        if (['h1','h2','h3','h4','h5','h6'].includes(tag)) return 'heading';
        if (['p','a','label','td','th','small','li'].includes(tag)) return 'text';
        if (tag === 'span' || tag === 'strong' || tag === 'em') return 'text';
        if (tag === 'nav' || tag === 'header' || tag === 'footer') return 'nav';
        if (/bottom-nav|navbar|sidebar|app-bar/i.test(c)) return 'nav';
        if (tag === 'svg') return 'icon';

        const style = window.getComputedStyle(el);
        const bg = style.backgroundColor;
        const hasBg = bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)';
        if (hasBg) {
            const r = el.getBoundingClientRect();
            if (r.width * r.height > 400) {
                if (isCircle(el) && r.width < 80) return 'avatar';
                return 'container';
            }
        }
        return null;
    }

    function isVisible(el) {
        const r = el.getBoundingClientRect();
        const s = window.getComputedStyle(el);
        return r.width > 2 && r.height > 2
            && r.right > 0 && r.bottom > 0
            && s.display !== 'none'
            && s.visibility !== 'hidden'
            && parseFloat(s.opacity || '1') > 0.05;
    }

    const all = Array.from(document.querySelectorAll('*'));
    for (const el of all) {
        if (!isVisible(el)) continue;
        const r = el.getBoundingClientRect();
        const t = elType(el);
        if (!t) continue;
        if ((t === 'text' || t === 'heading') && r.width < 4) continue;
        if (t === 'container' && (r.width < 10 || r.height < 10)) continue;
        els.push({ type: t,
                   x: Math.round(r.left), y: Math.round(r.top),
                   w: Math.round(r.width), h: Math.round(r.height) });
    }
    return els;
}"""

# ---------------------------------------------------------------------------
# Pillow wireframe drawing helpers
# ---------------------------------------------------------------------------
def _rounded_rect(draw, xy, radius=8, fill=None, outline=None, width=1):
    try:
        draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)
    except AttributeError:
        draw.rectangle(xy, fill=fill, outline=outline, width=width)

def _mountain_icon(draw, x, y, w, h, color):
    if w < 20 or h < 16:
        return
    cx = x + w // 2
    base_y = y + h - h // 5
    peak1  = (cx, y + h // 5)
    left1  = (x + w // 10, base_y)
    right1 = (x + w - w // 10, base_y)
    draw.polygon([peak1, left1, right1], fill=color)
    peak2  = (x + w // 4, y + h * 2 // 5)
    left2  = (x + w // 10, base_y)
    right2 = (cx, base_y)
    lighter = tuple(min(c + 20, 255) for c in color)
    draw.polygon([peak2, left2, right2], fill=lighter)
    r  = max(3, w // 10)
    sx = x + w * 3 // 4
    sy = y + h // 5 + r + 2
    draw.ellipse([sx-r, sy-r, sx+r, sy+r], fill=color)

def _person_icon(draw, x, y, w, h, color):
    if w < 12:
        return
    cx   = x + w // 2
    hr   = max(2, w // 7)
    hcy  = y + h // 4
    draw.ellipse([cx-hr, hcy-hr, cx+hr, hcy+hr], fill=color)
    bw   = max(2, w // 4)
    draw.ellipse([cx-bw, hcy+hr+2, cx+bw, y+h-h//6], fill=color)

def draw_wireframe_elements(elements: list, vw: int, vh: int) -> Image.Image:
    img  = Image.new("RGB", (vw, vh), WF_PAGE_BG)
    draw = ImageDraw.Draw(img, "RGBA")

    order_map = {"container": 0, "nav": 1, "image": 2, "avatar": 2,
                 "input": 3, "heading": 4, "text": 4, "button": 5, "icon": 6}
    sorted_els = sorted(elements, key=lambda e: order_map.get(e["type"], 5))

    for el in sorted_els:
        t  = el["type"]
        ex = el["x"]; ey = el["y"]
        ew = el["w"]; eh = el["h"]
        if ex + ew <= 0 or ey + eh <= 0 or ex >= vw or ey >= vh:
            continue
        x2, y2 = ex + ew, ey + eh

        if t == "container":
            _rounded_rect(draw, [ex, ey, x2, y2], radius=10,
                          fill=WF_CARD_BG, outline=WF_BORDER, width=1)

        elif t == "nav":
            draw.rectangle([ex, ey, x2, y2], fill=WF_CARD_BG)
            draw.line([ex, ey,   x2, ey],   fill=WF_BORDER, width=1)
            draw.line([ex, y2-1, x2, y2-1], fill=WF_BORDER, width=1)

        elif t == "heading":
            bar_h = max(10, min(eh, 20))
            by = ey + (eh - bar_h) // 2
            _rounded_rect(draw, [ex, by, x2, by + bar_h], radius=4, fill=WF_HEADING)

        elif t == "text":
            line_h = 10; gap = 5; rem = eh; cy = ey
            while rem > 0 and cy < ey + eh:
                bar_h = min(line_h, rem)
                if bar_h < 4:
                    break
                bar_x2 = max(ex + 4, x2 - 20)
                _rounded_rect(draw, [ex, cy, bar_x2, cy + bar_h], radius=3, fill=WF_TEXT)
                cy += bar_h + gap; rem -= bar_h + gap

        elif t == "image":
            _rounded_rect(draw, [ex, ey, x2, y2], radius=8,
                          fill=WF_IMAGE_BG, outline=WF_BORDER, width=1)
            mc = tuple(max(0, c - 30) for c in WF_IMAGE_BG)
            _mountain_icon(draw, ex, ey, ew, eh, mc)

        elif t == "avatar":
            draw.ellipse([ex, ey, x2, y2], fill=WF_AVATAR_BG)
            pc = tuple(max(0, c - 25) for c in WF_AVATAR_BG)
            _person_icon(draw, ex, ey, ew, eh, pc)

        elif t == "button":
            _rounded_rect(draw, [ex, ey, x2, y2], radius=min(eh // 2, 20),
                          fill=None, outline=WF_BUTTON, width=2)

        elif t == "input":
            _rounded_rect(draw, [ex, ey, x2, y2], radius=8,
                          fill=WF_INPUT_BG, outline=WF_TEXT, width=1)

        elif t == "icon":
            pad = max(2, min(ew, eh) // 5)
            _rounded_rect(draw, [ex+pad, ey+pad, x2-pad, y2-pad],
                          radius=3, fill=WF_ICON)

    return img

# ---------------------------------------------------------------------------
# Pillow fallback: convert existing screenshot to wireframe-style
# (Used for extra screenshots like dialog states, QR flows, detail views)
# ---------------------------------------------------------------------------
def apply_wireframe_fallback(src: Path, dest: Path) -> bool:
    try:
        img = Image.open(src).convert("RGB")
    except Exception as e:
        print(f"    ✗ fallback failed for {src.name}: {e}")
        return False

    w, h = img.size
    # 1. Full desaturation
    gray = ImageEnhance.Color(img).enhance(0).convert("L")
    # 2. Very heavy brightening to wash toward white
    bright = ImageEnhance.Brightness(gray.convert("RGB")).enhance(1.8)
    # 3. Low contrast — reduce dark edges to light gray
    soft = ImageEnhance.Contrast(bright).enhance(0.35)
    # 4. Blend 60% original soft + 40% white to push to wireframe palette
    white = Image.new("RGB", (w, h), (255, 255, 255))
    result = Image.blend(soft, white, alpha=0.4)
    # 5. Apply smooth filter
    result = result.filter(ImageFilter.SMOOTH_MORE)
    result.save(str(dest))
    return True

# ---------------------------------------------------------------------------
# Phase 1: Playwright DOM analysis for all navigable pages
# ---------------------------------------------------------------------------
async def capture_and_draw(page, url: str, viewport: dict,
                           stem: str) -> bool:
    """Navigate, collect DOM elements, draw wireframe. Returns True on success."""
    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=12000)
        await page.wait_for_timeout(3000)  # allow React/data to render
        elements = await page.evaluate(JS_COLLECT)
    except Exception as e:
        print(f"    ⚠  DOM capture failed for {stem}: {e}")
        return False

    if len(elements) < 5:
        print(f"    ⚠  Too few elements ({len(elements)}) for {stem} — will use fallback")
        return False

    wf = draw_wireframe_elements(elements, viewport["width"], viewport["height"])
    wf.save(str(WIRE_DIR / f"{stem}.png"))
    print(f"    ✓ {stem}.png  ({len(elements)} elements)")
    return True


async def run_phase1() -> set:
    """Run DOM analysis for all navigable routes. Returns set of stems completed."""
    done = set()

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)

        # ---- Helpers ----
        async def group(role, pages, viewport, is_guest=False, dark_landing=False):
            ctx = await browser.new_context(viewport=viewport)
            pg  = await ctx.new_page()
            # Seed auth in localStorage, then RELOAD so Zustand re-reads it
            await pg.goto(BASE_URL, wait_until="domcontentloaded", timeout=10000)
            await set_auth_state(pg, role, is_guest, dark_landing=dark_landing)
            if role or is_guest:
                await pg.reload(wait_until="domcontentloaded", timeout=10000)
                await pg.wait_for_timeout(1000)
            for item in pages:
                stem, path, vp = item
                url = f"{BASE_URL}/#{path}" if path != "/" else BASE_URL
                ok  = await capture_and_draw(pg, url, vp, stem)
                if ok:
                    done.add(stem)
            await ctx.close()

        print("\n[Phase 1] Staff Login")
        await group(None, STAFF_PAGES, DESKTOP_VP)

        print("\n[Phase 1] Victim — Unauthenticated (dark theme for landing/login)")
        await group(None, UNAUTH_PAGES, MOBILE_VP, dark_landing=True)

        print("\n[Phase 1] Victim — Guest")
        await group("victim", [("v_guest_home", "/home", MOBILE_VP)], MOBILE_VP, is_guest=True)

        print("\n[Phase 1] Victim — Authenticated")
        await group("victim", VICTIM_PAGES, MOBILE_VP)

        print("\n[Phase 1] Responder")
        await group("responder", RESPONDER_PAGES, MOBILE_VP)

        print("\n[Phase 1] Admin")
        await group("admin", ADMIN_PAGES, DESKTOP_VP)

        print("\n[Phase 1] Response Agency")
        await group("response_agency", AGENCY_PAGES, DESKTOP_VP)

        await browser.close()

    print(f"\n  Phase 1 complete: {len(done)} wireframes drawn from DOM")
    return done


# ---------------------------------------------------------------------------
# Phase 2: Pillow fallback for extra screenshots not covered by Phase 1
# ---------------------------------------------------------------------------
def run_phase2(phase1_done: set) -> int:
    if not UNANN_DIR.exists():
        print("  ⚠  Unannotated dir not found — skipping Phase 2")
        return 0

    extra = [p for p in sorted(UNANN_DIR.glob("*.png"))
             if p.stem not in phase1_done]

    if not extra:
        print("  No extra screenshots for Phase 2")
        return 0

    ok = fail = 0
    print(f"\n[Phase 2] Pillow fallback for {len(extra)} extra screenshots")
    for src in extra:
        dest = WIRE_DIR / src.name
        if apply_wireframe_fallback(src, dest):
            print(f"    ✓ {src.name}")
            ok += 1
        else:
            fail += 1

    print(f"\n  Phase 2 complete: {ok} done, {fail} failed")
    return ok


# ---------------------------------------------------------------------------
# Phase 1 fallback: if a Phase 1 stem has no file (DOM returned <5 elements),
# apply Pillow fallback using the matching unannotated screenshot.
# ---------------------------------------------------------------------------
def run_phase1_fallbacks(phase1_done: set) -> int:
    missing = ALL_PHASE1_STEMS - phase1_done
    if not missing:
        return 0
    ok = 0
    print(f"\n[Phase 1 Fallback] Pillow fallback for {len(missing)} pages that failed DOM capture")
    for stem in sorted(missing):
        src = UNANN_DIR / f"{stem}.png"
        if not src.exists():
            print(f"    ⚠  {stem}.png not found in unannotated dir")
            continue
        dest = WIRE_DIR / f"{stem}.png"
        if apply_wireframe_fallback(src, dest):
            print(f"    ✓ {stem}.png  (fallback)")
            ok += 1
    return ok


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
async def main():
    WIRE_DIR.mkdir(exist_ok=True)
    print("=" * 60)
    print("  SurvAIve PH — Wireframe Generator")
    print("=" * 60)

    phase1_done  = await run_phase1()
    fallback_ok  = run_phase1_fallbacks(phase1_done)
    phase2_ok    = run_phase2(phase1_done)

    total = len(phase1_done) + fallback_ok + phase2_ok
    print(f"\n{'='*60}")
    print(f"  ✅ Done: {total} wireframe PNGs → {WIRE_DIR.name}/")
    print(f"{'='*60}")


if __name__ == "__main__":
    asyncio.run(main())
