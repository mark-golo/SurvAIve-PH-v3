from .dsl import *

BLOCKS = [
    H1("Response Agency Guide"),
    P("This chapter is for staff of response agencies: MDRRMO, hospitals and rural health units, the Bureau "
      "of Fire Protection (BFP), the Philippine National Police (PNP) and the Philippine Coast Guard (PCG). An "
      "agency sees the SOS reports of its municipality that request its service."),
    T("Emergency services and agencies", ["Service selected by the victim", "Agency that receives it"], [
        ["Disaster", "MDRRMO"],
        ["Medical", "Hospital / Rural Health Unit"],
        ["Fire", "BFP"],
        ["Crime / Security", "PNP"],
        ["Maritime", "PCG"],
    ], [7.9, 8.0]),

    H2("Agency Command Center"),
    P("The Agency Command Center has the same layout as the administrator's (section 10.1) but shows only the "
      "reports routed to your agency: the operational summary, live stats, live map, weather risk, resource "
      "forecast, delay alerts and recent reports."),
    F("g_command_center"),
    H3("New SOS alerts"),
    P("When a new SOS that requests your service arrives, a **NEW SOS ALERT** card appears with an alarm. Click "
      "**Acknowledge SOS** to acknowledge it or **Mute** to silence the alarm."),
    F("g_alert"),

    H2("Victim Status and incident acknowledgment"),
    P("**Victim Status** (page title **Affected Person Status**) starts with the **Incident Acknowledgment** "
      "panel, which lists the pending incidents awaiting your agency's action, followed by the Victim Status "
      "table."),
    STEPS("Review each pending incident: reference, name, barangay, time, AI category, confidence and any "
          "delay warning.",
          "Click **Acknowledge** to accept responsibility for the incident. It is marked as acknowledged by your "
          "agency.",
          "Click **Unable** if your agency cannot respond. Enter the reason (for example no available unit in "
          "the area) and click **Confirm Unable**. The incident stays pending for the other agencies and the "
          "administrator.",
          "Use the **Victim Status** table below in the same way as described in section 10.2."),
    F("g_victims"), F("g_victims_unable"),

    H2("Emergency Reports"),
    P("**Emergency Reports** produces the Emergency Response Summary Report for your agency's incidents. "
      "Choose the period, click **Generate Report** and use **Print / Export** to print or save as PDF."),
    F("g_reports"),

    H2("AI Situational Analytics"),
    P("**AI Situational Analytics** shows the victim status distribution, AI priority distribution, reports "
      "over the last 7 days (guest and verified), the verified rate and the spam / false report indicator, "
      "followed by AI-assisted situational awareness by barangay (same zone classifications as section 10.10)."),
    F("g_analytics"),
    NOTE("A guest-report ratio below 60% is considered acceptable. A high guest ratio may indicate spam "
         "activity."),

    H2("Service Feedback"),
    P("**Service Feedback** shows the average rating victims gave your agency, the number of reviews, the "
      "distribution by stars and each review with its date, SOS reference and barangay."),
    F("g_feedback"),

    H2("Agency Settings"),
    P("Click **Settings** in the sidebar footer. The page shows your agency profile and type and offers the "
      "same **Account & Security** and **Emergency Alerts** settings as the administrator (section 10.15)."),
    F("g_settings"),
    TIP("To change between light and dark appearance, use the sun and moon switch in the top bar."),
]
