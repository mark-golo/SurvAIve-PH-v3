"""
SurvAIve PH - Mesh Content Removal
Removes mesh communication documentation from the user manual.

Usage:
  python scripts/remove_mesh_content.py

Changes:
  - Deletes Section 8.8 sub-heading "Mesh delivery status" and its content
  - Deletes Section 9.8 "Mesh Center" entirely
  - Deletes Section 14.3 "How mesh communication works" entirely
  - Renumbers 9.9 -> 9.8 (Responder Settings)
  - Renumbers 14.4 -> 14.3, 14.5 -> 14.4
  - Updates inline mesh references throughout the document
  - Removes mesh entries from the Table of Contents
"""
import shutil
from pathlib import Path
from docx import Document

PROJECT_ROOT = Path(__file__).parent.parent
MANUAL_PATH  = PROJECT_ROOT / "SurvAIve_PH_Complete_User_Manual.docx"
BACKUP_PATH  = PROJECT_ROOT / "SurvAIve_PH_Complete_User_Manual_PRE_MESH_REMOVAL.docx"

# ── Low-level paragraph helpers ────────────────────────────────────────────────

def delete_para(para):
    """Remove a paragraph element from its parent in the document body."""
    el = para._element
    parent = el.getparent()
    if parent is not None:
        parent.remove(el)

def set_para_text(para, new_text: str):
    """Replace all text in a paragraph, preserving the first run's character format."""
    runs = para.runs
    if not runs:
        para.add_run(new_text)
        return
    # Capture format of first run
    r0 = runs[0]
    bold = r0.bold; italic = r0.italic
    fsize = r0.font.size; fname = r0.font.name
    # Blank out all runs
    for r in runs:
        r.text = ''
    # Set text in first run and restore format
    r0.text = new_text
    r0.bold = bold; r0.italic = italic
    r0.font.size = fsize; r0.font.name = fname

def replace_in_para(para, old: str, new: str) -> bool:
    """Find and replace text across runs. Returns True if replacement was made."""
    full = para.text
    if old not in full:
        return False
    new_full = full.replace(old, new)
    set_para_text(para, new_full)
    return True

# ── Main ───────────────────────────────────────────────────────────────────────

def main():
    # Back up before modifying
    shutil.copy2(MANUAL_PATH, BACKUP_PATH)
    print(f"Backup saved to: {BACKUP_PATH.name}")

    doc = Document(str(MANUAL_PATH))
    paras = doc.paragraphs

    print(f"\nDocument has {len(paras)} paragraphs.")

    # ── STEP 1: Text updates (do BEFORE deletions — indices stay stable) ────────

    print("\n--- Step 1: Updating inline mesh references ---")

    updates = [
        # (index, old_text, new_text) — exact substring match
        (2,
         "An AI-Powered Offline Mesh Communication and Victim Rescue Coordination System for Disaster-Prone Communities",
         "An AI-Powered Emergency Response and Victim Rescue Coordination System for Disaster-Prone Communities"),

        (130,
         "When there is no internet, the Android version of the app can pass SOS messages from phone to phone over Bluetooth Low Energy (BLE) and Wi-Fi Direct. This is called a mesh network. SOS reports saved on the phone while offline are sent automatically when the connection returns. The app can also fall back to a local server (XAMPP) running on an administrator’s computer or hotspot. Chapter 14 explains exactly what works offline and what does not.",
         "When there is no internet, SOS reports saved on the phone are sent automatically when the connection returns. The app can also fall back to a local server (XAMPP) running on an administrator’s computer or hotspot. Chapter 14 explains exactly what works offline and what does not."),

        (138,
         "Offline operation, local server fallback, mesh communication and synchronization, including their limitations.",
         "Offline operation, local server fallback, and synchronization, including their limitations."),

        (310,
         "The Local Map card opens the evacuation center map and the Mesh Network card shows how many nearby devices were found. The Emergency Tip box gives general safety advice.",
         "The Local Map card opens the evacuation center map. The Emergency Tip box gives general safety advice."),

        (358,
         None,  # None = replace entire paragraph text
         "Offline, a banner indicates that the SOS will be stored locally."),

        (365,
         None,  # None = replace entire paragraph text
         "When the report could not reach the server (offline), the screen shows SOS Sent!, a report number in the format SOS-NNNNN and the message “Saved offline — will sync when signal returns”."),

        (457,
         "Purpose: See your duty status, critical alerts, queue counts, mesh relay status and your response ratings.",
         "Purpose: See your duty status, critical alerts, queue counts, and your response ratings."),

        (726,
         "In RESCUE TEAMS (marker 4 shows the TEST responder), click a team to show Assign to zone: and click Zone 1, Zone 2 or Zone 3. Mesh Coverage shows how many responders are active relay nodes.",
         "In RESCUE TEAMS (marker 4 shows the TEST responder), click a team to show Assign to zone: and click Zone 1, Zone 2 or Zone 3."),

        (974,
         None,
         "SOS form: a banner indicates offline mode and that the SOS will be stored locally."),

        (993,
         "While a report is waiting, the SOS Center shows “SOS queued locally — awaiting server sync” and the Offline Mesh page lists it as Pending in the SOS QUEUE tab; once sent it shows as Synced and appears in Incident History.",
         "While a report is waiting, the SOS Center shows “SOS queued locally — awaiting server sync”; once sent it shows as Synced and appears in Incident History."),

        (1050,
         "A: Partly. You can fill in and store an SOS and broadcast it over the mesh with the Android app; it is sent automatically when your connection returns. It reaches staff only when it gets to the server (directly, through the local server, or through another phone with internet).",
         "A: Partly. You can fill in and store an SOS offline with the Android app; it is sent automatically when your connection returns. It reaches staff only when it gets to the server."),
    ]

    for idx, old_text, new_text in updates:
        para = paras[idx]
        if old_text is None:
            set_para_text(para, new_text)
            print(f"  [{idx:4d}] REPLACED full text")
        else:
            if replace_in_para(para, old_text, new_text):
                print(f"  [{idx:4d}] Updated: {old_text[:60]}...")
            else:
                # Try partial match in case of Unicode variants
                actual = para.text
                if any(word in actual for word in old_text.split()[:5]):
                    set_para_text(para, new_text)
                    print(f"  [{idx:4d}] Force-replaced (text mismatch): {actual[:60]}...")
                else:
                    print(f"  [{idx:4d}] SKIP — paragraph text does not match (verify manually)")
                    print(f"          Expected: {old_text[:80]}")
                    print(f"          Actual:   {actual[:80]}")

    # ── STEP 2: Section heading renumbers ──────────────────────────────────────

    print("\n--- Step 2: Renumbering section headings ---")

    renumbers = [
        (587, "9.9 Responder Settings",                       "9.8 Responder Settings"),
        (990, "14.4 Synchronization after connectivity returns", "14.3 Synchronization after connectivity returns"),
        (995, "14.5 If information looks outdated",           "14.4 If information looks outdated"),
        # TOC entries
        (66,  "9.9 Responder Settings",                       "9.8 Responder Settings"),
        (101, "14.4 Synchronization after connectivity returns", "14.3 Synchronization after connectivity returns"),
        (102, "14.5 If information looks outdated",           "14.4 If information looks outdated"),
    ]

    for idx, old_text, new_text in renumbers:
        para = paras[idx]
        actual = para.text
        if old_text in actual:
            replace_in_para(para, old_text, new_text)
            print(f"  [{idx:4d}] Renumbered: {old_text} -> {new_text}")
        else:
            print(f"  [{idx:4d}] SKIP renumber — text not found: {old_text!r}")
            print(f"          Actual text: {actual!r}")

    # ── STEP 3: Delete paragraphs (DESCENDING order to preserve indices) ────────

    print("\n--- Step 3: Deleting mesh paragraphs ---")

    # Build the list of paragraph indices to delete
    # Sections: 8.8 Mesh delivery (383-387), 9.8 Mesh Center (573-586), 14.3 (984-989)
    # Inline list items: individual paragraphs
    to_delete = sorted(set([
        # Appendix C — mesh relaying item
        1084,
        # 14.5/14.4 — mesh page refresh item
        999,
        # Section 14.3 "How mesh communication works" (6 paragraphs)
        989, 988, 987, 986, 985, 984,
        # 14.1 — mesh screens indicator item
        979,
        # Responder home lower — mesh SOS notification item
        474,
        # Responder home lower — Active Mesh Node card item
        466,
        # Section 9.8 "Mesh Center" (14 paragraphs: 573-586)
        586, 585, 584, 583, 582, 581, 580, 579, 578, 577, 576, 575, 574, 573,
        # Section 8.8 Mesh delivery status sub-heading (5 paragraphs: 383-387)
        387, 386, 385, 384, 383,
        # Scope list item — mesh communication
        158,
        # TOC entries for deleted sections
        100,  # 14.3 How mesh communication works
        65,   # 9.8 Mesh Center
    ]), reverse=True)

    deleted_count = 0
    for idx in to_delete:
        if idx < len(paras):
            para = paras[idx]
            preview = para.text[:60].encode('ascii', 'replace').decode()
            delete_para(para)
            print(f"  [{idx:4d}] DELETED: {preview}")
            deleted_count += 1
        else:
            print(f"  [{idx:4d}] SKIP — index out of range (doc has {len(paras)} paragraphs)")

    # Recalculate paragraph count after deletions
    paras = doc.paragraphs
    print(f"\n  Deleted {deleted_count} paragraphs. Document now has {len(paras)} paragraphs.")

    # ── STEP 4: Save ────────────────────────────────────────────────────────────

    doc.save(str(MANUAL_PATH))
    print(f"\nSaved: {MANUAL_PATH.name}")
    print("\nNote: Open the document in Microsoft Word and press Ctrl+A, then F9")
    print("      to refresh the Table of Contents page numbers.")
    print("\nNote: Update image_mapping.json to remove image31.jpg, image32.jpg,")
    print("      and image54.jpg entries before running update_manual.py replace-images.")

if __name__ == "__main__":
    main()
