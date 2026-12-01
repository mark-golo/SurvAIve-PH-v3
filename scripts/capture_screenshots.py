"""
SurvAIve PH - Automated Screenshot Capture
Captures all pages for the User Manual using Playwright.

Usage:
  1. Start the dev server: cd frontend && npm run dev
  2. Run: python scripts/capture_screenshots.py

Outputs:
  - User_Manual_Screenshots_Unannotated/  (plain light-mode captures)
  - User_Manual_Screenshots_Wireframe_low_fidelity/  (grayscale wireframe style)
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

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
BASE_URL = "http://localhost:5173"
PROJECT_ROOT = Path(__file__).parent.parent
UNANNOTATED_DIR = PROJECT_ROOT / "User_Manual_Screenshots_Unannotated"
WIREFRAME_DIR   = PROJECT_ROOT / "User_Manual_Screenshots_Wireframe_low_fidelity"

WIREFRAME_CSS = """
* { filter: grayscale(100%) !important; }
body, html { background: #f0f0f0 !important; }
[class*="bg-gradient"], [class*="bg-mesh"], canvas { background: #e0e0e0 !important; }
img:not([class*="icon"]):not([class*="logo"]) { opacity: 0.2 !important; }
"""

# Mobile viewport for victim/responder (mobile-first)
MOBILE_VP  = {"width": 390, "height": 844}
# Desktop viewport for admin/agency
DESKTOP_VP = {"width": 1440, "height": 900}

# ---------------------------------------------------------------------------
# Auth state builder
# ---------------------------------------------------------------------------
def make_auth_state(role: str, is_guest: bool = False) -> dict:
    if is_guest:
        return {
            "state": {
                "token": None,
                "user": {
                    "role": "victim", "name": "Anonymous Guest",
                    "mode": "guest", "barangay": "Del Carmen Poblacion",
                    "municipality": "Del Carmen"
                },
                "role": "victim", "isGuest": True, "scope": None
            },
            "version": 0
        }

    users = {
        "victim": {
            "id": "dev-victim-001", "role": "victim",
            "name": "Maria Santos", "contact_number": "09181234567",
            "barangay": "Del Carmen Poblacion", "municipality": "Del Carmen"
        },
        "responder": {
            "id": "dev-responder-001", "role": "responder",
            "name": "Juan dela Cruz", "team_id": "TEAM-01",
            "municipality": "Del Carmen", "zone": "Zone A"
        },
        "admin": {
            "id": "dev-admin-001", "role": "admin",
            "name": "DRRM Admin", "municipality": "Del Carmen",
            "province": "Surigao del Norte", "agency_type": None
        },
        "response_agency": {
            "id": "dev-agency-001", "role": "response_agency",
            "name": "MDRRMO Del Carmen", "agency_type": "MDRRMO",
            "municipality": "Del Carmen", "province": "Surigao del Norte"
        },
    }
    user = users[role]
    return {
        "state": {
            "token": "dev-bypass-token-" + role,
            "user": user,
            "role": role,
            "isGuest": False,
            "scope": {
                "municipality": user.get("municipality"),
                "province": user.get("province"),
                "agency_type": user.get("agency_type")
            }
        },
        "version": 0
    }

# ---------------------------------------------------------------------------
# Page definitions: (filename_stem, hash_path, notes)
# ---------------------------------------------------------------------------
STAFF_PAGES = [
    ("staff_login_form",  "/staff-login",  "Staff login form"),
]

UNAUTHENTICATED_PAGES = [
    ("v_landing",         "/",             "LandingAuth — entry gate"),
    ("v_profile_login",   "/login",        "ProfileLogin — OTP / Google OAuth"),
    ("v_guest_1",         "/guest",        "GuestChallenge — step 1"),
    ("v_signup_1",        "/signup",       "VictimSignup — step 1"),
]

VICTIM_PAGES = [
    ("v_home",            "/home",                   "HomeScreen — SOS button"),
    ("v_sos_center",      "/sos",                    "SOSCenter"),
    ("v_sos_form_top",    "/sos/new",                "SOSReport — new SOS form"),
    ("v_history",         "/sos/history",            "IncidentHistory"),
    ("v_tracking_list",   "/sos/tracking",           "ResponseTrackingList"),
    ("v_assistant",       "/assistant",              "VictimAssistant — AI chatbot"),
    ("v_map",             "/map",                    "LocalMap"),
    ("v_settings",        "/settings",               "VictimSettings"),
]

RESPONDER_PAGES = [
    ("r_home",            "/responder",              "ResponderHome"),
    ("r_queue",           "/responder/queue",        "VictimQueue"),
    ("r_history",         "/responder/queue/history","ResponderHistory"),
    ("r_map",             "/responder/map",          "FieldMap"),
    ("r_assistant",       "/responder/assistant",    "ResponderAssistant"),
    ("r_settings",        "/responder/settings",     "ResponderSettings"),
]

ADMIN_PAGES = [
    ("a_command_center",        "/admin",                         "CommandCenter"),
    ("a_victim_status",         "/admin/victims",                 "VictimTable"),
    ("a_constituents",          "/admin/constituents",            "ConstituentRegistry"),
    ("a_situational_awareness", "/admin/situational-awareness",   "SituationalAwareness"),
    ("a_policy",                "/admin/policy-intelligence",     "PolicyIntelligence"),
    ("a_responders_view",       "/admin/responders",              "RespondersView"),
    ("a_staff",                 "/admin/staff",                   "StaffManagement"),
    ("a_evac",                  "/admin/evacuation-centers",      "EvacuationCenters"),
    ("a_sitrep",                "/admin/sitrep",                  "SITREP"),
    ("a_emergency_report",      "/admin/emergency-report",        "EmergencyReport"),
    ("a_brgy_compare",          "/admin/barangays-comparison",    "BarangaysComparison"),
    ("a_credentials",           "/admin/credentials",             "LoginCredentials"),
    ("a_settings",              "/admin/settings",                "AdminSettings"),
    ("a_audit",                 "/admin/audit-logs",              "AuditLogs"),
    ("a_response_feedback",     "/admin/response-feedback",       "ResponseFeedback"),
    ("a_analytics",             "/admin/situational-awareness",   "Analytics overview"),
]

AGENCY_PAGES = [
    ("g_command_center",    "/agency",                   "AgencyCommandCenter"),
    ("g_victim_status",     "/agency/victims",           "AgencyVictimTable"),
    ("g_reports",           "/agency/reports",           "AgencyEmergencyReport"),
    ("g_analytics",         "/agency/analytics",         "AgencyAnalytics"),
    ("g_settings",          "/agency/settings",          "AgencySettings"),
    ("g_service_feedback",  "/agency/service-feedback",  "AgencyServiceFeedback"),
]

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
async def set_auth_state(page, role: str, is_guest: bool = False):
    state = make_auth_state(role, is_guest)
    state_json = json.dumps(state)
    await page.evaluate(f"() => localStorage.setItem('survAIve-auth', JSON.stringify({state_json}))")
    # Set light theme preference (actual localStorage keys from victimTheme.js)
    theme_keys = [
        "survAIve-victim-theme",
        "survAIve-resp-theme",
        "survAIve-admin-theme",
        "survAIve-agency-theme",
        "survAIve-superadmin-theme",
    ]
    for key in theme_keys:
        await page.evaluate(f"() => localStorage.setItem('{key}', 'light')")

async def capture_page(page, path: str, filename: str, out_dir: Path, wireframe: bool = False) -> bool:
    url = f"{BASE_URL}/#{path}" if path != "/" else BASE_URL
    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=12000)
        await page.wait_for_timeout(2000)
        if wireframe:
            await page.add_style_tag(content=WIREFRAME_CSS)
            await page.wait_for_timeout(400)
        out_path = out_dir / f"{filename}.png"
        await page.screenshot(path=str(out_path))
        return True
    except Exception as e:
        print(f"    ✗ {filename}: {e}")
        return False

async def capture_group(browser, role: str | None, pages: list, out_dir: Path,
                        wireframe: bool, viewport: dict, is_guest: bool = False):
    context = await browser.new_context(viewport=viewport)
    page = await context.new_page()

    # Seed localStorage before any navigation.
    # After set_auth_state(), force a full page reload so React/Zustand re-reads
    # the updated localStorage — hash-only navigations don't trigger a re-init.
    await page.goto(BASE_URL, wait_until="domcontentloaded", timeout=10000)
    if role:
        await set_auth_state(page, role, is_guest)
        await page.reload(wait_until="domcontentloaded", timeout=10000)
        await page.wait_for_timeout(1000)

    ok = fail = 0
    for item in pages:
        filename, path, *_ = item
        success = await capture_page(page, path, filename, out_dir, wireframe)
        if success:
            print(f"    ✓ {filename}.png")
            ok += 1
        else:
            fail += 1

    await context.close()
    return ok, fail

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
async def run(wireframe: bool):
    out_dir = WIREFRAME_DIR if wireframe else UNANNOTATED_DIR
    out_dir.mkdir(exist_ok=True)
    mode = "WIREFRAME" if wireframe else "UNANNOTATED"
    print(f"\n{'='*60}")
    print(f"  Capturing {mode} screenshots → {out_dir.name}")
    print(f"{'='*60}")

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        total_ok = total_fail = 0

        # Staff Login (desktop, no auth)
        print("\n[Staff Login]")
        o, f = await capture_group(browser, None, STAFF_PAGES, out_dir, wireframe, DESKTOP_VP)
        total_ok += o; total_fail += f

        # Unauthenticated victim pages (mobile, no auth)
        print("\n[Victim — Unauthenticated]")
        o, f = await capture_group(browser, None, UNAUTHENTICATED_PAGES, out_dir, wireframe, MOBILE_VP)
        total_ok += o; total_fail += f

        # Guest victim home
        print("\n[Victim — Guest]")
        o, f = await capture_group(browser, "victim", [("v_guest_home", "/home", "Guest home")],
                                   out_dir, wireframe, MOBILE_VP, is_guest=True)
        total_ok += o; total_fail += f

        # Authenticated victim pages
        print("\n[Victim — Authenticated]")
        o, f = await capture_group(browser, "victim", VICTIM_PAGES, out_dir, wireframe, MOBILE_VP)
        total_ok += o; total_fail += f

        # Responder pages
        print("\n[Responder]")
        o, f = await capture_group(browser, "responder", RESPONDER_PAGES, out_dir, wireframe, MOBILE_VP)
        total_ok += o; total_fail += f

        # Admin pages
        print("\n[Admin]")
        o, f = await capture_group(browser, "admin", ADMIN_PAGES, out_dir, wireframe, DESKTOP_VP)
        total_ok += o; total_fail += f

        # Agency pages
        print("\n[Response Agency]")
        o, f = await capture_group(browser, "response_agency", AGENCY_PAGES, out_dir, wireframe, DESKTOP_VP)
        total_ok += o; total_fail += f

        await browser.close()

    print(f"\n✅ {mode} done: {total_ok} captured, {total_fail} failed")
    return total_fail

async def main():
    # Ensure output dirs exist
    UNANNOTATED_DIR.mkdir(exist_ok=True)
    WIREFRAME_DIR.mkdir(exist_ok=True)

    fails = 0
    fails += await run(wireframe=False)
    fails += await run(wireframe=True)

    if fails:
        print(f"\n⚠️  {fails} screenshot(s) failed — check that the dev server is running at {BASE_URL}")
    else:
        print("\n🎉 All screenshots captured successfully!")
    print(f"\nOutput folders:")
    print(f"  {UNANNOTATED_DIR}")
    print(f"  {WIREFRAME_DIR}")

if __name__ == "__main__":
    asyncio.run(main())
