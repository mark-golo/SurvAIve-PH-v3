from .dsl import *

BLOCKS = [
    H1("Victim Guide"),
    P("This chapter is for community members. It explains how to report your status, send an SOS, follow "
      "the response, use the AI Assistant and the evacuation map, rate the response and manage your "
      "settings. Guest users can use most of these features; the differences are listed in section 8.11."),

    # 8.1
    H2("Home screen"),
    P("The Home screen opens after you sign in. It gives you the SOS button, your current conditions and "
      "shortcuts to the most important tools."),
    F("v_home"),
    T("Home screen elements", ["Element", "Description"], [
        ["Profile and account badge", "Your name, barangay and account type (VERIFIED or GUEST)"],
        ["Theme switch", "Switches between light and dark appearance"],
        ["Status chips", "Connection (Online / Offline), GPS status and battery level"],
        ["SOS button", "Hold for 3 seconds to open the SOS report"],
        ["Weather", "Live weather for your barangay: conditions, wind, humidity and precipitation"],
        ["Quick Safety Status", "Hold SAFE or UNSAFE for 3 seconds to report your status to the LGU"],
        ["Local Map / AI Assistant", "Shortcuts to the evacuation map and the AI Assistant"],
        ["Emergency Tip", "A short safety reminder"],
    ], [4.6, 11.3]),
    F("v_home_lower"),

    # 8.2
    H2("Reporting your safety status"),
    P("Use **Quick Safety Status** to tell the LGU whether you are safe. Your status appears to "
      "administrators in the Constituent Registry and Victim Status pages."),
    STEPS("On the Home screen find **QUICK SAFETY STATUS**.",
          "Press and hold **SAFE** or **UNSAFE** for 3 seconds until the progress ring completes.",
          "If you report **UNSAFE**, a suggestion appears. Tap **Submit SOS Report** if you need rescue, or "
          "**Dismiss** if you do not need rescue right now."),
    F("v_home_unsafe"),
    NOTE("Reporting UNSAFE does not by itself request a rescue. Send an SOS report when you need help."),

    # 8.3
    H2("Sending an SOS"),
    H3("Opening the SOS report"),
    P("You can open the SOS report in three ways:"),
    B("Hold the red **SOS** button on the Home screen for 3 seconds.",
      "Tap **SOS** in the bottom navigation, then **Send Emergency SOS**.",
      "Tap **Submit SOS Report** after reporting UNSAFE, or **Use in SOS Report** in the AI Assistant."),
    F("v_home_sos_hold"),
    H3("Filling in the SOS report"),
    P("Your profile information and GPS location are filled in automatically. The banner at the top shows "
      "your trust level (Verified Report – Trust: HIGH for registered users)."),
    STEPS("Under **EMERGENCY SERVICE**, tap every service you need: **DISASTER**, **MEDICAL**, **FIRE**, "
          "**CRIME / SECURITY** or **MARITIME**. At least one service is required.",
          "Under **EMERGENCY STATUS**, choose your **Current Situation**: Trapped, Injured, Missing, Stranded "
          "or Safe / Need Supplies.",
          "Under **PEOPLE & LOCATION**, enter the **Number of People** who need help and check the GPS "
          "location and address.",
          "Under **VICTIM AGE GROUP**, tap **Child** (under 18), **Adult** (18–59) or **Senior** (60+).",
          "Optionally type **Notes** describing landmarks, injuries or special needs, or tap **Speak** to "
          "dictate them.",
          "Review the **AI ANALYSIS** hint, if shown, then tap **Send Emergency SOS**."),
    F("v_sos_form"), F("v_sos_form_notes"),
    TIP("Notes in English, Filipino or Bisaya are all understood. Mention landmarks (school, chapel, "
        "bridge), the floor you are on and anyone who cannot walk."),
    H3("After sending"),
    P("The **SOS Delivered** screen confirms that the report reached the system and shows its **AI Priority "
      "Score**. Tap **Track Response** to follow the response, **View My Reports** to open your history or "
      "**Return to Home**."),
    F("v_sos_sent"),
    IMPORTANT("Stay where you are if it is safe, keep your phone charged and keep the app open if you can. "
              "Responders use the location in your report."),

    # 8.4
    H2("Sending an SOS without internet"),
    P("When there is no internet connection, the SOS report shows an **Offline Mode** banner. You can still "
      "fill in and send the report."),
    STEPS("Fill in the SOS report as usual.",
          "Tap the save button (**Save & Send When Online** in the browser). In the Android app you can "
          "also send the report by SMS if there is cellular signal, or choose **Save Only (Sync When "
          "Online)**.",
          "The confirmation screen shows that the report is saved on the phone and pending sync. It is sent "
          "automatically when the connection returns."),
    F("v_sos_offline"), F("v_sos_offline_save"), F("v_sos_saved"),
    ANDROID("SMS sending uses your SIM card and standard SMS charges may apply. If the SMS cannot be sent "
            "(no signal, no SIM or permission denied), the report stays safely saved on the phone and is "
            "retried automatically."),

    # 8.5
    H2("SOS Center"),
    P("Tap **SOS** in the bottom navigation to open the SOS Center. It shows an overview of your reports and "
      "links to the SOS management screens."),
    F("v_sos_center"),
    T("SOS Center", ["Item", "Description"], [
        ["Send Emergency SOS", "Opens a new SOS report"],
        ["Emergency Overview", "Counts of your Active, Acknowledged, In Progress and Completed reports"],
        ["Response Tracking", "Your active SOS reports and their live progress"],
        ["Incident History", "All your SOS records"],
        ["Post-Rescue Feedback", "Completed responses you can rate"],
    ], [4.6, 11.3]),

    # 8.6
    H2("Incident History"),
    P("**Incident History** lists all your SOS reports with their reference number (SOS-XXXXX), priority, "
      "situation, barangay, AI category, review status, rescue status and date. Use the tabs **All**, "
      "**Active**, **Acknowledged** and **Completed** to filter the list. Tap a record to open it."),
    F("v_history"),

    # 8.7
    H2("Tracking the response"),
    STEPS("Open **SOS > Response Tracking** and tap an active report (or tap **Track Response** after "
          "sending).",
          "Read the report summary and the **Response Delay Intelligence** indicator (for example On Track).",
          "When a responder is en route, **TRACK MY RESPONDER** shows the responder on the map with the "
          "straight-line distance and the estimated travel time by road.",
          "Voice updates read status changes aloud. Use **Mute** to silence them and **EN**, **FIL** or "
          "**Bisaya** to choose the language.",
          "Scroll down to the **RESPONSE TIMELINE** to see each step: SOS Submitted, Report Received by "
          "System, Agency Acknowledged, Responder Assigned, Responder En Route, Responder On Scene and Rescue "
          "/ Assistance Completed."),
    F("v_tracking_list"), F("v_tracking_detail"), F("v_tracking_timeline"),
    NOTE("The responder's position appears only while the responder is en route and sharing location. If the "
         "GPS signal is weak the map shows Reconnecting."),

    # 8.8
    H2("Post-Rescue Feedback"),
    P("After a rescue is completed you are asked to rate the response. Your feedback helps improve the "
      "quality, responsiveness and effectiveness of emergency services."),
    STEPS("Open **SOS > Post-Rescue Feedback** and tap **Rate Response** on a completed report, or tap "
          "**Review Now** on the feedback prompt of a completed report.",
          "Under **Rate the Responder**, choose 1 to 5 stars and optionally add a comment.",
          "Under **Rate the Agency**, choose 1 to 5 stars and optionally add a comment.",
          "Tap **Submit Feedback** (or **Skip for now** to rate later)."),
    F("v_feedback_list"), F("v_feedback_prompt"), F("v_feedback_form"), F("v_feedback_done"),
    NOTE("Each report can be rated once. Administrators can moderate comments that are abusive or contain "
         "personal information."),

    # 8.9
    H2("AI Assistant"),
    P("The AI Assistant helps you describe your emergency in your own words and prepares an SOS draft for "
      "you to review. It understands English, Filipino and Bisaya."),
    STEPS("Tap **AI** in the bottom navigation.",
          "Under **DESCRIBE YOUR EMERGENCY**, type what is happening.",
          "Tap **Analyze Situation**.",
          "Review the **AI Interpretation**: emergency type, who needs help and how many. Tap the "
          "explanation link to see why the AI reached this assessment.",
          "Answer any **Helpful details to add**, optionally add a nearby landmark, and read the safety "
          "instructions (choose **EN**, **FIL** or **Bisaya**).",
          "Tap **Use in SOS Report** to open the SOS report pre-filled with the draft. Review it and send."),
    F("v_assistant"), F("v_assistant_result"), F("v_assistant_why"), F("v_assistant_instructions"),
    IMPORTANT("If you are in immediate danger, skip the assistant and tap **Send SOS now**. The AI never sends a "
              "report by itself — you review everything before sending."),

    # 8.10
    H2("Evacuation centers map"),
    P("Tap **Map** in the bottom navigation to see your location and the evacuation centers near you. The "
      "banner shows the nearest shelter and its distance. Each center in the list shows its barangay, "
      "distance and status (open, full or closed)."),
    STEPS("Tap **Find Nearest Safe Evacuation Center**.",
          "Review the recommended center and the alternatives.",
          "Tap **Show Route** to draw the route on the map, or **Navigate** to open turn-by-turn navigation.",
          "Tap any shelter on the map or in the list for details."),
    F("v_map"), F("v_map_finder"), F("v_map_route"),

    # 8.11
    H2("Victim Settings"),
    P("Tap **Settings** in the bottom navigation."),
    F("v_settings"),
    T("Victim Settings sections", ["Section", "What you can do"], [
        ["My QR Code", "Show your personal QR code. Present it to evacuation center personnel for check-in and "
                       "check-out. Double-tap the code to enlarge it."],
        ["Personal Information", "View the details of your profile"],
        ["Account & Preferences", "Security & Privacy (Change PIN, Local Server) and Notifications & "
                                  "Preferences (Appearance: Light Mode)"],
        ["Support & Information", "Help & Support, About SurvAIve PH, and Terms & Privacy Policy"],
        ["Sign Out", "Sign out of the app"],
    ], [4.6, 11.3]),
    F("v_settings_qr"), F("v_settings_account"), F("v_settings_personal"),
    H3("Changing your PIN"),
    STEPS("Open **Settings > Account & Preferences > Security & Privacy > Change PIN**.",
          "Enter your **Current PIN**, the new PIN and **Confirm New PIN**.",
          "Tap **Change PIN**."),
    H3("Local Server"),
    P("During an internet outage your LGU may run a local server reachable over Wi-Fi. If your LGU gives you "
      "an IP address, enter it under **Security & Privacy > Local Server** and tap **Save**. Leave it "
      "unchanged otherwise."),

    # 8.12
    H2("Guest mode differences"),
    P("Guests use the same Home, SOS, Map and AI screens with these differences:"),
    B("The header shows a **GUEST** badge and reports are marked Guest / Unverified with a lower trust level.",
      "Guests enter their details in the SOS report themselves because there is no profile to auto-fill.",
      "Settings shows **Create a verified profile for priority rescue** and **Exit Guest Mode** instead of "
      "My QR Code and Sign Out."),
    F("v_guest_home"), F("v_guest_sos"), F("v_guest_settings"),
]
