"""
SurvAIve PH - Extra Screenshot Capture
Re-captures the 24 extra screenshots (dialog states, scroll positions, sub-views)
in LIGHT THEME that are in image_mapping.json but not in the 42-route main pipeline.

Usage:
  1. Start the dev server: cd frontend && npm run dev
  2. Run: python scripts/capture_extra_screenshots.py

All 24 extra screenshots were confirmed dark-themed (brightness 19-73).
This script re-captures them with explicit light theme set in localStorage.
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

BASE_URL     = "http://localhost:5173"
PROJECT_ROOT = Path(__file__).parent.parent
OUT_DIR      = PROJECT_ROOT / "User_Manual_Screenshots_Unannotated"

MOBILE_VP  = {"width": 390,  "height": 844}
DESKTOP_VP = {"width": 1440, "height": 900}

# ── Auth helpers (copied from capture_screenshots.py) ─────────────────────────

def make_auth_state(role: str, is_guest: bool = False) -> dict:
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
    }
    user = users[role]
    return {
        "state": {
            "token": "dev-bypass-token-" + role,
            "user": user, "role": role, "isGuest": False,
            "scope": {
                "municipality": user.get("municipality"),
                "province": user.get("province"),
                "agency_type": user.get("agency_type"),
            }
        },
        "version": 0
    }

async def setup_page(page, role: str):
    """Inject light theme + auth, then reload so Zustand re-reads localStorage."""
    state_json = json.dumps(make_auth_state(role))
    await page.evaluate(f"() => localStorage.setItem('survAIve-auth', JSON.stringify({state_json}))")
    for key in ["survAIve-victim-theme", "survAIve-resp-theme", "survAIve-admin-theme",
                "survAIve-agency-theme", "survAIve-superadmin-theme"]:
        await page.evaluate(f"() => localStorage.setItem('{key}', 'light')")
    await page.reload(wait_until="domcontentloaded", timeout=12000)
    await page.wait_for_timeout(1000)

async def goto(page, path: str):
    url = f"{BASE_URL}/#{path}"
    await page.goto(url, wait_until="domcontentloaded", timeout=12000)
    await page.wait_for_timeout(2500)

async def shot(page, stem: str):
    out = OUT_DIR / f"{stem}.png"
    await page.screenshot(path=str(out))
    print(f"  + {stem}.png")

async def try_click(page, selector: str, timeout: int = 3000):
    """Click element, return True on success, False if not found."""
    try:
        el = page.locator(selector).first
        await el.wait_for(state="visible", timeout=timeout)
        await el.click()
        await page.wait_for_timeout(1200)
        return True
    except Exception as e:
        print(f"    (skip click '{selector}': {e})")
        return False

async def scroll_to_bottom(page):
    await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    await page.wait_for_timeout(600)

async def scroll_to(page, y: int):
    await page.evaluate(f"window.scrollTo(0, {y})")
    await page.wait_for_timeout(600)

# ── Capture groups ─────────────────────────────────────────────────────────────

async def capture_victim(browser):
    print("\n[Victim — extra screenshots]")
    context = await browser.new_context(viewport=MOBILE_VP)
    page = await context.new_page()

    await page.goto(BASE_URL, wait_until="domcontentloaded", timeout=12000)
    await setup_page(page, "victim")

    # v_sos_notes.png — SOS report form scrolled to bottom
    await goto(page, "/sos/new")
    await scroll_to_bottom(page)
    await shot(page, "v_sos_notes")

    # v_tracking_responder.png — tracking list, click first item if exists
    await goto(page, "/sos/tracking")
    # Try clicking the first rescue card
    clicked = await try_click(page, "[class*='cursor-pointer']:not(nav *), [role='button']:not(nav *)")
    await shot(page, "v_tracking_responder")

    # v_tracking_completed.png — tracking in completed state (or scroll down on list)
    if not clicked:
        # Navigate to incident history to show completed items
        await goto(page, "/sos/history")
        await shot(page, "v_tracking_completed")
    else:
        await scroll_to(page, 400)
        await shot(page, "v_tracking_completed")

    await context.close()

async def capture_responder(browser):
    print("\n[Responder — extra screenshots]")
    context = await browser.new_context(viewport=MOBILE_VP)
    page = await context.new_page()

    await page.goto(BASE_URL, wait_until="domcontentloaded", timeout=12000)
    await setup_page(page, "responder")

    # r_home_lower.png — responder home scrolled down
    await goto(page, "/responder")
    await scroll_to_bottom(page)
    await shot(page, "r_home_lower")

    # r_qr_scan.png — QR scanner overlay on responder home
    await goto(page, "/responder")
    await scroll_to_bottom(page)
    # Try clicking "Scan Evacuee QR" card
    clicked = await try_click(page, "text=Scan Evacuee QR")
    if not clicked:
        # Try the GlassCard that opens QR scanner
        await try_click(page, "[class*='cursor-pointer']:has(text='Scan')")
    await shot(page, "r_qr_scan")
    # Close any overlay before next capture
    await try_click(page, "button[class*='text-white']")

    # r_detail* — navigate to queue, click first rescue card (PriorityCard)
    await goto(page, "/responder/queue")
    try:
        # PriorityCard renders as: div.glass.cursor-pointer with border-l-4
        card = page.locator("div[class*='cursor-pointer'][class*='glass']").first
        await card.wait_for(state="visible", timeout=4000)
        await card.click()
        await page.wait_for_timeout(2000)
    except Exception:
        # No rescue in queue — navigate to detail with a placeholder ID
        await page.goto(f"{BASE_URL}/#/responder/rescue/placeholder-rescue-id",
                       wait_until="domcontentloaded", timeout=12000)
        await page.wait_for_timeout(2000)

    await shot(page, "r_detail")

    # r_detail_enroute.png — scroll to rescue status section
    await scroll_to(page, 300)
    await shot(page, "r_detail_enroute")

    # r_detail_notes.png — scroll further down to field notes
    await scroll_to(page, 700)
    await shot(page, "r_detail_notes")

    # r_detail_rescued.png — scroll to outcome section
    await scroll_to_bottom(page)
    await shot(page, "r_detail_rescued")

    await context.close()

async def capture_admin(browser):
    print("\n[Admin — extra screenshots]")
    context = await browser.new_context(viewport=DESKTOP_VP)
    page = await context.new_page()

    await page.goto(BASE_URL, wait_until="domcontentloaded", timeout=12000)
    await setup_page(page, "admin")

    # ── Evacuation Centers ───────────────────────────────────────────────────

    # a_evac_overview.png — overview tab (default tab when page loads)
    await goto(page, "/admin/evacuation-centers")
    # Ensure Overview tab is active
    await try_click(page, "button:has-text('Overview')")
    await shot(page, "a_evac_overview")

    # a_evac_assessment.png — safety assessment tab
    await try_click(page, "button:has-text('Safety Assessment')")
    await shot(page, "a_evac_assessment")

    # a_evac_occupancy.png — occupancy & resources tab
    await try_click(page, "button:has-text('Occupancy')")
    await shot(page, "a_evac_occupancy")

    # a_evac_qr.png — click "Evacuees Arrived" to open arrival QR form
    await try_click(page, "text=Evacuees Arrived")
    await page.wait_for_timeout(1000)
    await shot(page, "a_evac_qr")

    # a_evac_qr_dup.png — close arrival form, re-open it (simulate duplicate state)
    # We can't easily trigger a duplicate scan without real data,
    # so we capture the same arrived form but scrolled to show any error state
    await try_click(page, "text=Evacuees Arrived")  # toggle off
    await page.wait_for_timeout(500)
    await try_click(page, "text=Evacuees Arrived")  # toggle on again
    await scroll_to(page, 400)
    await shot(page, "a_evac_qr_dup")

    # a_evac_departure_form.png — click "Evacuees Departed"
    await try_click(page, "text=Evacuees Arrived")  # close arrived first
    await page.wait_for_timeout(500)
    await try_click(page, "text=Evacuees Departed")
    await page.wait_for_timeout(1000)
    await shot(page, "a_evac_departure_form")

    # a_evac_form.png — evacuation center add/edit form (Evacuation Centers tab)
    await goto(page, "/admin/evacuation-centers")
    await try_click(page, "button:has-text('Evacuation Centers')")
    await page.wait_for_timeout(1000)
    # Click "Add Center" button to open the form
    await try_click(page, "button:has-text('Add Center')")
    await shot(page, "a_evac_form")

    # ── Rescue Updates (RespondersView) ──────────────────────────────────────

    # a_rescue_updates.png — /admin/responders, click first rescue item
    await goto(page, "/admin/responders")
    await try_click(page, "[class*='cursor-pointer']:not(nav *), tr[class*='cursor']")
    await shot(page, "a_rescue_updates")

    # ── Policy Intelligence ───────────────────────────────────────────────────

    # a_policy_brief.png — click "Generate Policy Brief"
    await goto(page, "/admin/policy-intelligence")
    await try_click(page, "button:has-text('Generate')")
    await page.wait_for_timeout(1500)
    await shot(page, "a_policy_brief")

    # ── Staff Management ──────────────────────────────────────────────────────

    await goto(page, "/admin/staff")

    # a_staff_admins_tab.png — default view (Admins tab)
    await shot(page, "a_staff_admins_tab")

    # a_staff_add_admin.png — click + Add on Admins tab
    await try_click(page, "button:has-text('Add')")
    await shot(page, "a_staff_add_admin")

    # a_staff_add_agency.png — Agencies tab → Add
    await goto(page, "/admin/staff")
    await try_click(page, "button:has-text('Agencies')")
    await try_click(page, "button:has-text('Add')")
    await shot(page, "a_staff_add_agency")

    # a_staff_responders.png — Responders tab
    await goto(page, "/admin/staff")
    await try_click(page, "button:has-text('Responders')")
    await shot(page, "a_staff_responders")

    # ── Admin Settings ────────────────────────────────────────────────────────

    await goto(page, "/admin/settings")

    # a_settings_alerts.png — Emergency Alerts accordion (defaultOpen)
    # Scroll to Emergency Alerts section
    await try_click(page, "text=Emergency Alerts")
    await shot(page, "a_settings_alerts")

    # a_test_alert.png — click "Alert Controls" RowAccordion to expand, then click Test
    await try_click(page, "button:has-text('Alert Controls')")
    await page.wait_for_timeout(500)
    # Click the Test button (gradient red button)
    await try_click(page, "button:has-text('Test')")
    await page.wait_for_timeout(1500)  # wait for alert animation
    await shot(page, "a_test_alert")

    await context.close()

# ── Main ───────────────────────────────────────────────────────────────────────

async def main():
    OUT_DIR.mkdir(exist_ok=True)
    print(f"Capturing extra screenshots to: {OUT_DIR.name}")
    print("All captures use explicit light theme via localStorage.\n")

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)

        await capture_victim(browser)
        await capture_responder(browser)
        await capture_admin(browser)

        await browser.close()

    print("\nDone. Run annotate_screenshots.py to re-annotate the updated files.")

if __name__ == "__main__":
    asyncio.run(main())
