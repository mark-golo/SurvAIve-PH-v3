from .dsl import *

BLOCKS = [
    H1("Camp Manager Guide"),
    P("This chapter is for staff assigned to manage one or more evacuation centers. The Camp Manager "
      "monitors and manages the daily operations of their assigned center: tracking evacuee arrivals "
      "and departures, recording welfare needs, managing relief inventory, and producing occupancy and "
      "welfare reports."),
    NOTE("A Camp Manager can only view and manage the evacuation center or centers that have been "
         "assigned to their account by an LGU Administrator."),

    H2("Dashboard"),
    P("The **Dashboard** is the first screen after signing in. It shows the name and occupancy "
      "percentage of the assigned center and four summary tiles: Total Registered, Checked In, "
      "Arrivals Today and Medical Needs."),
    F("cm_dashboard"),
    P("The occupancy bar under the center name turns green when utilization is below 60%, amber from "
      "60% to 85%, and red when above 85%. This gives an at-a-glance capacity status."),

    H2("Evacuee Management"),
    P("Tap **Evacuees** in the bottom navigation to open the Evacuee Management section. It has three "
      "tabs: **Evacuees**, **Households** and **Occupancy**."),

    H3("Evacuees tab"),
    P("The **Evacuees** tab lists every person registered at the center. Each row shows the evacuee's "
      "name, barangay, household size, vulnerability flags and check-in status. Use the search field "
      "to find a specific evacuee by name."),
    F("cm_evacuees"),
    STEPS("Tap **+ Register Evacuee** to add a new arrival manually.",
          "Fill in the evacuee's name, barangay, household size and any vulnerability flags.",
          "Tap **Save** to record the registration. The dashboard totals update immediately."),

    H3("Households tab"),
    P("The **Households** tab groups evacuees by family unit so you can see the full composition of "
      "each household — head of household, number of members and any special needs — in a single row."),
    F("cm_households"),

    H3("Occupancy tab"),
    P("The **Occupancy** tab shows a time-ordered log of arrivals and departures together with the "
      "running occupancy count. Use this to verify that QR-scanned events match what you observe on "
      "the ground."),
    F("cm_occupancy"),

    H2("Care Management"),
    P("Tap **Care** in the bottom navigation. The Care section has two tabs: **Welfare** and "
      "**Inventory**."),

    H3("Welfare Needs"),
    P("The **Welfare** tab shows which evacuees have flagged needs — food, water, medical care, "
      "psychosocial support, clothing, bedding or hygiene items. The list is sorted by priority so "
      "the most urgent cases appear first."),
    F("cm_welfare"),
    STEPS("Review the needs summary at the top of the page for a count per need category.",
          "Scroll down to see the individual evacuee cards. Each card lists the evacuee's name, "
          "barangay and the specific needs flagged.",
          "Tap a card to update the welfare status after the need has been addressed."),

    H3("Relief Inventory"),
    P("The **Inventory** tab shows the quantity of each relief item available at the center. Items "
      "are grouped by category: food and water, non-food items and medical supplies."),
    F("cm_inventory"),
    TIP("Quantities are updated manually. Tap any item row and use the **+** and **−** buttons to "
        "adjust the count after distributing or restocking."),

    H2("Evacuation Reports"),
    P("Tap **Reports** in the bottom navigation. Choose the reporting period, then tap "
      "**Generate Report** to build the occupancy and welfare summary for the assigned center. Use "
      "**Print / Export** to print the report or save it as a PDF."),
    F("cm_reports"),
    P("The report covers: total registered, total checked in and checked out, peak occupancy, "
      "arrivals and departures by day, and welfare needs counts by category."),

    H2("Settings"),
    P("Tap **Settings** in the bottom navigation to access your account profile, security options, "
      "and notification preferences. The page shows your name, assigned role and center. Use "
      "**Account & Security** to update your display name or change your password, and "
      "**Emergency Alerts** to configure alert sounds and notifications."),
    F("cm_settings"),
    TIP("To change between light and dark appearance, use the sun and moon switch in the top header."),
]
