from .dsl import *

BLOCKS = [
    # ── 12 ──────────────────────────────────────────────────────────────────
    H1("End-to-End Emergency Workflow"),
    P("This chapter follows one SOS through the whole system and shows who does what at each stage."),
    T("SOS lifecycle by role", ["Stage", "Victim", "Administrator / Agency", "Field Responder"], [
        ["1. Report", "Sends an SOS (online, saved offline or by SMS)", "Receives a New SOS alert; report appears "
         "on the Command Center and Victim Status", "On-duty responders receive a New SOS alert"],
        ["2. Triage", "Sees SOS Delivered and the AI priority score", "Reviews the AI score and category; "
         "acknowledges the report; agencies acknowledge or mark Unable", "Reviews briefings and priority ranking"],
        ["3. Assignment", "Sees Agency Acknowledged and Responder Assigned on the timeline",
         "Assigns a responder in Rescue Updates", "Accepts the assignment in Rescue Detail"],
        ["4. Response", "Tracks the responder on the map with voice updates", "Monitors the map, delay alerts "
         "and Rescue Updates", "Marks En Route (location shared), then On Scene"],
        ["5. Resolution", "Sees Rescue / Assistance Completed", "Monitors status; may mark rescued from Victim "
         "Status", "Marks Rescued or Cannot Reach; submits notes and assessment"],
        ["6. Evacuation", "Shows My QR Code at the evacuation center", "Records arrivals and occupancy",
         "Scans the evacuee QR code"],
        ["7. Feedback and reporting", "Rates the responder and the agency", "Reviews feedback; produces "
         "Emergency Report, SITREP, analytics and policy briefs", "Sees ratings on the Home dashboard"],
    ], [2.6, 4.2, 5.0, 4.1]),

    # ── 13 ──────────────────────────────────────────────────────────────────
    H1("Status and Priority Reference"),
    H2("Victim situation"),
    T("Current situation values", ["Situation", "Meaning", "Priority points"], [
        ["Trapped", "Cannot leave the location without help", "+30"],
        ["Injured", "Someone is hurt and needs medical help", "+20"],
        ["Missing", "A person cannot be found", "+15"],
        ["Stranded", "Isolated, for example by flood water, but not in immediate danger", "+10"],
        ["Safe / Need Supplies", "Safe but needs food, water, medicine or other supplies", "0"],
    ], [4.0, 9.0, 2.9]),
    H2("Rescue status"),
    T("Rescue status values", ["Status", "Set by", "Meaning"], [
        ["Pending", "System", "Report received; not yet acknowledged"],
        ["Acknowledged", "Administrator, agency or responder", "Someone has taken responsibility for the report"],
        ["En Route", "Responder", "The responder is travelling; location sharing is active"],
        ["On Scene", "Responder", "The responder has arrived"],
        ["Rescued", "Responder or administrator", "The person is safe; the rescue is complete"],
        ["Cannot Reach", "Responder", "The responder could not reach the location; the report can be reassigned"],
    ], [3.2, 4.8, 7.9]),
    T("Allowed rescue status changes", ["From", "Can change to"], [
        ["Pending", "Acknowledged"],
        ["Acknowledged", "En Route"],
        ["En Route", "On Scene or Cannot Reach"],
        ["On Scene", "Rescued or Cannot Reach"],
    ], [5.0, 10.9]),
    H2("AI priority score"),
    P("Every SOS starts with a base score of 50. Points are added or subtracted for the factors below. The "
      "displayed priority also increases the longer a report waits, and severe weather raises scores across "
      "the municipality."),
    T("Priority score factors", ["Factor", "Points"], [
        ["Base score", "+50"],
        ["Status: trapped / injured / missing / stranded", "+30 / +20 / +15 / +10"],
        ["People affected: 2–4 / 5–9 / 10 or more", "+5 / +15 / +25"],
        ["Senior victim / child victim", "+20 / +15"],
        ["Medical emergency", "+20"],
        ["Fire reported / evacuation required", "+15 each"],
        ["Structural collapse / flooding reported", "+10 each"],
        ["Unverified (guest) report", "−10"],
        ["Waiting time", "Increases with time since the report"],
        ["Weather risk: MODERATE / HIGH / EXTREME", "+10 / +20 / +30"],
    ], [10.4, 5.5]),
    T("Priority levels", ["Level", "Score", "Meaning"], [
        ["CRITICAL", "80 and above", "Life-threatening; respond immediately"],
        ["HIGH", "60 – 79", "Serious; respond as soon as possible"],
        ["MODERATE", "40 – 59", "Needs a response; not immediately life-threatening"],
        ["LOW", "Below 40", "Low urgency"],
    ], [3.0, 3.6, 9.3]),
    H2("Trust level"),
    T("Report trust level", ["Source", "Trust level", "Notes"], [
        ["Verified (registered profile)", "HIGH", "Profile details are attached automatically"],
        ["Guest", "Lower", "Marked Guest / Unverified; −10 priority points"],
        ["SMS", "Depends on the sender", "Marked with an SMS tag and the sender's number"],
    ], [4.6, 3.6, 7.7]),
    H2("Constituent and evacuation center status"),
    T("Constituent safety status", ["Status", "Meaning"], [
        ["Safe", "The person reported SAFE with Quick Safety Status"],
        ["Unsafe", "The person reported UNSAFE"],
        ["Unknown", "No status has been reported"],
    ], [3.6, 12.3]),
    T("Evacuation center status", ["Status", "Meaning"], [
        ["open / full / closed", "Availability shown to victims on the map"],
        ["Verified Safe / At Risk / Unsafe / Unverified", "Result of the latest safety assessment"],
        ["Can Accommodate / Near Capacity / Exceeds Capacity", "Capacity forecast result"],
    ], [7.0, 8.9]),

    # ── 14 ──────────────────────────────────────────────────────────────────
    H1("Offline Use and Synchronization"),
    P("SurvAIve PH is designed to keep working when the connection is poor or lost."),
    T("What works offline", ["Portal", "Offline behavior"], [
        ["Victim", "The SOS report can be filled in and saved on the phone; it is sent automatically when the "
                   "connection returns. The Android app can also send it by SMS. The AI Assistant works on the "
                   "device."],
        ["Responder", "The last loaded queue and details remain visible; status updates are retried when the "
                      "connection returns. Use **Sync Data** on the Home dashboard to refresh."],
        ["Administrator / Agency", "An internet connection is required. System Health shows reports still "
                                   "waiting in device queues."],
    ], [3.6, 12.3]),
    H2("Checking that a saved report was sent"),
    STEPS("Reconnect to mobile data or Wi-Fi.",
          "Keep the app open for a moment. Saved reports are sent automatically.",
          "Open **SOS > Incident History** and confirm the report now shows a reference number and status."),
    IMPORTANT("Do not uninstall the app or clear its data while reports are waiting to be sent; saved reports "
              "would be lost."),

    # ── 15 ──────────────────────────────────────────────────────────────────
    H1("Account Settings, Passwords and Alerts"),
    T("Where to find settings", ["Task", "Victim", "Responder", "Administrator / Agency"], [
        ["Change sign-in secret", "Settings > Account & Preferences > Security & Privacy > Change PIN",
         "Settings > Account & Preferences > Change Password", "Settings > Account & Security > Change "
                                                               "Password"],
        ["Appearance", "Header switch or Settings > Account & Preferences > Appearance", "Header switch or "
         "Settings > Notifications & Preferences > Appearance", "Top bar switch"],
        ["Emergency alerts", "—", "Settings > Notifications & Preferences > Emergency Alerts",
         "Settings > Emergency Alerts"],
        ["Personal details", "Settings > Personal Information", "Settings > Responder Information",
         "Settings > Account & Security (display name)"],
    ], [3.3, 4.6, 4.0, 4.0]),
    H2("Passwords and PINs"),
    B("Staff passwords must be at least 8 characters long.",
      "Use a password or PIN that others cannot guess and do not share it.",
      "If you forget a staff password, ask your LGU administrator to reset it in User Management.",
      "If you forget your victim PIN, contact your Barangay or Municipal DRRM office."),
    H2("Emergency alert options"),
    T("Emergency alert settings (staff)", ["Setting", "Effect"], [
        ["Emergency Sound / Alert Sound", "Plays an audio alarm when a new SOS is received"],
        ["Visual SOS Alert / Visual Pulse", "Flashes a red screen pulse when a new SOS arrives"],
        ["Notification Alert / Notification", "Shows the New SOS notification card"],
        ["Alert Volume", "Sets the alarm volume"],
        ["Test Alert", "Plays the full visual and audio alert so you can check it"],
        ["Mute Alert", "Stops the current audio and visual alert"],
    ], [5.4, 10.5]),

    # ── 16 ──────────────────────────────────────────────────────────────────
    H1("Security, Privacy and Responsible Use"),
    B("**Use your own account.** Every staff action is recorded in the Audit Logs under your name.",
      "**Sign out on shared devices** and lock your phone or computer when you leave it.",
      "**Protect personal data.** Victim names, contact numbers, locations and medical information are "
      "confidential. Use them only for the emergency response.",
      "**Verify AI output.** AI scores, categories, briefings and recommendations are advisory and must be "
      "checked by a person.",
      "**Report false SOS reports** with Flag Suspicious instead of deleting them, so they remain available for "
      "review.",
      "**Moderate feedback fairly.** Hide only comments that are abusive or expose personal information.",
      "**Send real emergencies only.** Guests confirm that their report is a real emergency before sending."),

    # ── 17 ──────────────────────────────────────────────────────────────────
    H1("Troubleshooting and FAQ"),
    T("Common problems", ["Problem", "What to do"], [
        ["I forgot my Victim ID", "Look for it where you saved it, or open Settings > My QR Code on a device "
                                  "that is still signed in. Otherwise contact your DRRM office."],
        ["My PIN or password is not accepted", "Check that you selected the correct role and municipality "
                                               "(staff) and re-enter it carefully. Ask your administrator to "
                                               "reset a staff password."],
        ["The app says Offline", "Check mobile data or Wi-Fi. You can still save an SOS; it is sent "
                                 "automatically when the connection returns."],
        ["My location is wrong or missing", "Turn on location (GPS) and allow location access for the app or "
                                            "browser. Guests can set the location manually."],
        ["I do not hear New SOS alerts", "Check that Emergency Sound / Alert Sound is on, the volume is up and "
                                         "the browser tab is allowed to play sound. Use Test Alert."],
        ["The responder is not shown on my tracking map", "The position appears only while the responder is En "
                                                          "Route. Reconnecting means the GPS signal is weak."],
        ["The QR scanner does not open", "Select an evacuation center first and allow camera access."],
        ["A page shows no data", "Check the Live indicator and your connection, then click Refresh."],
        ["SMS was not sent (Android)", "The report stays saved on the phone and is retried automatically. "
                                       "Check signal, SIM card and SMS permission."],
    ], [5.0, 10.9]),
    H2("Frequently asked questions"),
    T("Frequently asked questions", ["Question", "Answer"], [
        ["Do I need an account to ask for help?", "No. Use Continue as Guest. A verified profile gives your "
                                                  "report higher trust and priority."],
        ["Does the AI decide who gets rescued?", "No. The AI suggests a priority; people decide. No report is "
                                                 "ever hidden or discarded by the AI."],
        ["Can I send more than one SOS?", "Yes. Each report is tracked separately in Incident History."],
        ["Who can see my report?", "The administrators of your municipality, the agencies for the services you "
                                   "selected and the responders assigned to it."],
        ["Can I rate a rescue later?", "Yes. Completed responses stay in Post-Rescue Feedback until rated."],
    ], [5.4, 10.5]),

    # ── 18 ──────────────────────────────────────────────────────────────────
    H1("Glossary"),
    T("Glossary of terms", ["Term", "Definition"], [
        ["Acknowledge", "To take responsibility for an SOS report"],
        ["AI priority score", "A 0–100 score estimating urgency, shown with its factors"],
        ["BFP", "Bureau of Fire Protection"],
        ["Barangay", "The smallest administrative division in the Philippines"],
        ["Command Center", "The live operations dashboard of administrators and agencies"],
        ["DRRM / MDRRMO", "Disaster Risk Reduction and Management / Municipal DRRM Office"],
        ["Guest", "A user who sends an SOS without an account"],
        ["LGU", "Local Government Unit"],
        ["PCG", "Philippine Coast Guard"],
        ["PNP", "Philippine National Police"],
        ["Purok", "A zone or sub-division of a barangay"],
        ["QR code", "The personal code used to record evacuee check-in and check-out"],
        ["RHU", "Rural Health Unit"],
        ["SITREP", "Situation Report"],
        ["SOS", "An emergency request for help"],
        ["Sync", "Sending saved data to, or loading new data from, the server"],
        ["Victim ID", "The unique ID of a registered community member (VCT-XXXXXXXX)"],
    ], [4.0, 11.9]),

    # ── 19 ──────────────────────────────────────────────────────────────────
    H1("Support"),
    B("**Community members** — contact your Barangay DRRM Officer or the Municipal DRRM Office. In an "
      "emergency, send an SOS.",
      "**Responders and agency staff** — contact your LGU administrator for account, password and assignment "
      "questions.",
      "**Administrators** — check System Health first, then contact the team that maintains your SurvAIve PH "
      "installation."),
    P("When reporting a problem, include your role, the page name, the time and what you were doing."),
]


APPENDICES = [
    APPX("Appendix A. Role Permission Matrix"),
    T("Role permission matrix", ["Function", "Victim", "Guest", "Responder", "Agency", "Admin"], [
        ["Send SOS", "Yes", "Yes", "—", "—", "—"],
        ["Report safety status", "Yes", "Yes", "—", "—", "—"],
        ["Track own reports and rate responses", "Yes", "Yes", "—", "—", "—"],
        ["AI Assistant / Field Response Assistant", "Yes", "Yes", "Yes", "—", "—"],
        ["Evacuation centers map", "Yes", "Yes", "Field Map", "Command Center map", "Command Center map"],
        ["Receive New SOS alerts", "—", "—", "Yes", "Yes (own services)", "Yes"],
        ["Acknowledge SOS", "—", "—", "Yes", "Yes", "Yes"],
        ["Accept assignment and update rescue status", "—", "—", "Yes", "—", "—"],
        ["Assign responders", "—", "—", "—", "—", "Yes"],
        ["Victim Status", "—", "—", "—", "Yes", "Yes"],
        ["Mark rescued, flag, dismiss reports", "—", "—", "—", "Yes", "Yes"],
        ["Emergency report", "—", "—", "—", "Yes", "Yes"],
        ["Situational analytics", "—", "—", "—", "Yes", "Yes"],
        ["Feedback", "—", "—", "Own ratings", "Service Feedback", "Response Feedback (moderate)"],
        ["Constituents, evacuation centers", "—", "—", "QR arrivals", "—", "Yes"],
        ["Barangays Comparison, SITREP, Policy Intelligence", "—", "—", "—", "—", "Yes"],
        ["User Management, Audit Logs, System Health", "—", "—", "—", "—", "Yes"],
    ], [4.9, 1.5, 1.5, 2.3, 2.6, 3.1]),

    APPX("Appendix B. Screen Reference"),
    T("Screens and addresses", ["Role", "Screen", "Address (after #)"], [
        ["All", "Landing page", "/"],
        ["All", "Victim sign-in / Sign up / Guest", "/login, /signup, /guest"],
        ["Staff", "Authorized Personnel Login", "/staff-login"],
        ["Victim", "Home, SOS Center, SOS report", "/home, /sos, /sos/new"],
        ["Victim", "Incident History, Response Tracking", "/sos/history, /sos/tracking, /sos/<id>"],
        ["Victim", "Rescue feedback", "/sos/<id>/feedback"],
        ["Victim", "AI Assistant, Map, Settings", "/assistant, /map, /settings"],
        ["Responder", "Home, Victim Queue, Incident History", "/responder, /responder/queue, "
                                                               "/responder/queue/history"],
        ["Responder", "Rescue Detail", "/responder/rescue/<id>"],
        ["Responder", "Field Map, AI Assistant, Settings", "/responder/map, /responder/assistant, "
                                                            "/responder/settings"],
        ["Admin", "Command Center", "/admin"],
        ["Admin", "Victim Status, Rescue Updates", "/admin/victims, /admin/responders"],
        ["Admin", "Emergency Report, Response Feedback", "/admin/emergency-report, /admin/response-feedback"],
        ["Admin", "Constituents, Evacuation Centers", "/admin/constituents, /admin/evacuation-centers"],
        ["Admin", "Barangays Comparison, SITREP", "/admin/barangays-comparison, /admin/sitrep"],
        ["Admin", "Situational Analytics, Policy Intelligence", "/admin/situational-awareness, "
                                                                "/admin/policy-intelligence"],
        ["Admin", "User Management, Audit Logs", "/admin/staff, /admin/audit-logs"],
        ["Admin", "System Health, Settings", "/admin/system-health, /admin/settings"],
        ["Agency", "Command Center, Victim Status", "/agency, /agency/victims"],
        ["Agency", "Emergency Reports, AI Situational Analytics", "/agency/reports, /agency/analytics"],
        ["Agency", "Service Feedback, Settings", "/agency/service-feedback, /agency/settings"],
    ], [2.6, 6.3, 7.0]),

    APPX("Appendix C. Features Not Covered"),
    P("The following items exist in the system but are intentionally not described in the guides of this "
      "manual:"),
    T("Items not covered in this manual", ["Item", "Reason"], [
        ["Super Administrator portal (/superadmin)", "Placeholder screen only; no end-user functions are available yet"],
        ["Developer sign-in page (/dev)", "Development and testing tool; not for end users"],
        ["Login Credentials page (/admin/credentials)", "Not in the administrator menu; not part of normal "
                                                        "operations"],
        ["Admin Analytics page (/admin/analytics)", "Not in the administrator menu; its functions are covered by "
                                                    "Situational Analytics"],
        ["Android-only functions (SMS sending, status notifications)", "Described in text only because the "
                                                                       "screenshots were taken in a web browser"],
    ], [6.4, 9.5]),

    APPX("Appendix D. Sample Data Notice"),
    P("The screenshots in this manual were taken from the current version of SurvAIve PH running with a set "
      "of fictional sample data for the Municipality of Del Carmen, Surigao del Norte. All people, Victim IDs, "
      "contact numbers, reports, ratings and statistics are invented and do not describe real persons or "
      "events. No live records were created or changed to produce the screenshots."),

    APPX("Appendix E. Figure Index"),
    P("Every figure is available as a separate image file with the same file name in three folders of the "
      "project: **User_Manual_Screenshots** (annotated), **User_Manual_Screenshots_Unannotated** (original) "
      "and **User_Manual_Screenshots_Wireframe_low_fidelity** (low-fidelity wireframe)."),
    ("figindex",),
]
