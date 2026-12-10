from .dsl import *

BLOCKS = [
    H1("Field Responder Guide"),
    P("This chapter is for rescue team members. It explains how to manage your duty status, receive alerts, "
      "work the victim queue, carry out a rescue from acceptance to completion, use the field map and the "
      "Field Response Assistant, and record evacuee arrivals."),

    # 9.1
    H2("Responder Home"),
    P("The Home dashboard opens after you sign in. It greets you by name and shows your team, zone, duty "
      "status and the current workload."),
    F("r_home"),
    T("Responder Home elements", ["Element", "Description"], [
        ["Responder and duty badge", "Your name, unit and zone, and whether your account is ACTIVE"],
        ["Duty status", "ON DUTY (ready to receive rescue assignments) or STANDBY, with the button to switch"],
        ["Critical alerts", "Number of critical reports; tap **View Priority Queue** to open them"],
        ["Stat tiles", "ASSIGNED (victims in queue), RECENT (new emergencies), PENDING (awaiting action) and "
                       "RESCUED (confirmed rescued)"],
        ["Quick actions", "**View Queue**, **Open Map** and **Sync Data** (with the last sync time)"],
        ["AI Field Response Assistant", "Opens the assistant (section 9.7)"],
        ["My Response Ratings", "Your average rating from victims and the latest comment"],
        ["Scan Evacuee QR", "Records evacuee arrival at an evacuation center (section 9.8)"],
    ], [4.6, 11.3]),
    F("r_home_lower"),

    # 9.2
    H2("Going on duty and on standby"),
    P("You receive new rescue assignments only while you are **ON DUTY**."),
    STEPS("On the Home dashboard tap **Go Standby** to stop receiving new assignments.",
          "Confirm in the **Go Standby?** dialog. Your existing assignments are not removed.",
          "Tap **Go On Duty** when you are ready to receive assignments again."),
    F("r_standby_dialog"),

    # 9.3
    H2("New SOS alerts"),
    P("When a new SOS arrives while you are signed in, a **NEW SOS ALERT** card appears with the person's "
      "name, barangay and time, together with an alarm. Tap **Acknowledge SOS** to acknowledge the report, "
      "or **Mute** to silence the alarm."),
    F("r_alert"),

    # 9.4
    H2("Victim Queue"),
    P("Tap **Queue** in the bottom navigation. The header shows how many reports are critical and the total "
      "in your queue. Reports are sorted by AI priority."),
    STEPS("Use **Response Tracking** for active reports or **Incident History** for past reports.",
          "Filter by priority with **All**, **Critical**, **High** or **Moderate**.",
          "Each card shows the priority, Verified or Guest, the person's name, situation, barangay, number of "
          "people, time since the report and the victim's notes.",
          "Tap a card to open the Rescue Detail."),
    F("r_queue"), F("r_history"),

    # 9.5
    H2("Rescue Detail"),
    P("The Rescue Detail screen has everything you need for one rescue."),
    F("r_detail"),
    T("Rescue Detail sections", ["Section", "Description"], [
        ["Priority banner", "Priority level and whether the report is Verified or Guest"],
        ["AI Mission Briefing", "A one-paragraph summary of the incident with the priority factors that "
                                "produced the score (AI-generated; verify against the full report)"],
        ["VICTIM INFORMATION", "Location with coordinates, number of people, status, contact number and the "
                               "victim's own notes"],
        ["RESCUE ACTIONS", "Accept the assignment and update the rescue status"],
        ["FIELD NOTES", "Your notes, with **AI: Analyze Notes** to produce a structured summary"],
        ["Response Delay Intelligence", "Whether the response is on track and factors that may delay it "
                                        "(weather, distance, GPS freshness)"],
        ["AI Emergency Assessment", "AI priority, category and confidence, which you can confirm, override or "
                                    "reject"],
        ["Submit Report", "Saves your notes and assessment to the record"],
    ], [4.6, 11.3]),
    H3("Carrying out a rescue"),
    STEPS("Under **RESCUE ACTIONS** tap **Accept Assignment**.",
          "Tap **Acknowledge SOS** if the report has not yet been acknowledged.",
          "Tap **En Route** when you leave. **Location Sharing Active** appears and the victim can see your "
          "position and estimated arrival.",
          "Tap **On Scene** when you arrive.",
          "Tap **Rescued** when the person is safe, or **Cannot Reach** if you cannot get to them.",
          "Add field notes and tap **Submit Report**."),
    F("r_detail_actions"), F("r_detail_enroute"),
    P("Only the next valid status can be selected; the **Current** line shows the statuses already "
      "recorded. See section 13.2 for the allowed status changes."),
    IMPORTANT("Choose **Cannot Reach** only after you have tried to reach the location. The report stays "
              "visible to administrators so it can be reassigned."),
    H3("Field notes and AI summary"),
    STEPS("Type your observations under **FIELD NOTES**.",
          "Tap **AI: Analyze Notes**. The **AI NOTES SUMMARY** shows extracted facts (for example number "
          "rescued, conditions) and anything missing, such as the destination.",
          "Tap **Copy Draft** to copy the structured text, check it and complete any missing details."),
    F("r_detail_notes"),
    H3("Reviewing the AI emergency assessment"),
    P("The **AI Emergency Assessment** shows the AI priority, category and confidence and the information "
      "extracted from the report. Review it against what you see:"),
    B("**Confirm AI** — the assessment is correct.",
      "**Override** — choose the correct **Incident Type** and **Priority Tier**, optionally enter a reason "
      "and tap **Save Override**.",
      "**Reject** — the assessment is wrong or not applicable."),
    F("r_detail_ai_review"),

    # 9.6
    H2("Field Map"),
    P("Tap **Map** in the bottom navigation. The Field Map shows your position, active SOS reports colored "
      "by priority (Critical, High, Moderate), evacuation centers and hotspots in your zone. The counter shows "
      "how many people have been rescued. Tap a marker for details."),
    F("r_map"),

    # 9.7
    H2("Field Response Assistant"),
    P("Tap **AI** in the bottom navigation. The assistant has six tabs. All outputs are suggestions; you "
      "decide what to do."),
    T("Field Response Assistant tabs", ["Tab", "What it does"], [
        ["Briefings", "A short briefing for every active report in your queue, with its priority factors"],
        ["Priority", "Your queue ranked by urgency, with the points each factor added or subtracted (for "
                     "example status, people affected, senior or child victim, waiting time, unverified "
                     "report)"],
        ["Situation", "Active SOS count, team capacity, report clusters, unusual activity and recommendations"],
        ["Notes", "Type or dictate field observations and tap **Structure Notes** to turn them into a draft "
                  "rescue report; review it and use **Copy Draft to Clipboard**"],
        ["Mission", "A suggested response sequence for your active reports with distance and estimated travel "
                    "time"],
        ["Knowledge", "Searchable responder knowledge base of procedures (documentation, flood rescue, "
                      "medical, fire, communication, evacuation)"],
    ], [3.0, 12.9]),
    F("r_assistant_briefings"), F("r_assistant_priority"), F("r_assistant_situation"),
    F("r_assistant_notes"), F("r_assistant_mission"), F("r_assistant_knowledge"),
    NOTE("The assistant never dispatches, completes or deprioritizes a report by itself, and no report is ever "
         "hidden by the AI."),

    # 9.8
    H2("Recording evacuee arrivals (QR scanning)"),
    STEPS("On the Home dashboard, under **Scan Evacuee QR**, select the evacuation center.",
          "Tap the **Scan Evacuee QR** card. Allow camera access if asked.",
          "Point the camera at the evacuee's QR code (from the evacuee's **Settings > My QR Code**), or "
          "choose a QR image from the gallery.",
          "The arrival is recorded for the selected center."),
    F("r_qr_scanner"),

    # 9.9
    H2("Responder Settings"),
    P("Tap **Settings** in the bottom navigation."),
    B("**Responder Information** — your contact number, team ID, unit name, assigned zone, barangay, "
      "municipality and province.",
      "**Account & Preferences** — change your password and set **Notifications & Preferences**: "
      "**Appearance** and **Emergency Alerts** (Alert Sound, Visual Pulse, Notification, Alert Volume, Test "
      "Alert and Mute Alert).",
      "**Support & Information** and **Sign Out**."),
    F("r_settings"), F("r_settings_alerts"),
]
