#!/usr/bin/env python3
"""
revise_pptx.py — Align "SurvAIve PH - Proposal Defense.pptx" with the
AI-assisted system reframe (removes all BLE/Mesh/Wi-Fi Direct content).
Run from the project root:
    python -I scripts/manuscript/revise_pptx.py
"""
import sys
import copy
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

from pptx import Presentation
from pptx.oxml.ns import qn

DECK = Path("SurvAIve PH - Proposal Defense.pptx")

# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def shape_text(shape):
    if not shape.has_text_frame:
        return ""
    return "\n".join(p.text for p in shape.text_frame.paragraphs)


def contains(shape, substr):
    return substr.lower() in shape_text(shape).lower()


def find_shape(slide, substr):
    for s in slide.shapes:
        if contains(s, substr):
            return s
    return None


def find_all(slide, substr):
    return [s for s in slide.shapes if contains(s, substr)]


def set_shape_text(shape, new_text):
    """Replace ALL text in shape with new_text, preserving first run formatting."""
    if not shape.has_text_frame:
        return
    tf = shape.text_frame
    # Preserve first run formatting
    fp = tf.paragraphs[0]
    font_size = fp.runs[0].font.size if fp.runs else None
    bold = fp.runs[0].font.bold if fp.runs else None
    try:
        color = fp.runs[0].font.color.rgb if fp.runs and fp.runs[0].font.color.type else None
    except Exception:
        color = None
    # Clear all runs in all paragraphs
    for para in tf.paragraphs:
        for run in para.runs:
            run.text = ""
    # Remove extra paragraphs (keep first)
    txBody = tf._txBody
    ns = "http://schemas.openxmlformats.org/drawingml/2006/main"
    all_p = txBody.findall(f"{{{ns}}}p")
    for p in all_p[1:]:
        txBody.remove(p)
    # Set text on first run of first paragraph
    fp = tf.paragraphs[0]
    if fp.runs:
        fp.runs[0].text = new_text
    else:
        r = fp.add_run()
        r.text = new_text
        if font_size:
            r.font.size = font_size
        if bold is not None:
            r.font.bold = bold
        if color:
            r.font.color.rgb = color


def clear_shape(shape):
    if not shape.has_text_frame:
        return
    for para in shape.text_frame.paragraphs:
        for run in para.runs:
            run.text = ""


def clear_para_matching(shape, substr):
    """Clear runs in every paragraph that contains substr."""
    if not shape.has_text_frame:
        return
    for para in shape.text_frame.paragraphs:
        if substr.lower() in para.text.lower():
            for run in para.runs:
                run.text = ""


def replace_para_matching(shape, substr, new_text):
    """Replace first paragraph containing substr with new_text."""
    if not shape.has_text_frame:
        return False
    for para in shape.text_frame.paragraphs:
        if substr.lower() in para.text.lower():
            for run in para.runs:
                run.text = ""
            if para.runs:
                para.runs[0].text = new_text
            return True
    return False


def replace_in_shape(shape, old, new):
    """Replace first occurrence of old in any run."""
    if not shape.has_text_frame:
        return False
    for para in shape.text_frame.paragraphs:
        for run in para.runs:
            if old in run.text:
                run.text = run.text.replace(old, new, 1)
                return True
        # Spans multiple runs — rebuild first run
        full = para.text
        if old in full:
            for run in para.runs:
                run.text = ""
            if para.runs:
                para.runs[0].text = full.replace(old, new, 1)
            return True
    return False


def delete_slide(prs, idx):
    xml_slides = prs.slides._sldIdLst
    slide = prs.slides[idx]
    rId = xml_slides[idx].get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
    prs.part.drop_rel(rId)
    del xml_slides[idx]


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------
prs = Presentation(str(DECK))

def sl(n):
    return prs.slides[n - 1]


changes = 0

# ── Slide 3 ──────────────────────────────────────────────────────────────────
slide = sl(3)
shape = find_shape(slide, "smartphones are already in most hands")
if shape:
    set_shape_text(shape,
        "Opportunity: AI-assisted coordination can make emergency response faster, "
        "more consistent, and more evidence-based, using smartphones and computers "
        "that communities already own.")
    changes += 1

# ── Slide 6 ──────────────────────────────────────────────────────────────────
slide = sl(6)
shape = find_shape(slide, "Four Unsatisfactory Conditions")
if shape: set_shape_text(shape, "Four Deficiencies in Existing Practice"); changes += 1

shape = find_shape(slide, "Communication failure")
if shape: set_shape_text(shape, "Inconsistent incident assessment"); changes += 1

shape = find_shape(slide, "SOS requests cannot leave a location")
if shape:
    set_shape_text(shape,
        "Emergency reports arrive as free-text or verbal calls with no standardized "
        "method for judging urgency, so critical cases risk being delayed while less "
        "urgent ones are processed first.")
    changes += 1

shape = find_shape(slide, "Carry it across nearby devices")
if shape: set_shape_text(shape, "Assess it by objective criteria"); changes += 1

# ── Slide 7 ──────────────────────────────────────────────────────────────────
slide = sl(7)
shape = find_shape(slide, "Mesh, device-to-device, and LoRa")
if shape:
    set_shape_text(shape,
        "Device-to-device and LoRa networking that stops at connectivity and does "
        "not address incident triage or rescue coordination [13]–[15].")
    changes += 1

shape = find_shape(slide, "AI + Bluetooth mesh")
if shape: set_shape_text(shape, "AI-assisted prioritization"); changes += 1

shape = find_shape(slide, "Emerging work prioritizes messages rather than coordinating")
if shape:
    set_shape_text(shape,
        "Emerging work applies AI to network routing or message delivery rather than "
        "the operational coordination of individual rescue cases [16], [17].")
    changes += 1

shape = find_shape(slide, "Keep emergency communication moving during connectivity loss")
if shape:
    set_shape_text(shape, "Assess and prioritize incidents by objective AI-assisted criteria")
    changes += 1

# ── Slide 8 ──────────────────────────────────────────────────────────────────
slide = sl(8)
shape = find_shape(slide, "An AI-powered, hybrid mobile")
if shape:
    set_shape_text(shape,
        "An AI-assisted, hybrid mobile and Web/PWA disaster response intelligence "
        "and coordination system")
    changes += 1

shape = find_shape(slide, "A disaster response and victim rescue coordination system")
if shape:
    set_shape_text(shape,
        "An AI-assisted disaster response intelligence and emergency coordination "
        "system for typhoon-prone communities, developed so that:")
    changes += 1

shape = find_shape(slide, "a person in danger can send a request for help even with no signal")
if shape:
    set_shape_text(shape,
        "any person in an emergency can send a structured request for help through "
        "a smartphone or web browser, and")
    changes += 1

shape = find_shape(slide, "Integrates offline-first engineering, opportunistic device-to-device relaying")
if shape:
    set_shape_text(shape,
        "Integrates AI-assisted incident assessment, intelligent service-type routing, "
        "GIS-based situational awareness, and policy intelligence in one working system "
        "designed around Philippine DRRM practice.")
    changes += 1

# ── Slide 9 ──────────────────────────────────────────────────────────────────
slide = sl(9)
shape = find_shape(slide, "Connectivity loss")
if shape: set_shape_text(shape, "Inconsistent assessment"); changes += 1

shape = find_shape(slide, "Store reports on the phone, send them automatically")
if shape:
    set_shape_text(shape,
        "An AI-assisted priority scoring engine evaluates each report against "
        "standardized criteria—situation type, number of people, age group, and "
        "special conditions—and ranks it so coordinators see the most critical cases first.")
    changes += 1

# ── Slide 12 ─────────────────────────────────────────────────────────────────
slide = sl(12)
shape = find_shape(slide, "hybrid offline-first architecture over three delivery paths")
if shape:
    replace_para_matching(shape,
        "hybrid offline-first architecture",
        "A documented, reusable architecture for AI-assisted emergency coordination "
        "integrating rule-based decision support, mobile SOS reporting, GIS-based "
        "situational awareness, and multi-agency coordination.")
    changes += 1
    replace_para_matching(shape,
        "transport design that accommodates the limits",
        "Transparent, auditable models for incident prioritization, response delay analysis, "
        "responder field intelligence, evacuation recommendation, situational analytics, and "
        "policy intelligence that practitioners can inspect and refine.")
    changes += 1

shape = find_shape(slide, "A relay needs nearby participating phones")
if shape:
    replace_para_matching(shape,
        "A relay needs nearby participating phones",
        "Greater community participation in registration and status reporting expands the "
        "AI-assisted population picture, which implies that preparedness campaigns remain "
        "part of the solution.")
    changes += 1

# ── Slide 13 ─────────────────────────────────────────────────────────────────
slide = sl(13)
shape = find_shape(slide, "an AI-powered, hybrid mobile and Web/PWA disaster response")
if shape:
    replace_in_shape(shape,
        "an AI-powered, hybrid mobile and Web/PWA disaster response and victim rescue coordination system",
        "an AI-assisted, hybrid mobile and Web/PWA disaster response intelligence and emergency coordination system")
    changes += 1

shape = find_shape(slide, "Offline mesh communication")
if shape: clear_shape(shape); changes += 1

# ── Slide 15 ─────────────────────────────────────────────────────────────────
slide = sl(15)
shape = find_shape(slide, "to maintain the flow of emergency information during connectivity disruption")
if shape:
    set_shape_text(shape,
        "General purpose: to enhance disaster response coordination and emergency management "
        "through AI-assisted technologies, and to support rescue operations and disaster governance.")
    changes += 1

shape = find_shape(slide, "Controlled mesh testing at the developer's residence")
if shape:
    clear_para_matching(shape, "Controlled mesh testing at the developer's residence")
    changes += 1

# ── Slide 17 ─────────────────────────────────────────────────────────────────
slide = sl(17)
shape = find_shape(slide, "Mesh relay through analytics")
if shape:
    replace_in_shape(shape,
        "Mesh relay through analytics and policy intelligence",
        "AI-assisted coordination functions and policy intelligence")
    changes += 1

# ── Slide 18 ─────────────────────────────────────────────────────────────────
slide = sl(18)
for substr in [
    "Mesh dependence on nearby devices",
    "Android restriction. Relaying requires",
    "Wi-Fi Direct. Group invitations need user acceptance",
    "Security of relayed packets",
]:
    shape = find_shape(slide, substr)
    if shape: clear_shape(shape); changes += 1

shape = find_shape(slide, "Battery, weather, and terrain")
if shape:
    set_shape_text(shape,
        "Device endurance and connectivity. Device battery life and Internet connectivity "
        "vary with power disruptions, weather, and terrain. The system uses online services "
        "as its primary mode; a prolonged outage will delay SOS uploads until a connection "
        "is restored.")
    changes += 1

# ── Slide 19 ─────────────────────────────────────────────────────────────────
slide = sl(19)
for substr in [
    "Users have Android 7.0 (API 24) or later devices with BLE",
    "the relay relies on BLE GATT",
    "Bluetooth, Location, Nearby Devices, and Notification permissions are granted",
    "Android requires them for scanning, advertising, and alerts",
    "At least one relay path to a responder or connected device exists within five hops",
    "the protocol stops forwarding at the hop limit",
]:
    shape = find_shape(slide, substr)
    if shape: clear_shape(shape); changes += 1

# ── Slide 20 ─────────────────────────────────────────────────────────────────
slide = sl(20)
shape = find_shape(slide, "Infrastructure-Independent Emergency Communication")
if shape: set_shape_text(shape, "AI and Decision Support in Emergency Response"); changes += 1

shape = find_shape(slide, "Communication that survives infrastructure failure")
if shape:
    set_shape_text(shape, "AI-assisted triage, routing, and coordination in published literature")
    changes += 1

shape = find_shape(slide, "Foundation: emergency communication technologies")
if shape:
    set_shape_text(shape,
        "The first major stream concerns AI-assisted decision support. Pliekhov demonstrated "
        "that AI-driven message prioritization can rank SOS messages by urgency [16]. Perera's "
        "ResQNet combines priority-aware routing with AI classification [17]. Huang et al. "
        "applied deep RL to optimize emergency hub deployment [38]. Carreras-Coch et al. "
        "provide a broad foundation for heterogeneous emergency communication architectures [1].")
    changes += 1

# Dedicated equipment — remove mesh entries
shape = find_shape(slide, "HaLert: Wi-Fi HaLow mesh")
if shape:
    for substr in ["HaLow mesh", "Long-range network + crisis app", "V-HUB"]:
        clear_para_matching(shape, substr)
    changes += 1

shape = find_shape(slide, "Range and resilience, but must be purchased")
if shape:
    set_shape_text(shape,
        "Range and resilience, but requires purpose-built hardware that must be purchased, "
        "pre-positioned, and maintained.")
    changes += 1

# Cellular section → Philippine platforms
shape = find_shape(slide, "Cellular or vehicle resources")
if shape: set_shape_text(shape, "Philippine disaster informatics platforms"); changes += 1

shape = find_shape(slide, "LTE-based D2D for public safety")
if shape:
    # Replace entire multi-para shape with two platform bullets
    tf = shape.text_frame
    for para in tf.paragraphs:
        for run in para.runs:
            run.text = ""
    ns = "http://schemas.openxmlformats.org/drawingml/2006/main"
    all_p = tf._txBody.findall(f"{{{ns}}}p")
    # Set first para
    p0 = tf.paragraphs[0]
    if p0.runs:
        p0.runs[0].text = "HANDA (2026): AI-assisted early warning, hazard maps, climate advisory [18]"
    else:
        p0.add_run().text = "HANDA (2026): AI-assisted early warning, hazard maps, climate advisory [18]"
    # Set second para if exists
    if len(tf.paragraphs) > 1:
        p1 = tf.paragraphs[1]
        if p1.runs:
            p1.runs[0].text = "GeoRiskPH: Hazard exposure and risk maps [19]"
        else:
            p1.add_run().text = "GeoRiskPH: Hazard exposure and risk maps [19]"
    changes += 1

shape = find_shape(slide, "Theoretical grounding, but depends on network features")
if shape:
    set_shape_text(shape, "Strong in preparedness; not designed for real-time rescue coordination.")
    changes += 1

# Smartphones section heading
shape = find_shape(slide, "Ordinary smartphones only")
if shape: set_shape_text(shape, "Smartphone-based coordination"); changes += 1

# Smartphones bullets — update Conecta2, remove BLE entries
shape = find_shape(slide, "Conecta2: Android ad hoc network over Wi-Fi Direct/Bluetooth")
if shape:
    replace_para_matching(shape,
        "Conecta2: Android ad hoc network over Wi-Fi Direct/Bluetooth",
        "Conecta2: Android ad hoc network between smartphones [14]")
    for substr in ["Bluetooth Mesh review", "BLE 5.0 under fire", "Mesh coverage with real location"]:
        clear_para_matching(shape, substr)
    changes += 1

shape = find_shape(slide, "Closest to this project. Conecta2 lacks triage")
if shape:
    set_shape_text(shape,
        "These confirm that smartphones can serve as primary hardware. Missing: an AI layer "
        "for incident urgency assessment, agency routing, and situational intelligence.")
    changes += 1

# ── Slide 21 ─────────────────────────────────────────────────────────────────
slide = sl(21)
shape = find_shape(slide, "Intelligent Networks and the Convergence of AI with Mesh")
if shape: set_shape_text(shape, "GIS-Based Situational Awareness and Coordination"); changes += 1

shape = find_shape(slide, "Where AI has been applied, and what is still missing")
if shape:
    set_shape_text(shape, "Spatial analytics, population monitoring, and operational coordination")
    changes += 1

shape = find_shape(slide, "Intelligent, priority-aware resilient networks")
if shape:
    set_shape_text(shape,
        "AI applied to routing — treats priority as a network property, not a rescue decision")
    changes += 1

shape = find_shape(slide, "Modified AODV prioritizing emergency data in MANETs")
if shape:
    for substr in ["Smartphone mesh selecting routes by battery", "ML routing with AODV fallback in Bluetooth mesh"]:
        clear_para_matching(shape, substr)
    changes += 1

shape = find_shape(slide, "Most rely on simulation, and all treat priority as a property of traffic")
if shape:
    set_shape_text(shape,
        "These works treat priority as a property of network traffic, not a judgment about a "
        "person's condition. They measure routing delay, not rescue outcome.")
    changes += 1

shape = find_shape(slide, "Convergence of AI and offline mesh")
if shape: set_shape_text(shape, "The gap SurvAIve PH addresses"); changes += 1

shape = find_shape(slide, "On-device ML with BLE mesh")
if shape:
    set_shape_text(shape,
        "identifying the appropriate agency, tracking the rescue case lifecycle, aggregating "
        "population safety data, and generating policy recommendations from accumulated records.")
    changes += 1

shape = find_shape(slide, "ResQMesh AI")
if shape: set_shape_text(shape, "No studied work provides the full operational layer:"); changes += 1

shape = find_shape(slide, "ResQNet")
if shape: clear_shape(shape); changes += 1

shape = find_shape(slide, "Fuzzy logic + linear classification for routing distress messages")
if shape: clear_shape(shape); changes += 1

shape = find_shape(slide, "SurvAIve PH does not claim that combining AI with BLE mesh is new")
if shape:
    set_shape_text(shape,
        "SurvAIve PH extends these works by providing the operational coordination layer: "
        "AI-assisted incident assessment, structured case lifecycle, GIS population-safety "
        "aggregation, and evidence-based policy intelligence.")
    changes += 1

# ── Slide 24 ─────────────────────────────────────────────────────────────────
slide = sl(24)
shape = find_shape(slide, "Communication can continue without infrastructure")
if shape: set_shape_text(shape, "AI has been applied to routing, not rescue decisions"); changes += 1

shape = find_shape(slide, "Phone-only approaches such as Conecta2 remove dedicated hardware")
if shape:
    set_shape_text(shape,
        "AI applied to network routing [16], [17], [35] optimizes delivery but does not judge "
        "victim urgency or coordinate rescuers.")
    changes += 1

shape = find_shape(slide, "Mature in hazard intelligence and early warning, but not offline victim")
if shape:
    set_shape_text(shape,
        "Mature in hazard intelligence and early warning, but not real-time rescue coordination "
        "with AI-assisted incident triage [18], [19].")
    changes += 1

shape = find_shape(slide, "Most pertinent works: Conecta2, ResQMesh AI")
if shape:
    set_shape_text(shape, "Most pertinent works: Pliekhov, ResQNet, HANDA, and GeoRiskPH.")
    changes += 1

shape = find_shape(slide, "A unified, mobile, offline-first platform")
if shape:
    set_shape_text(shape,
        "A unified, mobile platform that identifies the appropriate recipient of an SOS, assesses "
        "incident urgency through AI-assisted prioritization, supports the rescue case to resolution, "
        "converts reports into municipality-level population-safety information, and turns records "
        "into AI-assisted analytics and policy recommendations—evaluated with actual DRRM personnel.")
    changes += 1

# ── Slide 29 ─────────────────────────────────────────────────────────────────
slide = sl(29)
shape = find_shape(slide, "Rule-Based Decision Support")
if shape: set_shape_text(shape, "AI-Assisted Decision Support and Field Intelligence"); changes += 1

# Add two new bullet items after "Resource predictor..."
shape = find_shape(slide, "Resource predictor compares active cases with responder capacity")
if shape and shape.has_text_frame:
    ns = "http://schemas.openxmlformats.org/drawingml/2006/main"
    txBody = shape.text_frame._txBody
    all_p = txBody.findall(f"{{{ns}}}p")
    # Find the paragraph with "Resource predictor"
    target_p = None
    for p in all_p:
        texts = "".join(t.text or "" for t in p.iter(f"{{{ns}}}t"))
        if "Resource predictor" in texts:
            target_p = p
    if target_p is not None:
        def clone_para_with_text(src_p, text):
            new_p = copy.deepcopy(src_p)
            for r in new_p.findall(f"{{{ns}}}r"):
                new_p.remove(r)
            # Build a minimal run
            if src_p.findall(f"{{{ns}}}r"):
                new_r = copy.deepcopy(src_p.findall(f"{{{ns}}}r")[0])
                t_elem = new_r.find(f"{{{ns}}}t")
                if t_elem is None:
                    from lxml import etree
                    t_elem = etree.SubElement(new_r, f"{{{ns}}}t")
                t_elem.text = text
                new_p.append(new_r)
            return new_p
        p1 = clone_para_with_text(target_p,
            "Response delay analysis: flags overdue cases by configurable threshold per agency")
        p2 = clone_para_with_text(target_p,
            "Responder field intelligence: ranked assignments, case details, GPS routes, nearest evacuation center")
        target_p.addnext(p2)
        target_p.addnext(p1)
        changes += 1

# ── Slide 31 ─────────────────────────────────────────────────────────────────
slide = sl(31)
shape = find_shape(slide, "Offline-first web technology packaged natively")
if shape:
    set_shape_text(shape, "Online-primary platform with offline fallback; server-enforced access control")
    changes += 1

shape = find_shape(slide, "OFFLINE-FIRST AND WEB PLATFORM")
if shape: set_shape_text(shape, "ONLINE-PRIMARY AND WEB PLATFORM"); changes += 1

shape = find_shape(slide, "Offline-first / local-first: Device as primary data location")
if shape:
    replace_in_shape(shape,
        "Offline-first / local-first: Device as primary data location; network as enhancement [56]",
        "Online-primary: Cloud database as primary data store; device queue as fallback during outages [56]")
    changes += 1

# ── Slide 32 ─────────────────────────────────────────────────────────────────
slide = sl(32)
shape = find_shape(slide, "Offline capture, relaying, routing")
if shape:
    replace_in_shape(shape,
        "Offline capture, relaying, routing, prioritization, coordination, analysis, and aggregation under Agile Scrum",
        "AI-assisted capture, routing, prioritization, coordination, analysis, and aggregation under Agile Scrum")
    changes += 1

# ── Slide 33 ─────────────────────────────────────────────────────────────────
slide = sl(33)
shape = find_shape(slide, "Offline Communication")
if shape: set_shape_text(shape, "Offline Synchronization"); changes += 1

shape = find_shape(slide, "Kotlin MeshNetworkPlugin")
if shape:
    set_shape_text(shape,
        "IndexedDB offline queue; uploads automatically when connectivity returns; "
        "unique report ID ensures idempotent sync")
    changes += 1

shape = find_shape(slide, "unique mesh packet ID prevents duplicates")
if shape:
    replace_in_shape(shape, "unique mesh packet ID prevents duplicates", "unique report ID prevents duplicates")
    changes += 1

# ── Slide 34 ─────────────────────────────────────────────────────────────────
slide = sl(34)
shape = find_shape(slide, "Three delivery paths keep reports moving")
if shape:
    set_shape_text(shape, "Two operating modes; offline sync as connectivity fallback")
    changes += 1

for substr in [
    "MESH MODE",
    "broadcasts it over BLE",
    "broadcast it over BLE",
    "Responder / gateway",
    "Relays",
]:
    shape = find_shape(slide, substr)
    if shape: clear_shape(shape); changes += 1

# Clear standalone "Victim" node label in mesh flow
for shape in slide.shapes:
    if shape.has_text_frame and shape_text(shape).strip() == "Victim":
        clear_shape(shape); changes += 1; break

# Update deduplication note (remove mesh packet reference)
shape = find_shape(slide, "mesh packet ID ensures that one SOS arriving by several paths")
if shape:
    set_shape_text(shape,
        "Reports stored offline are sent automatically when a connection returns, "
        "and the unique report ID ensures that one SOS becomes one record.")
    changes += 1

# ── Slide 36 ─────────────────────────────────────────────────────────────────
slide = sl(36)
shape = find_shape(slide, "mesh communication are interdependent")
if shape:
    replace_in_shape(shape,
        "offline storage, and mesh communication are interdependent",
        "offline storage, and AI decision-support modules are interdependent")
    changes += 1

# ── Slide 43 ─────────────────────────────────────────────────────────────────
slide = sl(43)
shape = find_shape(slide, "Online SOS report and offline SOS relayed over the mesh")
if shape:
    set_shape_text(shape, "Online SOS report and offline queue with automatic synchronization")
    changes += 1

shape = find_shape(slide, "Figure 7. Offline SOS: queued, relayed with decreasing hops")
if shape:
    set_shape_text(shape,
        "Figure 7. Offline SOS: queued on device, uploaded idempotently by report ID when "
        "connectivity returns, ACK returned to victim")
    changes += 1

# ── Slide 45 ─────────────────────────────────────────────────────────────────
slide = sl(45)
shape = find_shape(slide, "Victim App: Feedback, Evacuation, and Mesh")
if shape: set_shape_text(shape, "Victim App: Feedback, Evacuation, and AI Tools"); changes += 1

shape = find_shape(slide, "Post-rescue rating, evacuation support, and offline mesh status")
if shape:
    set_shape_text(shape, "Post-rescue rating, evacuation support, and AI evacuation finder")
    changes += 1

shape = find_shape(slide, "Fig. 14 · Mesh status and settings")
if shape:
    set_shape_text(shape, "Fig. 14 · Evacuation center AI recommendation and settings")
    changes += 1

shape = find_shape(slide, "Offline mesh status, responder Mesh Center")
if shape:
    replace_in_shape(shape,
        "Offline mesh status, responder Mesh Center, and victim settings",
        "Evacuation center AI recommendation details and victim settings")
    changes += 1

shape = find_shape(slide, "The web preview used for these captures shows BLE mesh as unavailable")
if shape:
    set_shape_text(shape,
        "The web preview shows the full AI recommendation workflow available in both "
        "the Android app and the PWA.")
    changes += 1

# ── Slide 50 ─────────────────────────────────────────────────────────────────
slide = sl(50)
shape = find_shape(slide, "Native mesh module, domain entities")
if shape:
    set_shape_text(shape, "Domain entities, AI decision models, and principal database tables")
    changes += 1

shape = find_shape(slide, "Figure 33. Class diagram of the mesh module")
if shape:
    set_shape_text(shape,
        "Figure 33. Class diagram of the AI decision-support models and domain entities")
    changes += 1

# ── Slide 62 ─────────────────────────────────────────────────────────────────
slide = sl(62)
shape = find_shape(slide, "Android 7.0+ with BLE, GPS")
if shape:
    replace_in_shape(shape,
        "Android 7.0+ with BLE, GPS, camera · victim/responder node; QR scanning",
        "Android 7.0+ with GPS, camera · victim/responder node; QR scanning")
    changes += 1

shape = find_shape(slide, "At least three brands · mesh testing")
if shape:
    replace_in_shape(shape, "mesh testing", "AI priority score validation")
    changes += 1

# ── Slide 63 ─────────────────────────────────────────────────────────────────
slide = sl(63)
shape = find_shape(slide, "Victim · Relay · Responder phones")
if shape: set_shape_text(shape, "Victim · Responder phones"); changes += 1

shape = find_shape(slide, "SurvAIve PH app, MeshNetworkService, IndexedDB; linked by BLE GATT")
if shape:
    set_shape_text(shape, "SurvAIve PH app, IndexedDB offline queue; connected to cloud via HTTPS")
    changes += 1

# ── Slide 65 ─────────────────────────────────────────────────────────────────
slide = sl(65)
shape = find_shape(slide, "Priority Score Validation and Mesh Test Procedure")
if shape: set_shape_text(shape, "Priority Score Validation"); changes += 1

shape = find_shape(slide, "Expert agreement for the rules; a controlled matrix for the relay")
if shape:
    set_shape_text(shape, "Expert agreement for the AI priority scoring rules (Objective 3)")
    changes += 1

for substr in [
    "MESH TEST MATRIX",
    "Airplane mode with Bluetooth",
    "Number of hops",
    "Participating devices",
    "Environment",
    "Adjacent node distance",
    "Device manufacturers",
    "Connectivity condition",
    "Indoor campus",
    "Open field",
    "Barangay, Del Carmen",
    "Clocks of the test phones",
    "No Internet",
    "Intermittent",
    "Recovery after reconnection",
]:
    shape = find_shape(slide, substr)
    if shape: clear_shape(shape); changes += 1

# Clear standalone numeric shapes used only in the mesh matrix
# Keep priority score shapes: "3–5", "50", "κw", "Critical", "High", "Moderate", "Low"
keep_texts = {"3–5", "50", "κw", "Critical", "High", "Moderate", "Low",
              "DRRM practitioners rate independently", "written emergency scenarios",
              "percent agreement and weighted Cohen's kappa against the score",
              "PRIORITY SCORE VALIDATION"}
mesh_values = {"1", "2", "3", "4", "5", "6", "8", "5 m", "10 m", "20 m", "30 m"}
for shape in slide.shapes:
    if shape.has_text_frame:
        t = shape_text(shape).strip()
        if t in mesh_values and t not in keep_texts:
            clear_shape(shape); changes += 1

# ── Slide 68 ─────────────────────────────────────────────────────────────────
slide = sl(68)
shape = find_shape(slide, "Keeps emergency information flowing when the towers fail")
if shape:
    set_shape_text(shape,
        "Addresses the absence of AI-assisted emergency coordination in Philippine disaster "
        "response by integrating incident assessment, intelligent service-type routing, responder "
        "coordination, GIS-based situational awareness, and policy intelligence in one hybrid "
        "mobile and Web/PWA platform for typhoon-prone communities.")
    changes += 1

shape = find_shape(slide, "Three delivery paths (cloud, local hotspot server, and phone-to-phone relay)")
if shape:
    set_shape_text(shape,
        "An online-primary architecture (cloud database via Supabase) with a local hotspot "
        "server fallback and an offline device queue that synchronizes when connectivity returns.")
    changes += 1

# ── Slide 2: Outline ─────────────────────────────────────────────────────────
slide = sl(2)
shape = find_shape(slide, "BLE · DTN relay · Rule-based AI · Platform")
if shape:
    replace_in_shape(shape, "BLE · DTN relay · Rule-based AI · Platform",
                     "AI Decision Support · Offline Sync · Platform")
    changes += 1
shape = find_shape(slide, "Testing · Mesh · Priority · SUS pilot")
if shape:
    replace_in_shape(shape, "Testing · Mesh · Priority · SUS pilot",
                     "Testing · Priority · AI Validation · SUS pilot")
    changes += 1

# ── Slide 10: Features ────────────────────────────────────────────────────────
slide = sl(10)
shape = find_shape(slide, "Phone-to-phone Bluetooth relay, up to five phones away")
if shape:
    clear_para_matching(shape, "Phone-to-phone Bluetooth relay")
    changes += 1

# ── Slide 14: Specific Objectives ────────────────────────────────────────────
slide = sl(14)
shape = find_shape(slide, "To implement an offline BLE and Wi-Fi Direct peer-to-peer mesh network")
if shape:
    replace_in_shape(shape,
        "To implement an offline BLE and Wi-Fi Direct peer-to-peer mesh network for transmitting "
        "SOS reports and rescue-related data without internet or cellular connectivity through "
        "nearby compatible devices serving as relay nodes.",
        "To integrate AI-assisted functionalities into SurvAIve PH, including emergency incident "
        "assessment and priority scoring, response delay analysis, responder field intelligence, "
        "an evacuation center recommendation engine with capacity forecasting, AI Situational "
        "Analytics, and an AI Policy Intelligence Center.")
    changes += 1

# ── Slide 27: Platform tech ───────────────────────────────────────────────────
slide = sl(27)
shape = find_shape(slide, "Web Bluetooth is central-only")
if shape:
    replace_in_shape(shape,
        "PWA: Installable; offline through service workers [58]; Web Bluetooth is central-only [20]",
        "PWA: Installable; offline through service workers and cached assets [58]")
    changes += 1

# ── Slide 32: Agile Scrum ─────────────────────────────────────────────────────
slide = sl(32)
shape = find_shape(slide, "decision-support modules, offline storage, and mesh communication")
if shape:
    replace_in_shape(shape,
        "offline storage, and mesh communication are interdependent",
        "AI decision-support modules, offline storage, and synchronization are interdependent")
    changes += 1

# ── Slide 35: Schedule ────────────────────────────────────────────────────────
slide = sl(35)
shape = find_shape(slide, "Native BLE mesh and offline layer")
if shape:
    replace_in_shape(shape, "Native BLE mesh and offline layer",
                     "AI decision support and offline synchronization")
    changes += 1
shape = find_shape(slide, "System and mesh testing")
if shape:
    replace_in_shape(shape, "System and mesh testing", "System and AI validation testing")
    changes += 1

# ── Slide 38: Use Case ────────────────────────────────────────────────────────
slide = sl(38)
shape = find_shape(slide, "Relay SOS over mesh")
if shape:
    replace_in_shape(shape, " · Relay SOS over mesh", "")
    changes += 1

# ── Slide 50: Service-Type Routing ───────────────────────────────────────────
slide = sl(50)
shape = find_shape(slide, "carried in the mesh packet")
if shape:
    replace_in_shape(shape,
        "Stored in the service_type array and carried in the mesh packet. Each agency's view "
        "is automatically filtered by its type; LGU administrators see all. Routing is by "
        "category, with no automatic dispatch.",
        "Stored in the service_type field. Each agency's dashboard is automatically filtered "
        "by its type; LGU administrators see all. Routing is by category, with no automatic dispatch.")
    changes += 1

# ── Slide 51: Offline Sync ────────────────────────────────────────────────────
slide = sl(51)
shape = find_shape(slide, "meshPacketId")
if shape:
    replace_in_shape(shape,
        "sos_queue store with synced, retryCount, and meshPacketId fields",
        "sos_queue store with synced, retryCount, and reportId fields")
    changes += 1
shape = find_shape(slide, "mesh_packet_id")
if shape:
    replace_in_shape(shape,
        "Unique mesh_packet_id → one SOS by several paths = one record",
        "Unique report_id → idempotent upload; one queued SOS = one record")
    changes += 1

# ── Slide 53: Security Design ─────────────────────────────────────────────────
slide = sl(53)
shape = find_shape(slide, "Mesh packets are not yet encrypted")
if shape:
    replace_in_shape(shape,
        "Mesh packets are not yet encrypted or cryptographically authenticated; BLE beacon "
        "coordinates are only obfuscated. Known gaps are discussed in Chapter 5.",
        "Offline SOS uploads rely on HTTPS and JWT authentication, which are not enforced during "
        "brief offline periods. Known gaps are discussed in Chapter 5.")
    changes += 1

# ── Slide 59: Testing Plan ────────────────────────────────────────────────────
slide = sl(59)
for substr in [
    "Mesh performance (Obj. 3)",
    "BLE relay under varied hops, nodes, and environments",
    "Success rate, packet loss, latency, hop success, integrity",
]:
    shape = find_shape(slide, substr)
    if shape: clear_shape(shape); changes += 1

# ── Slide 60: Priority Score Validation ──────────────────────────────────────
slide = sl(60)
shape = find_shape(slide, "At least three brands")
if shape: clear_shape(shape); changes += 1

# ============================================================================
# Delete slides (reverse 0-indexed order): 65, 53, 27, 26, 25, 24
# Slide 25 BLE/GATT, 26 Wi-Fi Direct, 27 DTN, 28 MeshPacket, 54 Mesh Algorithm, 66 Mesh Perf
# ============================================================================
for idx in sorted([65, 53, 27, 26, 25, 24], reverse=True):
    delete_slide(prs, idx)

# ============================================================================
# Save
# ============================================================================
prs.save(str(DECK))
print(f"Done. {changes} text changes applied.")
print(f"Slide count: {len(prs.slides)} (expected 62)")
