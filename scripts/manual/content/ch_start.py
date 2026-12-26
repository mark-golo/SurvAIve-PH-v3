from .dsl import *

BLOCKS = [
    # ── 1 ───────────────────────────────────────────────────────────────────
    H1("Introduction"),
    P("SurvAIve PH is an AI-powered emergency response and victim rescue coordination system built for "
      "disaster-prone communities in the Philippines. It connects four groups of people during an emergency: "
      "community members who need help, field responders who perform rescues, response agencies (MDRRMO, "
      "hospitals, BFP, PNP and PCG) that coordinate services, and the Local Government Unit (LGU) "
      "administrators who command the overall response."),
    P("A community member sends an SOS from a phone in a few taps, even without an internet connection. "
      "The system scores the report with an explainable AI priority score, places it on the live map and "
      "queues it for the right agencies and responders. Responders accept the assignment, share their "
      "location while travelling, and update the rescue status until the person is safe. Administrators "
      "watch the whole municipality in real time and produce situation reports, analytics and policy "
      "briefs from the same data."),
    H2("Key capabilities"),
    B("**One-touch SOS** — hold the SOS button for three seconds, or fill in a short SOS report with the "
      "emergency service, situation, number of people, age group and notes.",
      "**Offline-first** — reports are saved on the phone when there is no connection and are sent "
      "automatically when the connection returns; the Android app can also send the SOS by SMS.",
      "**Explainable AI priority** — every SOS receives a priority score (Critical, High, Moderate or Low) "
      "with the factors that produced it, and an AI category that staff can confirm, override or reject.",
      "**Live response tracking** — victims see a response timeline and, once a responder is en route, "
      "the responder's position on a map with an estimated arrival time.",
      "**AI assistants** — a personal emergency assistant for victims (English, Filipino and Bisaya) and a "
      "field response assistant for responders.",
      "**Command and analytics** — a live command center, victim status tracking, rescue assignment, "
      "evacuation center management, SITREP, barangay comparison, situational analytics, policy "
      "intelligence, feedback, user management, audit logs and system health monitoring.",
      "**Accountability** — post-rescue feedback from victims, a full audit trail of sensitive "
      "operations, and human verification of every AI output."),

    # ── 2 ───────────────────────────────────────────────────────────────────
    H1("About This Manual"),
    H2("Purpose"),
    P("This manual explains how to use every part of SurvAIve PH that is available in the current version "
      "of the system. It gives step-by-step instructions, annotated screenshots and reference tables for "
      "each user role."),
    H2("Scope"),
    P("The manual covers the Victim portal (registered and guest), the Field Responder portal, the LGU "
      "Administrator portal and the Response Agency portal, including sign-in, daily operations, settings, "
      "offline use and troubleshooting. Features that are not available to end users, or that exist only as "
      "placeholders, are not described in the guides; they are listed in Appendix C."),
    H2("How this manual is organized"),
    T("Organization of this manual", ["Chapters", "Content"], [
        ["1 – 4", "Introduction, system overview, roles and system requirements"],
        ["5 – 7", "Getting started, signing in and out, and common interface elements"],
        ["8", "Victim Guide (registered users and guests)"],
        ["9", "Field Responder Guide"],
        ["10", "LGU Administrator Guide"],
        ["11", "Response Agency Guide"],
        ["12", "Camp Manager Guide"],
        ["13 – 16", "End-to-end workflow, status and priority reference, offline use, settings and alerts"],
        ["16 – 19", "Security and privacy, troubleshooting and FAQ, glossary, support"],
        ["Appendices", "Role permission matrix, screen reference, features not covered, sample data notice, "
                       "figure index"],
    ], [3.2, 12.7]),
    H2("Conventions"),
    T("Typographic conventions", ["Convention", "Meaning"], [
        ["**Bold**", "A button, tab, menu item, field or other label exactly as it appears on screen"],
        ["Numbered steps", "Actions to perform in the order shown"],
        ["Numbered red circles in figures", "Callouts; the legend beside or below each screenshot explains "
                                            "every number"],
        ["Note", "Additional information that helps you use a feature"],
        ["Tip", "A quicker or better way to do something"],
        ["Important", "Information you must read to avoid losing data or delaying a rescue"],
        ["Android app only", "A feature that works only in the installed Android app, not in a web browser"],
    ], [5.2, 10.7]),
    NOTE("All names, Victim IDs, phone numbers, locations and figures shown in the screenshots are fictional "
         "sample data (see Appendix D). Your screens will show the data of your own municipality."),

    # ── 3 ───────────────────────────────────────────────────────────────────
    H1("System Overview"),
    H2("User roles"),
    P("SurvAIve PH has four user roles. Each role has its own portal with its own navigation."),
    T("User roles", ["Role", "Who uses it", "Portal and device"], [
        ["Victim (registered)", "Community members who created a profile with a Victim ID and PIN",
         "Victim portal, mobile layout with bottom navigation"],
        ["Victim (guest)", "Anyone who needs help without an account", "Victim portal in guest mode; "
                                                                       "reports carry a lower trust level"],
        ["Field Responder", "Rescue team members deployed in the field", "Responder portal, mobile layout"],
        ["Response Agency", "MDRRMO, hospital/RHU, BFP, PNP and PCG personnel",
         "Agency portal, desktop layout with sidebar"],
        ["LGU Administrator", "LGU / MDRRMO command staff of a municipality",
         "Admin portal, desktop layout with sidebar"],
    ], [3.6, 6.5, 5.8]),
    H2("How the system works"),
    STEPS("A community member sends an SOS from the Victim portal (online, saved offline for later "
          "sending, or by SMS from the Android app).",
          "The system calculates an AI priority score, suggests an emergency category and routes the report to "
          "the response agencies that match the selected emergency services.",
          "Administrators and agencies see the SOS on the Command Center, receive a New SOS alert and "
          "acknowledge it.",
          "An administrator assigns a field responder, or a responder accepts the report from the Victim "
          "Queue.",
          "The responder updates the status (En Route, On Scene, Rescued or Cannot Reach) and shares their "
          "location while en route.",
          "The victim follows the progress on the Response Tracking screen and, after the rescue, rates the "
          "responder and the agency.",
          "Administrators use the accumulated data for reports, analytics, evacuation center management and "
          "policy recommendations."),
    H2("About the AI features"),
    P("SurvAIve PH uses AI to support people, not to replace them. The AI priority score, emergency category, "
      "mission briefings, note summaries, analytics and policy recommendations are advisory. Every AI output "
      "is labeled as AI-generated, shows why it was produced where possible, and can be confirmed, overridden "
      "or rejected by authorized staff. No SOS report is ever hidden or discarded by the AI."),
    IMPORTANT("Always verify AI suggestions against the full report and conditions on the ground before making "
              "operational decisions."),

    # ── 4 ───────────────────────────────────────────────────────────────────
    H1("System Requirements"),
    T("Device and software requirements", ["Item", "Victim and Responder", "Administrator and Agency"], [
        ["Recommended device", "Android smartphone (Android 7.0 or later) or any smartphone with a modern "
                               "browser", "Desktop or laptop computer"],
        ["Screen", "Mobile screen (portrait)", "1366 × 768 or larger; 1440 × 900 or larger recommended"],
        ["Browser", "Current Google Chrome, Microsoft Edge, Mozilla Firefox or Safari",
         "Current Google Chrome or Microsoft Edge"],
        ["Internet", "Required for live features; SOS can be saved offline and sent later",
         "Required"],
        ["Location (GPS)", "Allow location access so your SOS carries your position",
         "Not required"],
        ["Camera", "Responders: needed to scan evacuee QR codes", "Optional (QR scanning at evacuation centers)"],
        ["Sound", "Recommended for New SOS alerts and voice updates", "Recommended for New SOS alerts"],
    ], [3.4, 6.3, 6.2]),
    NOTE("SMS sending, status notifications on the lock screen and the Local Server option require the "
         "installed Android app."),

    # ── 5 ───────────────────────────────────────────────────────────────────
    H1("Getting Started"),
    H2("Opening SurvAIve PH"),
    P("SurvAIve PH runs in a web browser and as an installed Android app distributed by your LGU. Open the "
      "address or app provided by your LGU. The first screen is the landing page."),
    H2("Installing the app"),
    B("**Android app** — install the SurvAIve PH app provided by your LGU and allow location, notifications "
      "and (for SMS reports) SMS permissions when asked.",
      "**Web browser** — open the SurvAIve PH address. On a phone you can add it to the home screen from the "
      "browser menu (for example **Add to Home screen** or **Install app**) so it opens like an app."),
    H2("The landing page"),
    P("The landing page lets community members sign in with their profile, continue as a guest or create an "
      "account. Staff use **Authorized Personnel Login** at the bottom of the page."),
    F("s_landing"),
    T("Landing page options", ["Option", "Use it when"], [
        ["Sign In with Profile", "You already have a Victim ID and PIN. Verified accounts receive a higher "
                                 "trust score and full features."],
        ["Continue as Guest", "You need to send an SOS now and do not have an account. Guest reports work "
                              "offline but have a lower trust score."],
        ["Sign Up", "You want to create a verified profile for yourself and your household."],
        ["Authorized Personnel Login", "You are a field responder, response agency staff member or LGU "
                                       "administrator."],
    ], [5.0, 10.9]),

    # ── 6 ───────────────────────────────────────────────────────────────────
    H1("Signing In and Out"),
    H2("Creating a victim account (Sign Up)"),
    P("Creating an account takes three steps. Your profile helps responders find and help you faster and "
      "raises the priority of your reports."),
    STEPS("On the landing page tap **SIGN UP**.",
          "**Step 1 of 3** — enter your **Full Name** and **Contact Number**, then choose your **Province**, "
          "**Municipality / City**, **Barangay** and **Purok / Zone**.",
          "Scroll down and enter the **Number of Household Members**, tap any **Vulnerabilities** that apply "
          "(Elderly (60+), Person with Disability (PWD), Infant (0–2 years old), Pregnant or None) and, "
          "optionally, **Known Medical Conditions**.",
          "Enter your **Emergency Contact** (Contact Name, Relationship and Contact Number) and tap "
          "**Continue**.",
          "**Step 2 of 3** — enter a 6-digit PIN with the keypad and enter it again to confirm.",
          "**Step 3 of 3** — write down or save the **Victim ID** that is shown, then tap **Activate "
          "Account**."),
    F("v_signup_1"), F("v_signup_1b"), F("v_signup_2"), F("v_signup_3"),
    IMPORTANT("Your Victim ID (format VCT-XXXXXXXX) and PIN are your sign-in credentials. Keep them private and "
              "store the Victim ID where you can find it during an emergency. You can show it at any time "
              "from **Settings > My QR Code**."),
    H2("Signing in with your Victim ID and PIN"),
    STEPS("On the landing page tap **Sign In with Profile**.",
          "Type your **Victim ID** (VCT-XXXXXXXX).",
          "Enter your PIN with the on-screen keypad. The dots show how many digits you have entered.",
          "Tap **Sign In**."),
    F("v_login"),
    P("Tap **Help** on the sign-in screen for guidance on finding your Victim ID and what to do if you "
      "forgot your PIN."),
    F("v_login_help"),
    TIP("The last Victim ID used on the device is remembered, so you usually only need to enter your PIN."),
    H2("Continuing as a guest"),
    P("Guest mode lets anyone send an SOS without an account. It takes three short steps."),
    STEPS("On the landing page tap **Continue as Guest**.",
          "**Step 1 of 3 — Confirm Your Location.** Check the detected GPS location and tap **Confirm "
          "Location**. If GPS is not available or wrong, tap **Set location manually instead** and choose "
          "your province, municipality and barangay.",
          "**Step 2 of 3** — answer the simple check that confirms you are a real person (tap the emoji that "
          "matches the instruction).",
          "**Step 3 of 3** — read the disclaimer, tick the confirmation and tap the button to proceed. The "
          "guest Home screen opens."),
    F("v_guest_1"), F("v_guest_1b"), F("v_guest_2"), F("v_guest_3"),
    NOTE("Guest reports are marked Guest / Unverified and receive a lower trust level. Create a profile when "
         "you can to get priority rescue."),
    H2("Staff sign-in (Authorized Personnel Login)"),
    STEPS("On the landing page tap **Authorized Personnel Login**.",
          "Select your role: **Field Responder**, **Response Agency** or **Admin**.",
          "Select your jurisdiction (**Province** and **Municipality**).",
          "Enter your registered **Contact Number** and **Password**.",
          "Click **Sign In**. Your portal opens: the Responder Home, the Agency Command Center or the Admin "
          "Command Center."),
    F("s_staff_roles"), F("s_staff_form"),
    P("If the details are wrong, an error message appears above the form. Check the selected role and "
      "municipality, your contact number and your password, then try again."),
    F("s_staff_error"),
    NOTE("Staff accounts are created by an LGU administrator in **User Management**. Contact your administrator "
         "if you do not have an account or your account is inactive."),
    H2("Signing out"),
    STEPS("Open **Settings** (bottom navigation on mobile, or the sidebar footer on desktop).",
          "Tap **Sign Out** (guests tap **Exit Guest Mode**).",
          "Confirm in the dialog."),
    F("s_logout_dialog"),
    IMPORTANT("On a shared device always sign out after use. Reports that are still waiting to be sent stay "
              "saved on the device and are sent when you sign in again online."),

    # ── 7 ───────────────────────────────────────────────────────────────────
    H1("Interface Basics"),
    H2("Mobile layout (Victim and Responder)"),
    P("The Victim and Responder portals use a mobile layout with a header at the top and a bottom navigation "
      "bar with five tabs."),
    T("Bottom navigation tabs", ["Victim", "Responder", "Opens"], [
        ["Home", "Home", "The main dashboard"],
        ["SOS", "Queue", "Victim: SOS Center. Responder: Victim Queue"],
        ["Map", "Map", "Victim: evacuation centers map. Responder: Field Map"],
        ["AI", "AI", "Victim: AI Assistant. Responder: Field Response Assistant"],
        ["Settings", "Settings", "Profile, preferences, support and sign out"],
    ], [3.0, 3.0, 9.9]),
    H2("Desktop layout (Administrator and Agency)"),
    P("The Admin and Agency portals use a sidebar on the left, a top bar with the page title, a **Live** "
      "indicator and a light/dark switch, and the page content on the right. The sidebar footer contains "
      "**Settings** and **Sign Out**."),
    T("Administrator sidebar", ["Group", "Menu items"], [
        ["OVERVIEW", "Command Center"],
        ["OPERATIONS", "Victim Status, Rescue Updates, Emergency Report, Response Feedback"],
        ["RESOURCES", "Constituents, Evacuation Centers"],
        ["ASSESSMENT", "Barangays Comparison, SITREP"],
        ["INTELLIGENCE", "Situational Analytics, Policy Intelligence"],
        ["GOVERNANCE", "User Management, Audit Logs"],
        ["SYSTEM", "System Health"],
    ], [3.6, 12.3]),
    P("The Agency sidebar contains **Command Center**, **Victim Status**, **Emergency Reports**, **AI "
      "Situational Analytics**, **Service Feedback**, **Settings** and **Sign Out**."),
    H2("New SOS alerts"),
    P("When a new SOS arrives, administrators, agencies and on-duty responders receive a **NEW SOS ALERT** "
      "card with the person's name, barangay and time, an alarm sound and a red screen pulse. Click "
      "**Acknowledge SOS** to acknowledge the report and open it, or **Mute** to silence the alarm. Each "
      "user can turn the sound, visual pulse and notification card on or off in Settings (Chapter 15)."),
    H2("Light and dark appearance"),
    P("Every portal can be shown in a light or dark appearance. Use the sun and moon switch in the header "
      "(top right). Victims can also change it in **Settings > Account & Preferences > Appearance**. The "
      "landing, sign-in, sign-up and guest screens always use the dark appearance; all other screenshots in "
      "this manual use the light appearance."),
    F("v_home_dark"), F("a_command_center_dark"),
    H2("Common elements"),
    T("Common interface elements", ["Element", "Meaning"], [
        ["Live", "The page is receiving real-time updates"],
        ["Priority badges", "CRITICAL (red), HIGH (orange), MODERATE (yellow), LOW (gray); see Chapter 13"],
        ["Verified / Guest", "Whether the SOS came from a registered (verified) account or a guest"],
        ["SMS tag", "The SOS was received by SMS"],
        ["AI-generated labels", "Content produced by AI that must be verified by a person"],
        ["Refresh", "Reloads the data on the current page"],
        ["Print / Export", "Opens the browser print dialog, where you can print or save as PDF"],
    ], [4.0, 11.9]),
]
