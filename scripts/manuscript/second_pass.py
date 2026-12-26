"""
Second-pass cleanup of the Capstone Manuscript.
Removes all remaining mesh / BLE / Bluetooth / Wi-Fi Direct / P2P references.
"""
import sys, os, shutil
sys.stdout.reconfigure(encoding="utf-8")

from docx import Document

DOCX = r"c:\xampp\htdocs\SurvAIve PH v3\SurvAIve PH Capstone Manuscript.docx"
OUT  = r"c:\xampp\htdocs\SurvAIve PH v3\SurvAIve PH Capstone Manuscript_2ndpass.docx"

doc = Document(DOCX)
paras = doc.paragraphs

# ---------------------------------------------------------------------------
# Helper: replace all runs of a paragraph with new_text, keeping first run's
# character formatting.
# ---------------------------------------------------------------------------
def set_para_text(para, new_text):
    runs = para.runs
    if not runs:
        para.add_run(new_text)
        return
    runs[0].text = new_text
    for r in runs[1:]:
        r.text = ""

# ---------------------------------------------------------------------------
# Helper: find paragraph index by substring (case-insensitive)
# ---------------------------------------------------------------------------
def find_para(search):
    sl = search.lower()
    for i, p in enumerate(paras):
        if sl in p.text.lower():
            return i, p
    return None, None

# ---------------------------------------------------------------------------
# Helper: delete rows from a table by row indices (high-to-low)
# ---------------------------------------------------------------------------
def delete_rows(table, indices):
    for i in sorted(indices, reverse=True):
        tr = table.rows[i]._tr
        table._tbl.remove(tr)
        print(f"  Deleted row {i}")

# ---------------------------------------------------------------------------
# Helper: set cell text (clears runs of first paragraph)
# ---------------------------------------------------------------------------
def set_cell(cell, new_text):
    para = cell.paragraphs[0]
    runs = para.runs
    if runs:
        runs[0].text = new_text
        for r in runs[1:]:
            r.text = ""
    else:
        para.add_run(new_text)

# ===========================================================================
# 1. PARAGRAPH REPLACEMENTS
# ===========================================================================
replacements = [
    # (search_key, new_text)
    (
        "Communication research has demonstrated mesh",
        "Existing work has advanced parts of this vision without joining them. "
        "Communication research has demonstrated device-to-device and wide-area radio networking, "
        "but it typically stops at connectivity [13], [14], [15]. "
        "Emerging work combines artificial intelligence with network-layer prioritization, "
        "yet it focuses on routing messages rather than coordinating the rescue of individual victims [16], [17]. "
        "Philippine platforms such as HANDA and GeoRiskPH are strong in hazard information and early warning "
        "but are not primarily offline victim reporting tools [18], [19]. "
        "The problem that remains is the lack of a single localized platform that can identify the appropriate "
        "recipient of an SOS, keep emergency communication moving during connectivity loss, assist in assessing "
        "and prioritizing incidents, coordinate responders, and convert individual reports into population-safety "
        "information and evidence for disaster governance."
    ),
    (
        "relaying them through nearby compatible phones",
        "The system addresses each unsatisfactory condition directly. "
        "Connectivity loss is addressed by storing reports on the phone and sending them automatically when a "
        "connection returns, or through the LGU local server when Internet is unavailable. "
        "Uncertainty about the recipient is addressed by asking the resident only what kind of help is needed, "
        "namely disaster, medical, fire, crime or security, or maritime assistance, and by tagging the report "
        "so that it appears on the dashboards of the corresponding agency. "
        "The lack of a population view is addressed by tallying the status of registered constituents and SOS "
        "reports per barangay and per municipality. "
        "The gap between response and planning is addressed by analytics and a policy intelligence module that "
        "summarize patterns in the records and draft recommendations for review by the LGU."
    ),
    (
        "to the recent convergence of AI with offline mesh",
        "This chapter examines the literature and systems that inform SurvAIve PH. "
        "Its objective is to establish what has been done, how the works relate to one another, and what remains "
        "undone. Works are organized by theme, from general to specific, and works that share a trend are discussed "
        "together. The review proceeds from infrastructure-independent emergency communication, to intelligent and "
        "priority-aware decision support, to local and international comparable systems. "
        "The chapter concludes with a synthesis that justifies the present project."
    ),
    (
        "forms an ad hoc network over Wi-Fi Direct or Bluetooth",
        "A third group, closest to this project, uses only ordinary smartphones. "
        "Salamanca et al. developed Conecta2, an Android application that forms an ad hoc network between "
        "smartphones to exchange text, photos, and audio and to estimate the location of nearby devices [14]. "
        "Behrooz and Ilbeigi showed that citizens' phones in a MANET can estimate locations from received signal "
        "strength without GPS [31]. "
        "These studies demonstrate that smartphones alone can sustain limited communication during outages. "
        "Conecta2 is an important direct comparator for the communication layer of SurvAIve PH. "
        "It lacks, however, any structured victim triage, recipient routing, or command workflow."
    ),
    (
        "smartphone mesh that selects routes",
        "A further trend applies intelligence within the network itself. "
        "Ozen and Ozen modified AODV to prioritize emergency data in MANETs [34]. "
        "Chandra et al. combined delay, residual energy, and signal strength into a composite routing metric with "
        "priority queuing, and reported delay reductions of up to 35% over AODV and SafeMesh in NS-3 "
        "simulation [35]. "
        "Chaitrashree et al. proposed a routing approach that selects paths using battery level, memory, storage, "
        "and signal strength [36]. "
        "Islam and Hasan explored machine learning routing in ad hoc networks [37]. "
        "Huang et al. applied deep reinforcement learning to the deployment of emergency communication hubs [38]. "
        "These studies show that AI can improve network behavior, but most rely on simulation, and all treat "
        "priority as a property of traffic or of network resources rather than a judgment about a person's condition."
    ),
    (
        "IoT mesh network",
        "X-FACE, developed with Japan's ATR and tested with DOST Region 7 and the CVISNET Foundation in Bohol and "
        "Cebu, addresses offline communication among responders. Its disaster simulations in January 2025 linked "
        "Inabanga responders with a regional central command at the DOST-7 office [42]. "
        "X-FACE resembles SurvAIve PH closely in its offline aim, but it centers on responder coordination through "
        "deployable equipment. "
        "Student innovations pitched at the Handa Pilipinas exposition in Negros include Project FLARE of Asian "
        "College, which combines AI-based hazard prediction, an IoT sensor network, and community dashboards; "
        "Project DALANET of Siquijor State College, an offline smartphone communication platform; "
        "Project S.A.F.E. of John B. Lacson Colleges Foundation-Bacolod, an offline community-based platform for "
        "communication, prediction, and response; and ResQ Pulse of the same institution, a LoRa emergency "
        "signaling bracelet [43]. "
        "These projects confirm strong local interest in offline resilience. "
        "Published descriptions, however, do not show an integrated triage, recipient routing, and population "
        "accounting workflow."
    ),
    (
        "does not define phone-to-phone mesh as a core feature",
        "Sahana Eden, maintained under the Sahana Software Foundation, is an open-source humanitarian platform "
        "with registries for missing persons and shelters, and it is the strongest international comparator for "
        "case and resource management [44]. "
        "It can operate in poor connectivity but does not define device-to-device offline communication as a core "
        "feature. "
        "Meshtastic offers open-source LoRa messaging but needs separate radio hardware [45]. "
        "Igatha provides open-source offline SOS signaling [46], and the ResQMesh AI platform adds on-device "
        "message classification to an offline messenger [39]. "
        "These tools demonstrate offline signaling, but they stop short of connecting citizens, responders, "
        "agencies, and LGU administrators in one workflow."
    ),
    (
        "offline storage, and mesh communication are interdependent",
        "The project follows the Agile Scrum life cycle [70] in five phases, as shown in Figure 4. "
        "The iterative approach was selected because the mobile application, dashboards, decision-support modules, "
        "and offline storage are interdependent and benefit from repeated refinement."
    ),
    (
        "BLE behavior differs among vendor implementations",
        "The hardware and software required for development and deployment are listed in the specification "
        "sections. Several Android phones from different manufacturers are necessary for compatibility testing, "
        "and a laptop with hotspot capability is necessary to demonstrate local server operation."
    ),
    (
        "prevents duplicates through a unique mesh packet identifier",
        "The Data Layer comprises the cloud PostgreSQL database, a local MySQL database, and IndexedDB stores on "
        "each device. The Synchronization Layer drains the offline queue when connectivity returns, prevents "
        "duplicates through a unique report identifier, and merges cloud and local records on read. "
        "The Infrastructure Layer consists of Android devices, browsers, cloud services, and a laptop that can "
        "act as a local server over a Wi-Fi hotspot."
    ),
    (
        "report travels through relay phones",
        "Figure 6 shows the online SOS flow, in which the report reaches the database directly, staff "
        "acknowledge and assign it, and the responder accepts it while the victim's timeline updates. "
        "Figure 7 shows the offline SOS synchronization flow, in which the report is queued on the device and "
        "uploaded automatically when connectivity is restored."
    ),
    (
        "carried in the mesh packet",
        "Service-type routing. On the SOS form the resident selects one or more services: Disaster (MDRRMO), "
        "Medical (hospital), Fire (BFP), Crime or Security (PNP), and Maritime (PCG). "
        "The selection is stored in the service_type array of the report. "
        "When a Response Agency user retrieves reports, the application automatically applies the agency's type "
        "as a filter, so each agency sees only the requests that need it, while LGU administrators see all "
        "reports of the municipality. "
        "The resident needs only to know the kind of help required, not which office to contact. "
        "The mechanism is routing by category; it does not dispatch responders automatically."
    ),
    (
        "meshPacketId fields",
        "Offline queue and synchronization. Reports created without connectivity are stored in the sos_queue "
        "object store with synced and retryCount fields. "
        "A drain routine uploads pending records when the device detects that the connection has returned and "
        "when the application starts with a connection, stops retrying a record after five failures, and purges "
        "synced records after seven days."
    ),
]

print("--- Paragraph replacements ---")
for search_key, new_text in replacements:
    idx, para = find_para(search_key)
    if para is None:
        print(f"  NOT FOUND: '{search_key[:60]}'")
    else:
        set_para_text(para, new_text)
        print(f"  OK [{idx}]: '{search_key[:60]}'")

# ===========================================================================
# 2. TABLE 0 — LIST OF NOTATIONS: delete GATT, DTN, MTU, TTL, RSSI rows
# ===========================================================================
print("\n--- Table 0 (Notations): deleting mesh/BLE rows ---")
t0 = doc.tables[0]
to_delete = []
for i, row in enumerate(t0.rows):
    first = row.cells[0].text.strip().upper()
    if first in {"GATT", "DTN", "MTU", "TTL", "RSSI"}:
        to_delete.append(i)
        print(f"  Marking row {i}: {row.cells[0].text.strip()} | {row.cells[1].text.strip()}")
delete_rows(t0, to_delete)

# ===========================================================================
# 3. TABLE 2 — COMPARISON: rename column header + update cell values
# ===========================================================================
print("\n--- Table 2 (Comparison): updating Mesh or P2P column ---")
t2 = doc.tables[2]

# Find column index for "Mesh or P2P"
header_row = t2.rows[0]
mesh_col = None
for ci, cell in enumerate(header_row.cells):
    if "mesh or p2p" in cell.text.lower():
        mesh_col = ci
        break
if mesh_col is None:
    print("  WARNING: 'Mesh or P2P' header column not found!")
else:
    print(f"  Found column {mesh_col}: '{header_row.cells[mesh_col].text}'")
    set_cell(header_row.cells[mesh_col], "Offline Comms")
    print(f"  Updated header -> 'Offline Comms'")

    cell_map = {
        "no clear mesh": "None",
        "iot mesh": "IoT sensors",
        "p2p": "Device-to-device",
        "lora mesh": "LoRa",
        "ble proximity": "Proximity signal",
        "ble mesh": "RF relay",
    }
    for ri, row in enumerate(t2.rows[1:], start=1):
        cell = row.cells[mesh_col]
        cv = cell.text.strip()
        cvl = cv.lower()
        if cvl in cell_map:
            new_val = cell_map[cvl]
            set_cell(cell, new_val)
            print(f"  Row {ri}: '{cv}' -> '{new_val}'")

# ===========================================================================
# 4. TABLE 13 — ISSUES: delete rows 1-5 (GATT/relay rows; keep header + 6-8)
# ===========================================================================
print("\n--- Table 13 (Issues): deleting rows 1-5 ---")
t13 = doc.tables[13]
delete_rows(t13, [1, 2, 3, 4, 5])

# ===========================================================================
# 5. TABLE 18 — TESTING: remove "relay injection" from security row
# ===========================================================================
print("\n--- Table 18 (Testing): removing 'relay injection' from security row ---")
t18 = doc.tables[18]
for ri, row in enumerate(t18.rows):
    for ci, cell in enumerate(row.cells):
        if "relay injection" in cell.text.lower():
            old = cell.text.strip()
            new_val = old.replace(", relay injection", "").replace("relay injection, ", "").replace("relay injection", "")
            set_cell(cell, new_val)
            print(f"  Row {ri} cell {ci}: '{old}' -> '{new_val}'")

# ===========================================================================
# SAVE
# ===========================================================================
doc.save(OUT)
print(f"\nSaved to: {OUT}")

# ===========================================================================
# QUICK VERIFICATION
# ===========================================================================
print("\n--- Verification scan ---")
doc2 = Document(OUT)
kw = ["mesh", "ble", "bluetooth", "wi-fi direct", "p2p", "peer-to-peer", "meshpacket", "gatt",
      "relay phone", "relay phones", "relay injection"]
hits = []
for p in doc2.paragraphs:
    t = p.text
    tl = t.lower()
    for k in kw:
        if k in tl:
            hits.append(f"  PARA: {t[:120]}")
            break
for tbl in doc2.tables:
    for row in tbl.rows:
        txt = " ".join(c.text for c in row.cells)
        for k in kw:
            if k in txt.lower():
                hits.append(f"  TABLE: {txt[:120]}")
                break
print(f"{len(hits)} hits remaining:")
for h in hits:
    print(h)
