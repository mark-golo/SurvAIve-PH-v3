"""Declarative catalogue of every screenshot used in the User's Manual.

Each shot: id, title (used as the figure caption), session key, route (or None to
stay on the current screen), actions to reach the state, and callouts
(selector, label, description) that annotate.py turns into numbered markers.
"""
from __future__ import annotations

import re

from fixtures import NOW, ts

# ── selector helpers ─────────────────────────────────────────────────────────

CARD_XP = ("xpath=ancestor::*[self::button or self::a or self::section or "
           "(self::div and contains(@class,'rounded') and (contains(@class,'border') or contains(@class,'glass') "
           "or contains(@class,'shadow') or contains(@class,'card') or contains(@class,'bg-')))][1]")


UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
LO = UP.lower()


def _rx(s, exact):
    e = re.escape(s).replace("/", "\\/")
    return re.compile((r"^\s*" + e + r"\s*$") if exact else e, re.I)


def txt(s, exact=False):
    return lambda p: p.get_by_text(_rx(s, exact)).first


def card(s, exact=True, nth=0):
    return lambda p: p.get_by_text(_rx(s, exact)).nth(nth).locator(CARD_XP)


def btn(name, exact=True, nth=0):
    return lambda p: p.get_by_role("button", name=_rx(name, exact)).nth(nth)


def group(a, b):
    """Smallest element containing text a (exact, case-insensitive) and text b."""
    return lambda p: p.get_by_text(_rx(a, True)).first.locator(
        f"xpath=ancestor::*[contains(translate(normalize-space(.),'{LO}','{UP}'), '{b.upper()}')][1]")


def ph(placeholder):
    return lambda p: p.get_by_placeholder(placeholder).first


def css(s):
    return s


def bottom_nav(p):
    return p.get_by_role("button", name="Settings", exact=True).last.locator("xpath=..")


def sidebar(p):
    return p.locator("aside").first


def header_bar(p):
    return p.locator("header").first


def tabs_of(first, last):
    return lambda p: p.get_by_role("button", name=_rx(first, True)).first.locator(
        f"xpath=ancestor::*[.//button[translate(normalize-space(),'{LO}','{UP}')='{last.upper()}']][1]")


def victim_hold(sel, ms):
    return ("hold", sel, ms)


# Neutral camera picture for the QR scanner shot (instead of Chrome's test pattern).
FAKE_CAMERA = """() => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d');
  const draw = () => {
    g.fillStyle = '#3a3f47'; g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#f5f5f5'; g.fillRect(230, 150, 180, 180);
    g.fillStyle = '#222';
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++)
      if ((i * 7 + j * 3 + i * j) % 3 === 0) g.fillRect(242 + i * 17, 162 + j * 17, 15, 15);
    [[242,162],[362,162],[242,282]].forEach(([x,y]) => { g.fillRect(x,y,36,36); g.fillStyle='#f5f5f5';
      g.fillRect(x+6,y+6,24,24); g.fillStyle='#222'; g.fillRect(x+12,y+12,12,12); });
  };
  draw(); setInterval(draw, 200);
  const stream = c.captureStream(10);
  navigator.mediaDevices.getUserMedia = async () => stream;
  return true;
}"""


def new_sos(name, brgy, minutes=0.2, service=("mdrrmo",)):
    def f(sess):
        from datetime import datetime, timedelta, timezone
        created = (datetime.now(timezone.utc) - timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        sess.mock.insert("sos_reports", dict(
            name=name, barangay=brgy, municipality="Del Carmen", province="Surigao del Norte",
            lat=9.8742, lng=125.9861, status="trapped", people_count=3, victim_age_group="child",
            special_conditions="flooding", notes="Tubig sa loob na ng bahay, may mga bata kami.",
            is_verified=True, trust_score="HIGH", ai_priority_score=88, service_type=list(service),
            created_at=created, ai_classification="flood_water_rescue", ai_confidence=82))
    return f


def fail_login(sess):
    sess.mock.login_fail = True


# ── sessions ─────────────────────────────────────────────────────────────────
SESSIONS = {
    "pub_m": dict(role=None, mobile=True),
    "pub_d": dict(role=None, mobile=False),
    "victim": dict(role="victim", mobile=True),
    "victim_b": dict(role="victim", mobile=True),
    "victim_dark": dict(role="victim", mobile=True, theme="dark"),
    "guest": dict(role="victim", guest=True, mobile=True),
    "responder": dict(role="responder", mobile=True),
    "admin": dict(role="admin", mobile=False),
    "admin_dark": dict(role="admin", mobile=False, theme="dark"),
    "agency": dict(role="response_agency", mobile=False),
    "responder_alert": dict(role="responder", mobile=True, setup=new_sos("Lorna Abad", "Caub")),
    "admin_alert": dict(role="admin", mobile=False, setup=new_sos("Lorna Abad", "Caub")),
    "agency_alert": dict(role="response_agency", mobile=False),
    "camp_manager": dict(role="camp_manager", mobile=True),
}

SHOTS: list[dict] = []


def shot(id, title, session, route=None, actions=(), callouts=(), **kw):
    SHOTS.append(dict(id=id, title=title, session=session, route=route, actions=list(actions),
                      callouts=list(callouts), **kw))


# ═════════════════════════════════════════════════════════════════════════════
# Shared: landing page and sign-in
# ═════════════════════════════════════════════════════════════════════════════
shot("s_landing", "Landing page", "pub_m", "/", callouts=[
    (txt("SurvAIve PH", True), "App name", "System name and tagline"),
    (card("Sign In with Profile"), "Sign In with Profile", "For registered (verified) community members"),
    (card("Continue as Guest"), "Continue as Guest", "Send an SOS without an account (lower priority)"),
    (btn("SIGN UP"), "Sign Up", "Create a verified profile"),
    (btn("Authorized Personnel Login"), "Authorized Personnel Login", "Sign-in for responders, agencies and admins"),
])

shot("v_login", "Victim sign-in with Victim ID and PIN", "pub_m", "/login", actions=[
    ("fill", ph("VCT-XXXXXXXX"), "VCT-7K4M2QXA"),
    ("click", btn("1")), ("click", btn("9")), ("click", btn("8")),
], callouts=[
    (ph("VCT-XXXXXXXX"), "Victim ID", "The ID issued when you registered (VCT-XXXXXXXX)"),
    (txt("Enter PIN", True), "PIN indicator", "Each dot fills as a PIN digit is entered"),
    (lambda p: p.get_by_role("button", name="5", exact=True).locator("xpath=ancestor::div[.//button[normalize-space()='0']][1]"),
     "Keypad", "Tap digits to enter your 6-digit PIN; use backspace to correct"),
    (btn("Sign In", nth=0), "Sign In", "Signs you in once all 6 digits are entered"),
    (btn("Help"), "Help", "Shows sign-in tips"),
])
shot("v_login_help", "Sign-in Help panel", "pub_m", None, actions=[("click", btn("Help"))], settle=900,
     callouts=[(btn("Help"), "Help panel", "Tips for finding your Victim ID and resetting access")])

# Guest flow
shot("v_guest_1", "Guest SOS – Step 1: confirm your location", "pub_m", "/guest", callouts=[
    (txt("Step 1 of 3"), "Progress", "Three steps before the guest SOS screen"),
    (card("GPS Location Detected"), "Detected location", "GPS coordinates found by your phone"),
    (btn("Set location manually instead"), "Manual location", "Choose province, municipality and barangay instead"),
    (btn("Confirm Location"), "Confirm Location", "Continue to the next step"),
])
shot("v_guest_1b", "Guest SOS – setting the location manually", "pub_m", None,
     actions=[("click", btn("Set location manually instead"))], tolerant=True,
     callouts=[(lambda p: p.locator("select").first, "Location fields", "Select Province, Municipality and Barangay")])
shot("v_guest_2", "Guest SOS – Step 2: verify you are a real person", "pub_m", "/guest", reload=True,
     actions=[("click", btn("Confirm Location"))], callouts=[
         (txt("Verify you're a real person"), "Challenge", "Tap the emoji that matches the instruction"),
         (lambda p: p.get_by_role("button", name="🚑").locator("xpath=ancestor::div[.//button[normalize-space()='❤️']][1]"),
          "Emoji choices", "Six emergency symbols; pick the one named above"),
     ])
shot("v_guest_3", "Guest SOS – Step 3: disclaimer and consent", "pub_m", None, actions=[
    ("eval", """() => { const t=[...document.querySelectorAll('p,span,h2,h3,div')].map(e=>e.innerText||'').find(s=>/Tap the/i.test(s)) || '';
        const m = t.match(/Tap the ([^\\n]+?)(?: emoji|$)/i); window.__want = m ? m[1].trim().toLowerCase() : ''; }"""),
    ("mock", lambda s: _solve_emoji(s)),
    ("click", btn("Confirm")),
    ("check", lambda p: p.locator("input[type=checkbox]").first),
], tolerant=True, callouts=[
    (txt("Disclaimer"), "Disclaimer", "False reports are punishable; data is handled under RA 10173"),
    (lambda p: p.locator("input[type=checkbox]").first.locator("xpath=ancestor::label[1]"), "Confirmation",
     "Tick to confirm this is a real emergency"),
    (btn("I Understand", exact=False), "Proceed", "Opens the SOS home screen in guest mode"),
])


def _solve_emoji(sess):
    page = sess.page
    names = {"ambulance": "🚑", "fire": "🔥", "wave": "🌊", "water": "🌊", "police": "🚔", "helmet": "⛑️",
             "rescue": "⛑️", "heart": "❤️", "flood": "🌊"}
    body = page.inner_text("body").lower()
    for key, emo in names.items():
        if f"tap the {key}" in body or f"select the {key}" in body or key in body.split("verify")[-1][:200]:
            page.get_by_role("button", name=emo).first.click()
            return
    page.get_by_role("button", name="🚑").first.click()


# Signup
SIGNUP_FILL = [
    ("fill", ph("Juan Dela Cruz"), "Teresita Gonzaga"),
    ("fill", ph("09XXXXXXXXX"), "09187654321"),
    ("select", lambda p: p.locator("select").nth(0), "Surigao del Norte"),
    ("select", lambda p: p.locator("select").nth(1), "Del Carmen"),
    ("select", lambda p: p.locator("select").nth(2), "Antipolo"),
    ("fill", ph("e.g. Purok 3"), "Purok 2"),
    ("fill", lambda p: p.locator("input[type=number]").first, "5"),
    ("click", btn("Elderly (60+)")),
    ("fill", ph("e.g. diabetes, hypertension"), "Asthma"),
]
shot("v_signup_1", "Create Account – Step 1: personal details and location", "pub_m", "/signup",
     actions=SIGNUP_FILL + [("scroll", 0)], callouts=[
         (txt("Step 1 of 3"), "Progress", "Registration has three steps"),
         (card("PERSONAL INFORMATION"), "Personal information", "Full name and mobile number"),
         (card("LOCATION"), "Location", "Province, municipality/city, barangay and purok/zone"),
     ])
shot("v_signup_1b", "Create Account – household and emergency contact", "pub_m", None, actions=[
    ("scroll", txt("HOUSEHOLD", True)),
    ("fill", lambda p: p.locator("input").nth(-2), "Ramon Gonzaga"),
    ("select", lambda p: p.locator("select").last, "Child"),
    ("fill", lambda p: p.locator("input").last, "09191112222"),
], tolerant=True, callouts=[
    (card("HOUSEHOLD"), "Household", "Number of members, vulnerabilities and medical conditions"),
    (card("EMERGENCY CONTACT"), "Emergency contact", "Person to contact on your behalf"),
    (btn("Continue"), "Continue", "Checks the details and moves to PIN setup"),
])
shot("v_signup_2", "Create Account – Step 2: set a 6-digit PIN", "pub_m", None, actions=[
    ("click", btn("Continue")), ("wait", 1200),
    ("click", btn("1")), ("click", btn("4")), ("click", btn("7")), ("click", btn("2")),
], tolerant=True, callouts=[
    (txt("Set a 6-Digit PIN"), "Set PIN", "Choose a PIN you will remember"),
    (lambda p: p.get_by_role("button", name="5", exact=True).locator("xpath=ancestor::div[.//button[normalize-space()='0']][1]"),
     "Keypad", "Enter six digits, then tap Confirm PIN"),
    (txt("No SMS needed", False), "Device verification", "Your phone is your verification; no SMS code is needed"),
])
shot("v_signup_3", "Create Account – Step 3: your Victim ID", "pub_m", None, actions=[
    ("click", btn("5")), ("click", btn("8")), ("click", btn("Confirm PIN")),
    ("click", btn("1")), ("click", btn("4")), ("click", btn("7")), ("click", btn("2")), ("click", btn("5")),
    ("click", btn("8")), ("click", btn("Generate Victim ID")), ("wait", 2500),
], tolerant=True, callouts=[
    (txt("Your Victim ID", False), "Victim ID", "Write this down; you need it with your PIN to sign in"),
    (txt("Save this ID", False), "Reminder", "Keep the ID safe"),
    (btn("Activate Account", exact=False), "Activate Account", "Finishes registration and signs you in"),
])

# Staff login
shot("s_staff_roles", "Staff sign-in – select your role", "pub_d", "/staff-login", callouts=[
    (card("Field Responder"), "Field Responder", "Rescue teams using the mobile app"),
    (card("Response Agency"), "Response Agency", "MDRRMO, Hospital, BFP, PNP and PCG"),
    (card("Admin"), "Admin", "LGU / DRRM office administrators"),
])
shot("s_staff_form", "Staff sign-in – jurisdiction and credentials", "pub_d", None, actions=[
    ("click", card("Admin")),
    ("select", lambda p: p.locator("select").nth(0), "Surigao del Norte"),
    ("select", lambda p: p.locator("select").nth(1), "Del Carmen"),
    ("fill", lambda p: p.locator("input[type=tel], input[inputmode=numeric], input[placeholder*='09']").first, "09171230001"),
    ("fill", lambda p: p.locator("input[type=password]").first, "••••••••"),
], tolerant=True, callouts=[
    (btn("Change Role", exact=False), "Change Role", "Go back to the role list"),
    (txt("Your Jurisdiction", False), "Jurisdiction", "Select your province and municipality"),
    (lambda p: p.locator("input[type=password]").first.locator("xpath=ancestor::div[2]"), "Credentials",
     "Registered contact number and password"),
    (btn("Sign In"), "Sign In", "Opens your dashboard"),
])
shot("s_staff_error", "Staff sign-in – error message", "pub_d", None, actions=[
    ("mock", fail_login), ("click", btn("Sign In")), ("wait", 1500),
], tolerant=True, callouts=[
    (txt("Invalid credentials", False), "Error message", "Shown when the number or password is wrong"),
])

# ═════════════════════════════════════════════════════════════════════════════
# Victim (registered)
# ═════════════════════════════════════════════════════════════════════════════
shot("v_home", "Victim Home screen", "victim", "/home", callouts=[
    (txt("Maria Santos", True), "Profile", "Your name and barangay"),
    (txt("VERIFIED", True), "Account badge", "VERIFIED for profiles, GUEST for guest mode"),
    (btn("Dark Theme"), "Theme toggle", "Switch between light and dark appearance"),
    (txt("GPS Active", True), "Status chips", "Connection, GPS and battery status"),
    (btn("SOS", nth=0), "SOS button", "Press and hold for 3 seconds to start an SOS"),
    (card("PRECIPITATION", nth=0), "Weather", "Current local weather; tap refresh to update"),
    (bottom_nav, "Bottom navigation", "Home, SOS, Map, AI and Settings"),
])
shot("v_home_lower", "Victim Home – Quick Safety Status and shortcuts", "victim", None, actions=[
    ("scroll", txt("QUICK SAFETY STATUS", True)),
], callouts=[
    (group("SAFE", "UNSAFE"), "Quick Safety Status", "Hold SAFE or UNSAFE for 3 seconds to report your status"),
    (card("Local Map"), "Local Map", "Your location and nearby evacuation centers"),
    (card("AI Assistant"), "AI Assistant", "Describe your emergency and get guidance"),
    (txt("Emergency Tip", False), "Emergency tip", "Short safety reminder"),
])
shot("v_home_sos_hold", "Holding the SOS button", "victim", "/home", actions=[
    ("hold", btn("SOS", nth=0), 1500, False)], settle=0, callouts=[
    (btn("SOS", nth=0), "Hold progress", "The ring fills; keep holding until it completes (3 s)")])
shot("v_home_unsafe", "Reporting UNSAFE with Quick Safety Status", "victim", None, actions=[
    ("release",), ("wait", 600), ("scroll", txt("QUICK SAFETY STATUS", True)),
    ("hold", txt("UNSAFE", True), 3400), ("wait", 900), ("scroll", txt("QUICK SAFETY STATUS", True))],
    tolerant=True, callouts=[
        (txt("Need Rescue Assistance?", False), "Rescue suggestion", "Offered after you report UNSAFE"),
        (btn("Submit SOS Report", exact=False), "Submit SOS Report", "Opens the SOS form"),
        (btn("Dismiss", exact=False), "Dismiss", "Close the suggestion"),
    ])

shot("v_sos_center", "SOS Center", "victim", "/sos", callouts=[
    (btn("Send Emergency SOS", exact=False), "Send Emergency SOS", "Opens the SOS report form"),
    (group("ACTIVE", "COMPLETED"), "Emergency Overview", "Counts of your Active, Acknowledged, In Progress and Completed SOS"),
    (card("Response Tracking"), "Response Tracking", "Follow your active SOS"),
    (card("Incident History"), "Incident History", "All of your SOS records"),
    (card("Post-Rescue Feedback"), "Post-Rescue Feedback", "Rate completed responses"),
])
SOS_FORM = [
    ("click", btn("DISASTER")), ("click", btn("MEDICAL")),
    ("select", lambda p: p.locator("select").first, "Trapped"),
    ("fill", lambda p: p.locator("input[type=number]").first, "4"),
    ("click", btn("Senior 60+", exact=False)),
    ("fill", lambda p: p.locator("textarea").first,
     "Tubig hanggang dibdib na. Lola ko hindi makalakad, nasa second floor kami malapit sa chapel."),
]
shot("v_sos_form", "Send SOS Report – emergency service and status", "victim", "/sos/new",
     actions=SOS_FORM + [("scroll", 0)],
     callouts=[
         (txt("Verified Report – Trust: HIGH", False), "Trust level", "Verified reports get higher priority"),
         (card("EMERGENCY SERVICE"), "Emergency Service", "Choose every service you need (sent to those agencies)"),
         (card("EMERGENCY STATUS"), "Current situation", "Trapped, Injured, Missing, Stranded or Safe / Need Supplies"),
         (card("PEOPLE & LOCATION"), "People & location", "Number of people and your GPS position"),
     ])
shot("v_sos_form_notes", "Send SOS Report – age group, notes and AI hint", "victim", None, actions=[
    ("scroll", txt("VICTIM AGE GROUP", True))], tolerant=True, callouts=[
    (card("VICTIM AGE GROUP"), "Age group", "Child, Adult or Senior"),
    (card("ADDITIONAL INFORMATION"), "Notes", "Type or tap Speak to dictate details and landmarks"),
    (txt("AI Analysis", False), "AI hint", "Suggestions detected from your notes"),
    (btn("Send Emergency SOS", exact=False), "Send", "Submits your SOS"),
])
shot("v_sos_sent", "SOS delivered confirmation", "victim", None, actions=[
    ("click", btn("Send Emergency SOS", exact=False)), ("wait", 2500)], tolerant=True, callouts=[
    (txt("SOS Delivered", False), "Delivery status", "Your report reached the command center"),
    (txt("PRIORITY", False), "AI Priority Score", "CRITICAL, HIGH, MODERATE or LOW"),
    (btn("Track Response", exact=False), "Track Response", "Follow the rescue progress"),
])
shot("v_sos_offline", "Send SOS Report while offline", "victim", "/sos/new", actions=[
    ("offline", True), ("click", btn("DISASTER")), ("select", lambda p: p.locator("select").first, "Stranded"),
    ("scroll", 0)], tolerant=True, callouts=[
    (txt("Offline Mode", False), "Offline banner", "No internet; your SOS will be saved on the phone"),
])
shot("v_sos_offline_save", "Saving an SOS for sending when online", "victim", None, actions=[
    ("scroll", btn("Save", exact=False), 500)], tolerant=True, callouts=[
    (btn("Save", exact=False), "Save for sync", "Stores the SOS and sends it automatically when online"),
])
shot("v_sos_saved", "SOS saved locally – pending sync", "victim", None, actions=[
    ("click", btn("Save", exact=False)), ("wait", 2000)], tolerant=True, online_after=True, callouts=[
    (txt("PENDING SYNC", False), "Pending sync", "Will be sent once the connection returns"),
])
shot("v_history", "Incident History", "victim_b", "/sos/history", callouts=[
    (tabs_of("All", "Completed"), "Filter tabs", "All, Active, Acknowledged and Completed"),
    (card("SOS-01003", exact=True), "SOS record", "ID, priority, situation, AI category and rescue status"),
])
shot("v_tracking_list", "Response Tracking list", "victim_b", "/sos/tracking", callouts=[
    (card("SOS-01003", exact=True), "Active SOS", "Tap to open live tracking"),
])
shot("v_tracking_detail", "Response Tracking – live responder tracking", "victim_b", "/sos/1003", wait=3500,
     callouts=[
         (card("SOS-01003", exact=True), "Report summary", "Your SOS details and current status"),
         (card("Response Delay Intelligence"), "Response Delay Intelligence", "AI estimate of possible delays"),
         (lambda p: p.locator(".leaflet-container").first, "Live map", "Your location, the responder and the route"),
         (btn("Voice On", exact=False), "Voice updates", "Spoken ETA in English, Filipino or Bisaya"),
     ])
shot("v_tracking_timeline", "Response Tracking – response timeline", "victim_b", None, actions=[
    ("scroll", txt("RESPONSE TIMELINE", True))], callouts=[
    (card("RESPONSE TIMELINE"), "Response Timeline", "Seven stages from SOS Submitted to Completed"),
])
shot("v_feedback_list", "Post-Rescue Feedback list", "victim_b", "/sos", actions=[
    ("click", card("Post-Rescue Feedback"))], tolerant=True, callouts=[
    (txt("Rate Response", False), "Rate Response", "Responses you have not rated yet"),
])
shot("v_feedback_prompt", "Feedback prompt on a completed response", "victim_b", None, actions=[
    ("click", card("SOS-01019", exact=True)), ("wait", 2000), ("scroll", txt("Tell Us About Your Experience", False))],
    tolerant=True, callouts=[
        (card("Tell Us About Your Experience", exact=False), "Feedback prompt", "Review now or later"),
        (btn("REVIEW NOW", exact=False), "Review Now", "Opens the rating form"),
    ])
shot("v_feedback_form", "Rate the responder and the agency", "victim_b", "/sos/1019/feedback", actions=[
    ("click", lambda p: p.locator("button:has(svg.lucide-star)").nth(4)),
    ("fill", lambda p: p.locator("textarea").nth(0), "Mabilis dumating ang rescue team at maingat sa lola ko. Salamat po!"),
    ("click", lambda p: p.locator("button:has(svg.lucide-star)").nth(8)),
    ("fill", lambda p: p.locator("textarea").nth(1), "Clear updates from MDRRMO."),
], tolerant=True, callouts=[
    (card("Rate the Responder"), "Rate the Responder", "1–5 stars and an optional comment"),
    (card("Rate the Agency", exact=False), "Rate the Agency", "Rating for the responding agency"),
    (btn("Submit Feedback", exact=False), "Submit Feedback", "Sends your ratings"),
])
shot("v_feedback_done", "Feedback submitted", "victim_b", None, actions=[
    ("click", btn("Submit Feedback", exact=False)), ("wait", 2000)], tolerant=True, callouts=[
    (txt("Feedback Submitted", False), "Confirmation", "Your ratings were recorded"),
])

AI_TEXT = "Nakulong kami sa baha, 4 kami sa bahay, may lola na hindi makalakad at bata na may lagnat. Tubig hanggang dibdib na."
shot("v_assistant", "AI Assistant – describe your emergency", "victim", "/assistant", actions=[
    ("fill", lambda p: p.locator("textarea").first, AI_TEXT)], callouts=[
    (lambda p: p.locator("textarea").first, "Describe", "Type in English, Filipino or Bisaya"),
    (btn("Analyze Situation", exact=False), "Analyze Situation", "Runs the on-device AI"),
    (btn("send SOS now", exact=False), "Send SOS now", "Skip the assistant in immediate danger"),
])
shot("v_assistant_result", "AI Assistant – interpretation to review", "victim", None, actions=[
    ("click", btn("Analyze Situation", exact=False)), ("wait", 1500),
    ("scroll", txt("AI Interpretation", False))], tolerant=True, callouts=[
    (card("AI Interpretation", exact=False), "AI Interpretation", "Detected type, priority and details; correct anything wrong"),
    (btn("Use in SOS Report", exact=False), "Use in SOS Report", "Opens the SOS form pre-filled"),
])
shot("v_assistant_why", "AI Assistant – why this assessment", "victim", None, actions=[
    ("click", txt("Why this assessment", False)), ("scroll", txt("Why this assessment", False))], tolerant=True,
    callouts=[(card("Why this assessment", exact=False), "Explanation", "The words and rules behind the assessment")])
shot("v_assistant_instructions", "AI Assistant – safety instructions", "victim", None, actions=[
    ("scroll", btn("FIL", exact=True)), ("click", btn("FIL", exact=True))], tolerant=True, callouts=[
    (lambda p: p.get_by_role("button", name="FIL", exact=True).first.locator("xpath=ancestor::*[.//ol or .//li][1]"),
     "Safety instructions", "Step-by-step guidance; switch EN / FIL / Bisaya"),
])

shot("v_map", "My Location & Evacuation Centers", "victim", "/map", wait=3000, callouts=[
    (txt("Nearest shelter", False), "Nearest shelter", "Closest center and its distance"),
    (lambda p: p.locator(".leaflet-container").first, "Map", "You, accuracy circle and shelter pins (green open, amber full, grey closed)"),
    (btn("Find Nearest Safe Evacuation Center", exact=False), "Finder", "Recommends the best safe center"),
    (txt("ALL EVACUATION CENTERS", True), "Center list", "All centers with status and distance"),
])
shot("v_map_finder", "Recommended evacuation center", "victim", None, actions=[
    ("click", btn("Find Nearest Safe Evacuation Center", exact=False)), ("wait", 1500),
    ("scroll", txt("Recommended", False))], tolerant=True, callouts=[
    (card("Recommended", exact=False), "Recommended", "Best match by safety, distance and space"),
    (btn("Show Route", exact=False), "Show Route", "Draw the road route on the map"),
    (btn("Navigate", exact=False), "Navigate", "Live turn-by-turn following"),
    (txt("Alternatives", False), "Alternatives", "Up to three other options"),
])
shot("v_map_route", "Route to an evacuation center", "victim", None, actions=[
    ("click", btn("Show Route", exact=False)), ("wait", 4000), ("scroll", 0)], tolerant=True, callouts=[
    (lambda p: p.locator(".leaflet-container").first, "Route", "Road route from your position to the center"),
])

shot("v_settings", "Victim Settings", "victim", "/settings", callouts=[
    (card("Maria Santos"), "Account", "Name, municipality and verification badge"),
    (btn("My QR Code"), "My QR Code", "Your evacuation-center check-in code"),
    (btn("Personal Information"), "Personal Information", "Details from your registration"),
    (btn("Account & Preferences"), "Account & Preferences", "PIN, local server and appearance"),
    (btn("Support & Information"), "Support & Information", "Help, terms and About"),
    (btn("Sign Out"), "Sign Out", "Ends your session"),
])
shot("v_settings_qr", "My QR Code", "victim", None, actions=[
    ("click", btn("My QR Code")), ("click", lambda p: p.get_by_text("Show QR Code").first.locator(
        "xpath=following::*[@role='switch' or self::button or self::input][1]")), ("wait", 800),
    ("scroll", btn("My QR Code"))], tolerant=True, callouts=[
    (lambda p: p.locator("svg, canvas, img").filter(has_not_text="x").nth(0), "QR code", "Show at the evacuation center desk"),
])
shot("v_settings_account", "Account & Preferences", "victim", "/settings", reload=True, actions=[
    ("click", btn("Account & Preferences")), ("click", txt("Security & Privacy", False)),
    ("click", txt("Notifications & Preferences", False)), ("click", txt("Appearance", True))], tolerant=True, callouts=[
    (txt("Change PIN", False), "Change PIN", "Update your sign-in PIN"),
    (txt("Local Server", False), "Local Server", "Hotspot server address (Android app)"),
    (txt("Light Mode", False), "Light Mode", "Appearance switch"),
])
shot("v_settings_personal", "Personal Information", "victim", "/settings", reload=True, actions=[
    ("click", btn("Personal Information"))], callouts=[
    (card("Personal Information"), "Personal Information", "Read-only copy of your registered details"),
])
shot("s_logout_dialog", "Sign-out confirmation", "victim", "/settings", reload=True, actions=[
    ("click", btn("Sign Out"))], callouts=[
    (txt("Are you sure you want to log out?", False), "Confirmation", "Choose Logout or Cancel"),
])
shot("v_home_dark", "Victim Home in dark appearance", "victim_dark", "/home")

# Guest
shot("v_guest_home", "Home screen in guest mode", "guest", "/home", callouts=[
    (txt("GUEST", True), "GUEST badge", "Guest SOS reports have lower priority"),
    (btn("SOS", nth=0), "SOS button", "Hold for 3 seconds to report"),
])
shot("v_guest_sos", "SOS form in guest mode", "guest", "/sos/new", callouts=[
    (txt("Guest Report – Trust: LOW", False), "Trust level", "Guest reports are marked LOW trust"),
])
shot("v_guest_settings", "Settings in guest mode", "guest", "/settings", callouts=[
    (txt("Create a verified profile", False), "Create a profile", "Register for priority rescue"),
    (btn("Exit Guest Mode", exact=False), "Exit Guest Mode", "Leave guest mode"),
])

# ═════════════════════════════════════════════════════════════════════════════
# Field Responder
# ═════════════════════════════════════════════════════════════════════════════
shot("r_home", "Responder Home dashboard", "responder", "/responder", callouts=[
    (txt("Juan dela Cruz", True), "Responder", "Name, unit and zone"),
    (txt("ACTIVE", True), "Duty badge", "ACTIVE when on duty, STANDBY otherwise"),
    (card("ON DUTY"), "Duty status", "Switch between On Duty and Standby"),
    (card("CRITICAL ALERTS"), "Critical alerts", "Number of critical SOS; opens the priority queue"),
    (card("ASSIGNED"), "Stat tiles", "Assigned, Recent, Pending and Rescued"),
    (btn("View Queue"), "Quick actions", "View Queue, Open Map and Sync Data"),
    (bottom_nav, "Bottom navigation", "Home, Queue, Map, AI and Settings"),
])
shot("r_home_lower", "Responder Home – assistant, ratings and QR scanning", "responder", None, actions=[
    ("scroll", txt("AI Field Response Assistant", True))], callouts=[
    (card("AI Field Response Assistant"), "AI assistant", "Opens the Field Response Assistant"),
    (card("My Response Ratings"), "My Response Ratings", "Average rating from victims"),
    (card("Scan Evacuee QR"), "Scan Evacuee QR", "Record arrivals at an evacuation center"),
])
shot("r_standby_dialog", "Go Standby confirmation", "responder", "/responder", reload=True, actions=[
    ("click", btn("Go Standby"))], tolerant=True, callouts=[
    (txt("Go Standby?", False), "Confirm standby", "You stop receiving assignments while on standby"),
])
shot("r_qr_scanner", "Auto-Record Victim QR scanner", "responder", "/responder", reload=True, actions=[
    ("scroll", txt("Scan Evacuee QR", True)),
    ("select", lambda p: p.locator("select").first, "Del Carmen Central School"),
    ("eval", FAKE_CAMERA),
    ("click", txt("Record evacuee arrival at evacuation center", False)), ("wait", 2500)], tolerant=True, callouts=[
    (txt("Auto-Record Victim QR", False), "Scanner", "Point the camera at the evacuee's QR code"),
    (txt("gallery", False), "Gallery", "Use a saved QR image instead"),
])
shot("r_alert", "New SOS alert", "responder_alert", "/responder", actions=[("wait", 2500)], settle=300, callouts=[
    (txt("New SOS Alert", False), "Alert toast", "Shows who needs help and where; an alarm sounds"),
    (btn("Acknowledge SOS", exact=False), "Acknowledge SOS", "Acknowledge and open the rescue detail"),
    (btn("Mute", exact=False), "Mute", "Silence the alarm"),
])
shot("r_queue", "Victim Queue", "responder", "/responder/queue", reload=True, callouts=[
    (txt("Victim Queue", True), "Queue summary", "Critical and total counts"),
    (tabs_of("Response Tracking", "Incident History"), "Views", "Active queue or your Incident History"),
    (tabs_of("All", "Moderate"), "Priority filter", "All, Critical, High, Moderate"),
    (card("Maria Santos"), "Priority card", "Priority, verification, name, situation, place and notes"),
])
shot("r_history", "Responder Incident History", "responder", "/responder/queue/history", callouts=[
    (btn("Incident History"), "Incident History", "Cases you have rescued"),
])
shot("r_detail", "Rescue Detail – briefing and victim information", "responder", "/responder/rescue/1005",
     callouts=[
         (txt("CRITICAL", True), "Priority banner", "Priority, verification and victim name"),
         (btn("AI Mission Briefing", exact=False), "AI Mission Briefing", "Summary, missing details and priority factors"),
         (card("VICTIM INFORMATION"), "Victim Information", "Location, people, status, contact and notes"),
     ])
shot("r_detail_actions", "Rescue Detail – rescue actions", "responder", None, actions=[
    ("scroll", txt("RESCUE ACTIONS", True))], callouts=[
    (btn("Accept Assignment", exact=False), "Accept Assignment", "Take responsibility for this SOS"),
    (btn("En Route"), "Status buttons", "En Route, On Scene, Rescued, Cannot Reach (only valid next steps are active)"),
    (txt("Current:", False), "Current status", "Latest status badges"),
])
shot("r_detail_enroute", "Rescue Detail – after accepting and going En Route", "responder", None, actions=[
    ("click", btn("Accept Assignment", exact=False)), ("wait", 800), ("click", btn("Acknowledge SOS", exact=False)),
    ("wait", 1000), ("click", btn("En Route")), ("wait", 1200),
    ("scroll", txt("RESCUE ACTIONS", True))], tolerant=True, callouts=[
    (txt("Location Sharing Active", False), "Location sharing", "Your GPS is shared with the victim while en route"),
    (btn("On Scene"), "Next step", "Tap On Scene when you arrive"),
])
shot("r_detail_notes", "Rescue Detail – field notes with AI summary", "responder", None, actions=[
    ("scroll", txt("FIELD NOTES", True)),
    ("fill", lambda p: p.locator("textarea").first,
     "Arrived 10:42. Child found at neighbor's house, unharmed but cold. Turned over to mother. Transported 2 persons to Esperanza Multi-Purpose Hall."),
    ("click", btn("AI: Analyze Notes", exact=False)), ("wait", 900), ("scroll", txt("FIELD NOTES", True))],
    tolerant=True, callouts=[
        (lambda p: p.locator("textarea").first, "Field notes", "Describe the scene and actions taken"),
        (txt("AI Notes Summary", False), "AI Notes Summary", "Structured draft you can copy"),
    ])
shot("r_detail_ai_review", "AI Emergency Assessment – override", "responder", None, actions=[
    ("scroll", txt("AI Emergency Assessment", True)), ("click", btn("Override")), ("wait", 600),
    ("fill", lambda p: p.locator("textarea, input[type=text]").last, "Child located; downgrade to welfare check."),
    ("scroll", txt("AI Emergency Assessment", True))], tolerant=True, callouts=[
    (card("AI Emergency Assessment"), "AI review", "Confirm, Override (type, priority, reason) or Reject"),
    (btn("Save Override", exact=False), "Save Override", "Records your correction"),
])
shot("r_map", "Field Map", "responder", "/responder/map", wait=3000, callouts=[
    (lambda p: p.locator(".leaflet-container").first, "Map", "You, numbered SOS pins, shelters and hotspot clusters"),
    (txt("Hotspot", True), "Legend", "Pin colours and symbols"),
])
for tab, desc in [("Briefings", "AI summary for each active SOS"), ("Priority", "Suggested ranking with reasons"),
                  ("Situation", "Active SOS, capacity, clusters and recommendations"),
                  ("Notes", "Turn rough notes into a documentation draft"),
                  ("Mission", "Suggested response sequence and distance"),
                  ("Knowledge", "Responder knowledge base with search")]:
    acts = [("click", btn(tab))]
    if tab == "Notes":
        acts += [("fill", lambda p: p.locator("textarea").first,
                  "rescued 3 pax brgy esperanza, 1 senior w/ hypertension, brought to esperanza hall, need meds"),
                 ("click", btn("Structure Notes", exact=False)), ("wait", 800)]
    shot(f"r_assistant_{tab.lower()}", f"Field Response Assistant – {tab} tab", "responder", "/responder/assistant",
         actions=acts, tolerant=True, callouts=[(btn(tab), f"{tab} tab", desc)])
shot("r_settings", "Responder Settings", "responder", "/responder/settings", actions=[
    ("click", btn("Responder Information"))], callouts=[
    (card("Juan dela Cruz"), "Account", "Role and account status"),
    (btn("Responder Information"), "Responder Information", "Team, unit, zone and assigned area"),
    (btn("Account & Preferences"), "Account & Preferences", "Password, local server, appearance and alerts"),
])
shot("r_settings_alerts", "Responder Settings – emergency alerts", "responder", "/responder/settings", reload=True,
     actions=[("click", btn("Account & Preferences")), ("click", txt("Notifications & Preferences", False)),
              ("click", txt("Emergency Alerts", False)), ("scroll", txt("Emergency Alerts", False))], tolerant=True,
     callouts=[(txt("Alert Sound", False), "Alert switches", "Sound, visual pulse and notification"),
               (txt("Alert Volume", False), "Alert Volume", "Alarm loudness"),
               (txt("Test Alert", False), "Test Alert", "Play a test alarm")])

# ═════════════════════════════════════════════════════════════════════════════
# LGU Administrator
# ═════════════════════════════════════════════════════════════════════════════
shot("a_command_center", "Admin Command Center", "admin", "/admin", wait=3500, callouts=[
    (sidebar, "Sidebar", "Navigation grouped by Overview, Operations, Resources, Assessment, Intelligence, Governance and System"),
    (card("ACTIVE"), "Operational summary", "Active, Critical, Unassigned, Rescued, Responders, Evac. Attn."),
    (txt("LIVE STATS", True), "Live Stats", "Today's totals and Daily Report History"),
    (lambda p: p.locator(".leaflet-container").first, "Live map", "SOS pins, heat and cluster circles, shelters and responders"),
    (txt("WEATHER RISK", False), "Right panel", "Weather Risk, Resource Forecast, Delay Alerts and Recent Reports"),
    (btn("Dark Theme"), "Theme", "Light / dark appearance"),
])
shot("a_cmd_history", "Daily Report History", "admin", None, actions=[
    ("click", "button[title='Daily report history']"),
    ("wait", 1000)], tolerant=True, callouts=[
    (txt("Daily Report History", False), "Daily Report History", "Saved daily totals for previous days"),
])
shot("a_alert", "New SOS alert on the admin dashboard", "admin_alert", "/admin", actions=[("wait", 2500)],
     settle=300, callouts=[
    (txt("New SOS Alert", False), "Alert toast", "Name and barangay of the new SOS"),
    (btn("Acknowledge SOS", exact=False), "Acknowledge SOS", "Marks the SOS acknowledged"),
    (lambda p: p.get_by_text(re.compile(r"^\s*\d+\s+SOS\s*$")).first, "SOS badge", "Count of unacknowledged alerts"),
])
shot("a_victims", "Victim Status (Affected Person Status)", "admin", "/admin/victims", reload=True, callouts=[
    (ph("Search name or barangay…"), "Search", "Find by name or barangay"),
    (lambda p: p.locator("select").first, "Barangay filter", "Limit to one barangay"),
    (tabs_of("All", "📱 SMS"), "Filter chips", "All, Critical, Verified, Guest, Dismissed, SMS"),
    (lambda p: p.locator("table").first, "Victim table", "Status, AI score, verification, rescue status and confirmer"),
    (lambda p: p.locator("table tbody tr").first.locator("td").last, "Row actions",
     "Mark Rescued, Flag Suspicious, View on Map, Dismiss"),
])
shot("a_victims_sms", "Victim Status – SMS reports filter", "admin", None, actions=[("click", btn("📱 SMS"))],
     callouts=[(lambda p: p.locator("table").first, "SMS reports", "SOS received by SMS with the sender's number")])
shot("a_rescue_updates", "Rescue Updates", "admin", "/admin/responders", callouts=[
    (tabs_of("Today", "Custom"), "Date range", "Today, Last 7 Days, Last 30 Days or Custom"),
    (tabs_of("All", "Cannot Reach"), "Status filter", "En Route, On Scene, Rescued, Cannot Reach"),
    (txt("RESCUE STATUS FEED", False), "Rescue Status Feed", "Each SOS with an Assign responder control"),
    (txt("RESCUE TEAMS", False), "Rescue Teams", "Responders and duty coverage"),
])
shot("a_rescue_assign", "Assigning a responder and zone", "admin", None, actions=[
    ("click", btn("— Unassigned —", nth=0)), ("wait", 600)], tolerant=True, callouts=[
    (btn("— Unassigned —", nth=0), "Assign", "Pick an on-duty responder for the SOS"),
])
shot("a_emergency_report", "Emergency Response Summary Report", "admin", "/admin/emergency-report", actions=[
    ("click", btn("Last 7 Days")), ("click", btn("Generate Report", exact=False)), ("wait", 2000)], callouts=[
    (tabs_of("Today", "Custom"), "Period", "Choose the reporting period"),
    (btn("Generate Report", exact=False), "Generate Report", "Builds the report"),
    (btn("Print / Export", exact=False), "Print / Export", "Print or save as PDF"),
    (txt("I. SUMMARY STATISTICS", False), "Report sections", "Summary, priority and barangay breakdowns"),
])
shot("a_response_feedback", "Response Feedback", "admin", "/admin/response-feedback", actions=[
    ("click", btn("Last 30 days", exact=False))], tolerant=True, callouts=[
    (card("Total Feedback", exact=False), "Summary cards", "Total, average ratings and satisfaction rate"),
    (txt("FILTERS", False), "Filters", "Period, type, search and rating"),
    (lambda p: p.locator("table").first, "Feedback table", "Ratings, comments and moderation (Visible / Flag / Hide)"),
])
shot("a_constituents", "Constituent Registry", "admin", "/admin/constituents", callouts=[
    (group("Registered", "UNKNOWN"), "Summary", "Registered, Safe, Unsafe and Unknown"),
    (ph("Search name or barangay…"), "Search & filters", "Name, barangay and status"),
    (btn("Export CSV"), "Export CSV", "Download the list"),
    (btn("Manual Entry"), "Manual Entry", "Add a constituent without a smartphone"),
    (lambda p: p.locator("table").first, "Registry", "Victim ID, contact, household, vulnerabilities, status"),
])
shot("a_constituents_add", "Add Constituent (No Smartphone)", "admin", None, actions=[
    ("click", btn("Manual Entry")), ("wait", 600)], tolerant=True, callouts=[
    (txt("Add Constituent", False), "Manual Entry form", "Full name, contact, barangay and household count"),
    (btn("Save Entry", exact=False), "Save Entry", "Adds the record"),
])
EVAC_TABS = [("Overview", "a_evac_overview", "Evacuation Centers – Overview"),
             ("Evacuation Centers", "a_evac_centers", "Evacuation Centers – center list"),
             ("Safety Assessment", "a_evac_assessment", "Evacuation Centers – Safety Assessment"),
             ("Occupancy & Resources", "a_evac_occupancy", "Evacuation Centers – Occupancy & Resources"),
             ("AI Insights", "a_evac_ai", "Evacuation Centers – AI Insights"),
             ("Center Comparison", "a_evac_compare", "Evacuation Centers – Center Comparison"),
             ("Evacuation History", "a_evac_history", "Evacuation Centers – Evacuation History")]
EVAC_EXTRA = {
    "a_evac_occupancy": [("select", lambda p: p.locator("select").filter(has_text="Select center").first, "1"),
                         ("wait", 1200)],
    "a_evac_ai": [("fill", ph("9.8520"), "9.8702"), ("fill", ph("126.0730"), "125.9741"),
                  ("click", btn("Generate Recommendation", exact=False)), ("wait", 1500)],
}
for i, (tab, sid, title) in enumerate(EVAC_TABS):
    shot(sid, title, "admin", "/admin/evacuation-centers" if i == 0 else None,
         actions=([] if i == 0 else [("click", btn(tab, nth=-1 if tab == "Evacuation Centers" else 0)), ("wait", 900)])
         + EVAC_EXTRA.get(sid, []),
         tolerant=True, callouts=[(btn(tab, nth=-1 if tab == "Evacuation Centers" else 0), tab, "Selected tab — one of seven evacuation-center views")])
shot("a_evac_add", "New Evacuation Center form", "admin", None, actions=[
    ("click", btn("Evacuation Centers", nth=-1)), ("click", btn("Add Center", exact=False)), ("wait", 700)],
    tolerant=True, callouts=[(txt("New Evacuation Center", False), "Center form", "Name, location, capacity, coordinates, status")])
shot("a_evac_arrival", "Recording evacuee arrivals", "admin", "/admin/evacuation-centers", reload=True, actions=[
    ("click", btn("Occupancy & Resources")), ("wait", 700),
    ("select", lambda p: p.locator("select").filter(has_text="Select center").first, "1"), ("wait", 900),
    ("scroll", txt("Evacuees Arrived", False), 200), ("click", txt("Evacuees Arrived", False)), ("wait", 800)],
    tolerant=True, callouts=[(txt("Evacuees Arrived", False), "Arrivals", "Record by QR scan, gallery image or manual Victim ID")])
shot("a_brgy_compare", "Barangays Comparison Report", "admin", "/admin/barangays-comparison", actions=[
    ("click", btn("Last 7 Days")), ("click", btn("Generate Report", exact=False)), ("wait", 2000)], tolerant=True,
    callouts=[(btn("Generate Report", exact=False), "Generate Report", "Build for the chosen period"),
              (txt("BARANGAY COMPARISON TABLE", False), "Comparison table", "Sortable statistics per barangay")])
shot("a_brgy_compare_charts", "Barangays Comparison – charts", "admin", None, actions=[
    ("scroll", txt("Barangay Ranking", False))], tolerant=True,
    callouts=[(txt("Barangay Ranking", False), "Charts", "Ranking, status distribution, SOS trend, response time vs resolution")])
shot("a_sitrep", "Municipality Disaster Situation Report (SITREP)", "admin", "/admin/sitrep", actions=[
    ("click", btn("Last 7 Days")), ("click", btn("Generate Report", exact=False)), ("wait", 2000)], tolerant=True,
    callouts=[(txt("I. SUMMARY STATISTICS", False), "Summary", "Affected, safe, not safe, critical, pending, resolved"),
              (txt("II. BARANGAY BREAKDOWN", False), "Barangay breakdown", "Per-barangay counts and status")])
shot("a_sitrep_analysis", "SITREP – heatmap and analysis", "admin", None, actions=[
    ("scroll", txt("BARANGAY SEVERITY HEATMAP", False))], tolerant=True,
    callouts=[(txt("BARANGAY SEVERITY HEATMAP", False), "Heatmap & analysis", "Severity heatmap, analysis and trends")])
for tab, sid in [("Zone Analysis", "a_sa_zones"), ("AI Insights", "a_sa_ai"), ("Delay Intel", "a_sa_delay"),
                 ("Community Safety", "a_sa_safety")]:
    shot(sid, f"Situational Analytics – {tab}", "admin", "/admin/situational-awareness" if tab == "Zone Analysis" else None,
         actions=[] if tab == "Zone Analysis" else [("click", btn(tab, exact=False)), ("wait", 900)], tolerant=True,
         callouts=[(tabs_of("Zone Analysis", "Community Safety"), "Tabs", "Zone Analysis, AI Insights, Delay Intel, Community Safety"),
                   (txt("Total Zones", True), "Summary tiles", "Zones, critical clusters, surge zones, awaiting rescue")])
shot("a_policy", "Policy Intelligence Center", "admin", "/admin/policy-intelligence", callouts=[
    (btn("Generate Policy Brief", exact=False), "Generate Policy Brief", "Formatted governance report"),
    (txt("ACTIVE SOS REPORTS", False), "Situation tiles", "Active, unresolved, on duty"),
    (txt("RECOMMENDED POLICY INTERVENTIONS", False), "Recommendations", "AI-identified issues with evidence and status"),
])
shot("a_policy_card", "Policy recommendation details", "admin", None, actions=[
    ("click", txt("Show full recommendation", False)), ("scroll", lambda p: p.locator("select").first, 420)],
    tolerant=True, callouts=[(lambda p: p.locator("select").first, "Status", "Draft, Under Review, Approved, Rejected, For Monitoring")])
shot("a_policy_brief", "Policy brief", "admin", "/admin/policy-intelligence", reload=True, actions=[
    ("click", btn("Generate Policy Brief", exact=False)), ("wait", 1500),
    ("scroll", btn("Print / Save PDF", exact=False), 120)], tolerant=True,
    callouts=[(btn("Print / Save PDF", exact=False), "Print / Save PDF", "Print the brief or save it as PDF")])
shot("a_policy_kb", "Policy Knowledge Base", "admin", None, actions=[
    ("scroll", txt("Policy Knowledge Base", False))], tolerant=True,
    callouts=[(txt("Policy Knowledge Base", False), "Knowledge base", "Ask a question or pick a suggested query")])
for tab, sid in [("Admin", "a_staff"), ("Agencies", "a_staff_agencies"), ("Responders", "a_staff_responders")]:
    shot(sid, f"User Management – {tab}", "admin", "/admin/staff" if tab == "Admin" else None,
         actions=[] if tab == "Admin" else [("click", btn(tab)), ("wait", 900)],
         callouts=[(tabs_of("Admin", "Responders"), "Account type", "Admin, Agencies or Responders"),
                   (btn("Sync to Cloud"), "Sync to Cloud", "Push local accounts to the online database"),
                   (lambda p: p.locator("table").first, "Accounts", "Edit or delete accounts")])
shot("a_staff_add", "Add Responder form", "admin", None, actions=[
    ("click", btn("Add Responder", exact=False)), ("wait", 700)], tolerant=True,
    callouts=[(txt("Team ID", False), "Responder form", "Name, contact, team, unit, zone, password and status")])
shot("a_audit", "Audit Logs", "admin", "/admin/audit-logs", actions=[("click", btn("Last 7 Days", exact=False))],
     tolerant=True, callouts=[
         (txt("FILTERS", False), "Filters", "Search, role and period"),
         (lambda p: p.locator("table").first, "Log table", "Date, user, role, action, affected record, details"),
     ])
shot("a_system_health", "System Health", "admin", "/admin/system-health", callouts=[
    (lambda p: p.get_by_role("button", name=re.compile("Check", re.I)).first, "Check now", "Re-run all health checks"),
    (txt("Supabase", True), "Checks", "Network, database, realtime, offline queue and app version"),
])
shot("a_settings", "Administrator Settings", "admin", "/admin/settings", actions=[
    ("click", txt("Alert Controls", True))], tolerant=True, callouts=[
    (txt("Account & Security", True), "Account & Security", "Display name and password"),
    (txt("Emergency Alerts", True), "Emergency Alerts", "Sound, visual alert, notification, volume, test and mute"),
])
shot("a_command_center_dark", "Admin Command Center in dark appearance", "admin_dark", "/admin", wait=3500)

# ═════════════════════════════════════════════════════════════════════════════
# Response Agency
# ═════════════════════════════════════════════════════════════════════════════
shot("g_command_center", "Agency Command Center", "agency", "/agency", wait=3500, callouts=[
    (sidebar, "Agency sidebar", "Agency type, Command Center, Victim Status, Reports, Analytics, Feedback"),
    (card("ACTIVE"), "Summary", "Counts for SOS that request your service"),
    (lambda p: p.locator(".leaflet-container").first, "Map", "Incidents for your agency type"),
])
shot("g_alert", "New SOS alert for the agency", "agency_alert", "/agency", actions=[
    ("wait", 1500), ("mock", new_sos("Lorna Abad", "Caub", service=("mdrrmo", "hospital"))), ("wait", 3000)],
    settle=300, callouts=[(txt("New SOS Alert", False), "Alert toast", "Only SOS that request your service type"),
                          (btn("Acknowledge SOS", exact=False), "Acknowledge SOS", "Records your agency's acknowledgment")])
shot("g_victims", "Incident Acknowledgment panel", "agency", "/agency/victims", reload=True, callouts=[
    (txt("PENDING INCIDENTS", False), "Pending incidents", "SOS awaiting your agency's action"),
    (btn("Acknowledge", nth=0), "Acknowledge", "Accept responsibility"),
    (btn("Unable", nth=0), "Unable", "Decline with a reason"),
    (lambda p: p.locator("main").get_by_text("Victim Status", exact=True).first, "Victim Status table",
     "Same table and actions as the admin view"),
])
shot("g_victims_unable", "Declining an incident (Unable)", "agency", None, actions=[
    ("click", btn("Unable", nth=0)), ("fill", lambda p: p.locator("textarea, input[type=text]").first,
                                        "All MDRRMO teams deployed in Bitoon; requesting BFP support."), ("wait", 400)],
    tolerant=True, callouts=[(btn("Confirm Unable", exact=False), "Confirm Unable", "Sends the reason to the command center")])
shot("g_reports", "Agency Emergency Reports", "agency", "/agency/reports", actions=[
    ("click", btn("Last 7 Days")), ("click", btn("Generate Report", exact=False)), ("wait", 2000)], tolerant=True,
    callouts=[(btn("Generate Report", exact=False), "Generate Report", "Summary report for your service")])
shot("g_analytics", "AI Situational Analytics (Agency)", "agency", "/agency/analytics", wait=2500, callouts=[
    (txt("VICTIM STATUS DISTRIBUTION", False), "Distributions", "Victim status and AI priority charts"),
    (txt("REPORTS OVER TIME", False), "Trend", "Reports over the last 7 days"),
    (txt("SPAM / FALSE REPORT INDICATOR", False), "Report quality", "Verified rate and guest-report ratio"),
])
shot("g_feedback", "Service Feedback", "agency", "/agency/service-feedback", callouts=[
    (card("reviews total", exact=False), "Rating summary", "Average stars and distribution"),
    (txt("SOS-01010", False), "Reviews", "Individual ratings and comments"),
])
shot("g_settings", "Agency Settings", "agency", "/agency/settings", callouts=[
    (txt("RESPONSE AGENCY", False), "Agency profile", "Agency name, type and jurisdiction"),
    (txt("Account & Security", True), "Account & Security", "Display name and password"),
    (txt("Emergency Alerts", True), "Emergency Alerts", "Alert sound, visual pulse, notification and volume"),
])

# ═════════════════════════════════════════════════════════════════════════════
# Camp Manager
# ═════════════════════════════════════════════════════════════════════════════
shot("cm_dashboard", "Camp Manager – Dashboard", "camp_manager", "/camp", wait=3000, callouts=[
    (txt("Del Carmen Central School", False), "Assigned center", "Name and occupancy percentage"),
    (txt("Total Evacuees", False), "Stat tiles", "Total evacuees, arrivals today, departures and medical needs"),
    (txt("Needs Overview", False), "Needs Overview", "Count per welfare need category"),
    (bottom_nav, "Bottom navigation", "Home, Evacuees, Care, Reports and Settings"),
])
shot("cm_evacuees", "Camp Manager – Evacuee List", "camp_manager", "/camp/evacuees", callouts=[
    (tabs_of("Evacuees", "Occupancy"), "Tabs", "Evacuees, Households and Occupancy"),
    (lambda p: p.locator("table, .evacuee-list, [class*='list']").first, "Evacuee list",
     "Name, barangay, household size, status and check-in date"),
])
shot("cm_households", "Camp Manager – Household Records", "camp_manager", "/camp/households", callouts=[
    (tabs_of("Evacuees", "Occupancy"), "Tabs", "Evacuees, Households and Occupancy"),
])
shot("cm_occupancy", "Camp Manager – Occupancy Log", "camp_manager", "/camp/occupancy", callouts=[
    (tabs_of("Evacuees", "Occupancy"), "Tabs", "Evacuees, Households and Occupancy"),
])
shot("cm_welfare", "Camp Manager – Welfare Needs", "camp_manager", "/camp/welfare", callouts=[
    (tabs_of("Welfare", "Inventory"), "Tabs", "Welfare and Inventory"),
])
shot("cm_inventory", "Camp Manager – Relief Inventory", "camp_manager", "/camp/inventory", callouts=[
    (tabs_of("Welfare", "Inventory"), "Tabs", "Welfare and Inventory"),
])
shot("cm_reports", "Camp Manager – Evacuation Reports", "camp_manager", "/camp/reports", callouts=[
    (tabs_of("Census", "Needs Summary"), "Report tabs", "Census, Daily Activity and Needs Summary views"),
    (btn("Print", exact=False), "Print", "Print the report or save as PDF"),
])
shot("cm_settings", "Camp Manager – Settings", "camp_manager", "/camp/settings", callouts=[
    (txt("Camp Manager Information", False), "Camp Manager Information", "Name, contact and assigned center"),
    (txt("Account & Preferences", False), "Account & Preferences", "Password and appearance settings"),
    (txt("Support & Information", False), "Support & Information", "Help, terms and About"),
])
