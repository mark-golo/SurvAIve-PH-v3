from .dsl import *

BLOCKS = [
    H1("LGU Administrator Guide"),
    P("This chapter is for LGU and MDRRMO command staff. Administrators see all reports of their "
      "municipality and manage people, resources, reports and accounts. The pages are described in the order "
      "of the sidebar."),

    # 10.1
    H2("Command Center"),
    P("The Command Center is the first page after sign-in. It combines the live operational summary, the map "
      "and the latest reports on one screen."),
    F("a_command_center"),
    T("Command Center areas", ["Area", "Description"], [
        ["Operational summary", "Tiles for ACTIVE, CRITICAL, UNASSIGNED and RESCUED reports, RESPONDERS on "
                                "duty and evacuation centers needing attention (EVAC. ATTN.)"],
        ["LIVE STATS", "Today's figures; the calendar button opens the Daily Report History"],
        ["Live map", "SOS reports (verified and guest), evacuation centers and responder positions; use + and "
                     "− to zoom and click a marker for details"],
        ["WEATHER RISK", "Current weather risk for the municipality (LOW, MODERATE, HIGH or EXTREME) and how "
                         "much it raises priority scores"],
        ["RESOURCE FORECAST", "Active reports compared with responder capacity (NORMAL, ELEVATED, AT RISK or "
                              "OVERWHELMED) with a recommendation"],
        ["DELAY ALERTS", "Reports that are waiting longer than expected (Minor or Critical Delay)"],
        ["RECENT REPORTS", "The latest reports with name, barangay and priority or status"],
    ], [4.2, 11.7]),
    P("Click the calendar button beside **LIVE STATS** to open the **Daily Report History**, which keeps a "
      "daily snapshot of the statistics. Data is saved automatically on each sync."),
    F("a_cmd_history"),
    H3("Responding to a New SOS alert"),
    P("A new SOS shows a **NEW SOS ALERT** card in the top-right corner, plays an alarm and pulses the screen "
      "red. The number of unacknowledged alerts is shown in the sidebar."),
    STEPS("Read the name, barangay and time on the card.",
          "Click **Acknowledge SOS**. The report status changes to Acknowledged and the victim sees it on the "
          "Response Tracking timeline.",
          "Click **Mute** to stop the alarm while you review the report; the card stays until you "
          "acknowledge it.",
          "Open **Rescue Updates** to assign a responder (section 10.3)."),
    F("a_alert"),

    # 10.2
    H2("Victim Status"),
    P("**Victim Status** (page title **Affected Person Status**) shows the real-time safety status of all "
      "SOS reports in the municipality."),
    STEPS("Search by name, or choose a barangay in **All Barangays**.",
          "Use the filter chips **All**, **Critical**, **Verified**, **Guest**, **Dismissed** and **SMS**.",
          "Read each row: name, priority status, barangay, time, AI score, Verified or Guest, rescue status "
          "and who confirmed the report (name, Admin or Agency, and time).",
          "Use the row actions: **Mark Rescued**, **Flag Suspicious**, **View on Map**, **Dismiss** or "
          "**Remove from view**."),
    F("a_victims"), F("a_victims_sms"),
    NOTE("Reports received by SMS carry an SMS tag with the sender's number. Dismissed and flagged reports are "
         "kept and can be reviewed with the **Dismissed** filter."),

    # 10.3
    H2("Rescue Updates"),
    P("**Rescue Updates** is where you follow every rescue and assign responders."),
    STEPS("Choose the date range: **Today**, **Last 7 Days**, **Last 30 Days** or **Custom**.",
          "Filter by status: **All**, **En Route**, **On Scene**, **Rescued** or **Cannot Reach**.",
          "In the **RESCUE STATUS FEED**, find the report and choose a responder in the **Assign** list.",
          "Check the **RESCUE TEAMS** list for each responder's status and zone."),
    F("a_rescue_updates"), F("a_rescue_assign"),

    # 10.4
    H2("Emergency Report"),
    P("**Emergency Report** produces the **Emergency Response Summary Report** for the municipality."),
    STEPS("Choose the period (**Today**, **Last 7 Days**, **Last 30 Days** or **Custom**).",
          "Click **Generate Report**.",
          "Review the sections: I. Summary Statistics, II. Priority Breakdown, III. Barangay Breakdown (Top 10) "
          "and IV. All Barangays with rescue rates.",
          "Click **Print / Export** to print the report or save it as PDF."),
    F("a_emergency_report"),

    # 10.5
    H2("Response Feedback"),
    P("**Response Feedback** shows the ratings and comments victims gave after completed rescues: Total "
      "Feedback, Avg Responder Rating, Avg Agency Rating and Satisfaction Rate (ratings of 4 stars or more)."),
    STEPS("Filter by type (**All**, **Responder Feedback**, **Agency Feedback**), date and rating.",
          "Read each entry: SOS reference, incident date, victim, type, rating and comment.",
          "Use the moderation actions to **Flag** or **Hide** an inappropriate comment."),
    F("a_response_feedback"),

    # 10.6
    H2("Constituents"),
    P("The **Constituent Registry** lists the registered community members with their Victim ID, contact "
      "number, barangay, household size, vulnerabilities, safety status (Safe, Unsafe or Unknown) and how they "
      "were registered (Self-Registered or Admin-Entered)."),
    STEPS("Use the search box and the barangay and status filters to find people.",
          "Click **Export CSV** to download the registry as a spreadsheet file.",
          "Use the row actions to edit or remove an entry."),
    F("a_constituents"),
    H3("Adding a constituent without a smartphone"),
    STEPS("Click **Manual Entry**.",
          "Enter **Full Name**, **Contact Number**, **Barangay**, household count and vulnerabilities.",
          "Click **Save Entry**. The person appears in the registry as Admin-Entered."),
    F("a_constituents_add"),

    # 10.7
    H2("Evacuation Centers"),
    P("**Evacuation Centers** has seven tabs for managing shelters."),
    T("Evacuation Centers tabs", ["Tab", "Purpose"], [
        ["Overview", "Totals (centers, safe, at risk, unsafe, full or near capacity, capacity, evacuees, "
                     "available spaces), status distribution, overall occupancy and map"],
        ["Evacuation Centers", "List of centers with capacity, occupancy, overall status and last verification; "
                               "add, edit or delete centers"],
        ["Safety Assessment", "Record a safety assessment: safety, operational and accessibility status, hazard "
                              "report and assessment source"],
        ["Occupancy & Resources", "Update occupancy, record evacuee arrivals and departures and manage resources "
                                  "for a center"],
        ["AI Insights", "Evacuation recommendation engine (best center for a location) and capacity forecast"],
        ["Center Comparison", "Compare centers by capacity, availability and suitability"],
        ["Evacuation History", "Past evacuation events and the number of evacuees per center"],
    ], [4.2, 11.7]),
    F("a_evac_overview"), F("a_evac_centers"),
    H3("Adding an evacuation center"),
    STEPS("Open the **Evacuation Centers** tab and click **Add Center**.",
          "Enter the **Name**, address, barangay, **Max Capacity**, contact number, **Latitude** and "
          "**Longitude**.",
          "Save the center. It appears on the maps of victims and responders."),
    F("a_evac_add"),
    H3("Recording a safety assessment"),
    STEPS("Open **Safety Assessment** and select the evacuation center.",
          "Set the **Safety Status**, **Operational Status** and **Accessibility Status**.",
          "Describe any hazards in **Hazard Report** and enter the **Assessment Source** (for example field "
          "inspection).",
          "Click **Save Assessment & Verify**."),
    F("a_evac_assessment"),
    H3("Updating occupancy and recording arrivals"),
    STEPS("Open **Occupancy & Resources** and select the evacuation center.",
          "Review and update the current occupancy.",
          "Under **Evacuees Arrived** record an arrival by scanning the evacuee's QR code, choosing a QR image or "
          "entering the Victim ID. Use the departed section the same way when evacuees leave.",
          "Add or update resources (name, quantity and unit)."),
    F("a_evac_occupancy"), F("a_evac_arrival"),
    H3("AI Insights, comparison and history"),
    P("In **AI Insights**, enter a victim's latitude and longitude and click **Generate Recommendation** to "
      "find the most suitable center based on safety, capacity, accessibility and distance. Use **Capacity "
      "Forecast** with the projected number of incoming evacuees to predict whether a center will exceed its "
      "capacity."),
    F("a_evac_ai"), F("a_evac_compare"), F("a_evac_history"),

    # 10.8
    H2("Barangays Comparison"),
    P("The **Barangays Comparison Report** is a decision-oriented overview of all barangays."),
    STEPS("Choose the period and click **Generate Report**.",
          "Review I. Municipal Summary, II. Barangay Comparison Table (affected, safe, not safe, critical, "
          "assistance, resolved, pending, average hours and resolution rate), III. Visual Analytics and IV. "
          "Barangay Priority.",
          "Click **Print / Export** to print or save as PDF."),
    F("a_brgy_compare"), F("a_brgy_compare_charts"),

    # 10.9
    H2("SITREP"),
    P("**SITREP** produces the **Municipality Disaster Situation Report** for the selected period: summary "
      "statistics, barangay breakdown with status (Critical, Active or Stable), the barangay severity heatmap "
      "and analysis (most affected barangays, response activities and critical incidents). Click **Generate "
      "Report**, then **Print / Export**."),
    F("a_sitrep"), F("a_sitrep_analysis"),

    # 10.10
    H2("Situational Analytics"),
    P("**Situational Analytics** aggregates the SOS reports of all barangays. The summary tiles show Total "
      "Zones, Critical Clusters, Surge Zones and reports Awaiting Rescue. Click **Refresh** to update."),
    T("Situational Analytics tabs", ["Tab", "Content"], [
        ["Zone Analysis", "SOS cluster list by barangay and GPS cluster map. Zones are classified as CRITICAL "
                          "CLUSTER (8+ SOS or 50%+ critical), SURGE ZONE (3+ reports in 30 minutes), HIGH RISK "
                          "(3+ SOS or average score of 65 or more) or ACTIVE (1–2 SOS)"],
        ["AI Insights", "AI-detected patterns and anomalies with their evidence"],
        ["Delay Intel", "Delayed incidents and stale-report rates"],
        ["Community Safety", "Community safety status from the constituents' reported status"],
    ], [3.6, 12.3]),
    F("a_sa_zones"), F("a_sa_ai"), F("a_sa_delay"), F("a_sa_safety"),
    NOTE("Zone classifications come from AI-scored SOS reports and may not reflect verified ground conditions. "
         "Confirm with field personnel before acting."),

    # 10.11
    H2("Policy Intelligence"),
    P("The **Policy Intelligence Center** turns the system's records into evidence-based policy "
      "recommendations for disaster governance."),
    STEPS("Review the situation tiles (active SOS reports, unresolved, on duty, identified issues, policy "
          "areas, priority interventions and under review).",
          "Read each **Recommended Policy Intervention**: priority, policy area, finding and evidence. Click "
          "**Show full recommendation** for the full text.",
          "Set the status of each recommendation: **Draft**, **Under Review**, **Approved**, **Rejected** or "
          "**For Monitoring**.",
          "Click **Generate Policy Brief** to produce a brief with an executive summary, policy basis and data "
          "limitations, then **Print / Save PDF**.",
          "Use the **Policy Knowledge Base** at the bottom to ask a question or pick a suggested query."),
    F("a_policy"), F("a_policy_card"), F("a_policy_brief"), F("a_policy_kb"),
    IMPORTANT("AI-generated recommendations are advisory drafts. They are not official LGU policy and require "
              "data validation, stakeholder consultation and legal review before adoption."),

    # 10.12
    H2("User Management"),
    P("**User Management** (page title **Staff Management**) manages staff accounts in three tabs: **Admin**, "
      "**Agencies** and **Responders**. Each tab shows Total, Active and Inactive counts and the list of "
      "accounts with their status."),
    STEPS("Choose the tab for the type of account.",
          "Click the add button (**Add Admin**, **Add Agency** or **Add Responder**).",
          "Fill in the form. Responders need **Full Name**, contact number, password, **Team ID**, **Unit "
          "Name**, **Assigned Zone** and **Assigned Barangay**; agencies need the **Agency Type**.",
          "Save the account. Use the row actions to edit, activate or deactivate an account.",
          "Click **Sync to Cloud** to push local changes to the online database when needed."),
    F("a_staff"), F("a_staff_agencies"), F("a_staff_responders"), F("a_staff_add"),
    NOTE("Staff sign in with the contact number and password set here. Give each person their own account; do "
         "not share accounts."),

    # 10.13
    H2("Audit Logs"),
    P("**Audit Logs** is the system-wide audit trail of sensitive operations: date and time, user, role or "
      "agency, action performed, affected record and details. Filter by role (**All Roles**, **Admin**, "
      "**Responder**, **Response Agency**) and date range, and click **Refresh** to update."),
    F("a_audit"),

    # 10.14
    H2("System Health"),
    P("**System Health** shows the real-time status of the core services: Network, Supabase connection, "
      "Realtime subscriptions, pending SOS in the offline queue, failed SOS with permanent errors, pending AI "
      "review queue and app version. Click the check button to run the checks again."),
    F("a_system_health"),
    TIP("If Pending SOS stays above zero, check the network connection of the devices that are still sending "
        "queued reports."),

    # 10.15
    H2("Administrator Settings"),
    P("Click **Settings** in the sidebar footer."),
    B("**Account & Security** — change your display name (**Save Name**) and your password.",
      "**Emergency Alerts** — turn **Emergency Sound**, **Visual SOS Alert** and **Notification Alert** on or "
      "off, set the **Alert Volume** and use the **Alert Controls** to test or mute alerts.",
      "**Appearance** and **Support & Information**."),
    F("a_settings"),
]
