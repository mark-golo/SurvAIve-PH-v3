"""
Reframe Capstone Manuscript: Offline-first narrative → AI-Assisted primary focus.
Applies all changes from the approved plan.
"""
import sys, os, shutil
sys.stdout.reconfigure(encoding="utf-8")

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

DOCX = r"c:\xampp\htdocs\SurvAIve PH v3\SurvAIve PH Capstone Manuscript.docx"
OUT  = r"c:\xampp\htdocs\SurvAIve PH v3\SurvAIve PH Capstone Manuscript_reframed.docx"

doc = Document(DOCX)
paras = doc.paragraphs

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def set_para_text(para, new_text):
    """Replace all runs of a paragraph with new_text, preserving first run format."""
    runs = para.runs
    if not runs:
        para.add_run(new_text)
        return
    runs[0].text = new_text
    for r in runs[1:]:
        r.text = ""

def find_para(search):
    sl = search.lower()
    for i, p in enumerate(paras):
        if sl in p.text.lower():
            return i, p
    return None, None

def find_heading(text):
    tl = text.lower()
    for i, p in enumerate(paras):
        if p.style.name.startswith("Heading") and tl in p.text.lower():
            return i, p
    return None, None

def insert_para_after(ref_para, text, style_name=None):
    """Add paragraph at doc end, then move it immediately after ref_para."""
    if style_name:
        p = doc.add_paragraph(text, style_name)
    else:
        p = doc.add_paragraph(text)
    # Move: p._p is currently at end of body; use addnext to position it
    ref_para._p.addnext(p._p)
    return p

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
# CHAPTER 1 — INTRODUCTION
# ===========================================================================
print("--- Chapter 1 ---")

# [38] Opening paragraph — shift from connectivity-fails to AI-coordination-gap
idx, para = find_para("These platforms, however, share a structural dependency: they assume that cellular networks")
if para:
    set_para_text(para,
        "Disaster-prone societies increasingly rely on digital platforms to warn the public, report incidents, "
        "and coordinate rescue. Mobile applications, geospatial dashboards, and artificial intelligence now "
        "support early warning, incident analysis, and situational awareness across many countries [1]. "
        "These platforms, however, vary in how well they support the real-time operational decisions that "
        "emergency coordinators must make under time pressure and information overload. Routing an SOS report "
        "to the right agency, assessing its urgency against dozens of incoming cases, tracking its resolution, "
        "and converting accumulated data into situational intelligence require capabilities that most existing "
        "systems either lack or leave to manual coordination.")
    print(f"  OK [{idx}]: Chapter opening (AI-coordination framing)")
else:
    print("  NOT FOUND: Chapter opening paragraph")

# [43] Four unsatisfactory conditions — rewrite as AI-centered deficiencies
idx, para = find_para("Four unsatisfactory conditions motivated the project. The first is communication failure")
if para:
    set_para_text(para,
        "Four deficiencies in the existing approach motivated the project. The first is inconsistent incident "
        "assessment. When emergency reports arrive, coordinators must judge urgency from free-text descriptions "
        "or verbal calls without a standardized method, increasing the risk that critical cases are delayed "
        "while less urgent ones are processed first. The second is uncertainty about the recipient. An accident, "
        "medical emergency, fire, police matter, or maritime incident each calls for a different responding "
        "agency, yet the resident under stress may not know whom to contact, and contact details change or are "
        "scattered across offices. The nationwide Emergency 911 hotline established under Executive Order No. 56 "
        "provides a single number [12], but reaching the right agency and conveying urgency still depend on the "
        "caller. The third is the absence of a consolidated, real-time population picture. Local authorities "
        "must know not only who has asked for help but also how many constituents are safe, in critical "
        "condition, or unaccounted for across all barangays, and manual consolidation of such reports is too "
        "slow for time-critical response. The fourth is that the records produced during response are rarely "
        "converted into evidence for local planning and policy, leaving LGUs without systematic data to identify "
        "recurring hotspots, evaluate response efficiency, or draft informed preparedness policies.")
    print(f"  OK [{idx}]: Four conditions (AI-centered)")
else:
    print("  NOT FOUND: Four conditions paragraph")

# [44] Remove "carry it across nearby devices"
idx, para = find_para("carry it across nearby devices")
if para:
    set_para_text(para,
        "There is a clear desire for a better way of working. Instead of requiring residents to find the right "
        "number and hoping that a call connects, an information system can capture a structured emergency report, "
        "direct it to the appropriate service, rank it by urgency based on objective criteria, track it to "
        "resolution, and combine it with every other report into a shared operational view that also informs "
        "later decisions.")
    print(f"  OK [{idx}]: Remove relay phrase from para [44]")
else:
    print("  NOT FOUND: relay phrase para")

# [45] Existing work framing — shift from connectivity/relay to AI gap
idx, para = find_para("Communication research has demonstrated device-to-device and wide-area radio networking")
if para:
    set_para_text(para,
        "Existing work has advanced parts of this vision without joining them. AI and decision-support research "
        "has demonstrated intelligent message prioritization and resource optimization, but it typically operates "
        "at the network level and does not extend to rescue case management [16], [17], [38]. GIS-based "
        "platforms such as HANDA and GeoRiskPH are strong in hazard intelligence and early warning but are not "
        "designed for real-time incident triage or rescue coordination [18], [19]. Phone-based communication "
        "tools offer connectivity without an AI assessment layer [14]. The problem that remains is the lack of "
        "a single platform that can assess the urgency of individual SOS reports using AI, route them to the "
        "right agency, support the rescue workflow to resolution, aggregate individual reports into a population "
        "safety picture, and generate evidence-based recommendations for disaster governance.")
    print(f"  OK [{idx}]: Existing work (AI-gap framing)")
else:
    print("  NOT FOUND: Existing work paragraph")

# [47] Purpose and Description
idx, para = find_para("SurvAIve PH is an AI-powered, hybrid mobile")
if para:
    set_para_text(para,
        "SurvAIve PH is an AI-assisted, hybrid mobile and Web/PWA disaster response intelligence and emergency "
        "coordination system for typhoon-prone communities. It was developed so that any person in an emergency "
        "can send a structured request for help through a smartphone or web browser, and so that those "
        "responsible for rescue can see, assess, rank, assign, and act on those requests from a shared view "
        "guided by AI-assisted decision support.")
    print(f"  OK [{idx}]: Purpose and Description")
else:
    print("  NOT FOUND: Purpose para")

# [49] Rationale — remove device-to-device relaying
idx, para = find_para("opportunistic device-to-device relaying")
if para:
    set_para_text(para,
        "The project is timely because disaster exposure in the Philippines remains among the highest in the "
        "world [3], while the national government has only recently moved to consolidate hazard information "
        "through platforms such as HANDA, launched in 2026 [18]. It is relevant because the last-mile problem "
        "of assessing, routing, and tracking individual emergency reports in real time is not addressed by "
        "hazard maps or early warning alone. Its contribution to the field of information technology lies in "
        "integrating AI-assisted emergency incident assessment, intelligent service-type routing, GIS-based "
        "situational awareness, and policy intelligence in a single working system designed around Philippine "
        "DRRM practice.")
    print(f"  OK [{idx}]: Rationale (remove device-to-device relaying)")
else:
    print("  NOT FOUND: Rationale para")

# [51] Possible Solution — AI-first framing
idx, para = find_para("The system addresses each unsatisfactory condition directly")
if para:
    set_para_text(para,
        "The system addresses each deficiency directly. Inconsistent incident assessment is addressed by an "
        "AI-assisted priority scoring engine that evaluates each report against standardized criteria—situation "
        "type, number of people affected, age group, and special conditions—and ranks it so that coordinators "
        "see the most critical cases first. Uncertainty about the recipient is addressed by asking the resident "
        "only what kind of help is needed, namely disaster, medical, fire, crime or security, or maritime "
        "assistance, and routing the report automatically to the corresponding agency's dashboard. Connectivity "
        "loss is addressed as a supporting concern by storing reports on the device and uploading them "
        "automatically when a connection returns, or via the LGU local server when Internet is unavailable. "
        "The absence of a consolidated population picture is addressed by aggregating safety status reports "
        "and SOS records per barangay and municipality in real time, with AI Situational Analytics that flag "
        "surging zones. The gap between response and planning is addressed by an AI Policy Intelligence Center "
        "that analyzes accumulated records and drafts actionable recommendations for review by the LGU.")
    print(f"  OK [{idx}]: Possible Solution (AI-first)")
else:
    print("  NOT FOUND: Solution para")

# [68] Contribution to Knowledge
idx, para = find_para("documented, reusable architecture for hybrid offline-first emergency systems")
if para:
    set_para_text(para,
        "The project contributes a documented, reusable architecture for AI-assisted emergency coordination "
        "systems that integrates rule-based decision support with mobile SOS reporting, GIS-based situational "
        "awareness, and multi-agency coordination. It contributes transparent, auditable models for incident "
        "prioritization, response delay analysis, responder field intelligence, evacuation center "
        "recommendation, situational analytics, and policy recommendation that practitioners can inspect and "
        "refine. It also documents the existing disaster response procedures of a Philippine island municipality "
        "and provides a local testbed for future research in AI-assisted disaster informatics.")
    print(f"  OK [{idx}]: Contribution to Knowledge")
else:
    print("  NOT FOUND: Contribution para")

# [70] Implications — remove mesh relay dependency sentence
idx, para = find_para("Because a relay depends on nearby participating phones")
if para:
    set_para_text(para,
        "If the evaluation supports the design, LGUs may be able to improve emergency response coordination "
        "using smartphones and computers that they already own, with AI assistance that makes coordination "
        "more consistent, faster, and evidence-based. The system also has implications for local policy on "
        "data privacy, on community preparedness, and on the pre-registration of vulnerable households. "
        "Greater community participation in registration and status reporting expands the AI-assisted "
        "population picture, which implies that preparedness campaigns are part of the solution.")
    print(f"  OK [{idx}]: Implications (remove relay dependency)")
else:
    print("  NOT FOUND: Implications para")

# [81] Scope — AI as purpose
idx, para = find_para("The general purpose of the project is to maintain the flow of emergency information")
if para:
    set_para_text(para,
        "The general purpose of the project is to enhance disaster response coordination and emergency "
        "management through AI-assisted technologies, and to support rescue operations and disaster governance. "
        "The target users are victims and community users, field responders, response agencies (MDRRMO, hospital "
        "or ambulance services, BFP, PNP, and PCG), LGU administrators, and camp managers of the pilot "
        "municipality. Development began in August 2026 and has continued through iterative sprints. The "
        "investigation, testing, and pilot activities are scheduled from September to December 2026.")
    print(f"  OK [{idx}]: Scope (AI as purpose)")
else:
    print("  NOT FOUND: Scope para")

# [82] Scope definition — add AI-assisted prioritization
idx, para = find_para("intelligent emergency routing refers to service-type routing")
if para:
    set_para_text(para,
        "In this study, SOS and victim reporting covers the SOS report and the one-touch Quick Safety Status "
        "(Safe or Unsafe), automatically aggregated by barangay and municipality. Intelligent emergency routing "
        "refers to service-type routing, by which each report is shown to the agencies whose service was "
        "requested, and AI-assisted prioritization, by which reports are ranked by urgency score. The scope "
        "of each major function is shown in Table 1.")
    print(f"  OK [{idx}]: Scope definition (add AI prioritization)")
else:
    print("  NOT FOUND: Scope definition para")

# [90] Battery/terrain limitation — remove "Radio range"
idx, para = find_para("Radio range and device endurance vary with obstacles")
if para:
    set_para_text(para,
        "Device endurance and connectivity. Device battery life and Internet connectivity vary with power "
        "supply disruptions, weather, and terrain. The system uses online services as its primary mode and "
        "offline synchronization as a backup; a prolonged loss of both cellular and hotspot connectivity will "
        "delay SOS uploads until a connection is restored.")
    print(f"  OK [{idx}]: Battery/terrain limitation")
else:
    print("  NOT FOUND: Battery/terrain limitation para")

# ===========================================================================
# CHAPTER 2 — REVIEW OF RELATED LITERATURE
# ===========================================================================
print("\n--- Chapter 2 ---")

# Heading [100]: rename first literature section
idx, para = find_heading("Infrastructure-Independent Emergency Communication")
if para:
    set_para_text(para, "AI and Decision Support in Emergency Response")
    print(f"  OK [{idx}]: Heading renamed → 'AI and Decision Support in Emergency Response'")
else:
    print("  NOT FOUND: Infrastructure-Independent heading")

# [101] Section intro — rewrite as AI decision support stream
idx, para = find_para("The first major stream concerns communication that survives infrastructure failure")
if para:
    set_para_text(para,
        "The first major stream of work concerns the application of AI and automated decision support to "
        "emergency response operations. The challenge of prioritizing emergencies under time pressure and "
        "information overload is well documented. Carreras-Coch et al. provide a broad foundation, reviewing "
        "emergency communication technologies and proposing a heterogeneous architecture designed to handle "
        "the complexity of disaster scenarios [1]. Pliekhov demonstrated that AI-driven message prioritization "
        "can rank emergency SOS messages by urgency in near real time, reporting significant improvements in "
        "delivery of high-priority messages in simulation [16]. Perera extended this direction with ResQNet, "
        "a multi-layer hybrid AI framework that combines priority-aware routing with disaster communication, "
        "arguing that AI prioritization must be embedded in the communication flow rather than applied after "
        "delivery [17]. These works establish that AI-assisted triage is both technically feasible and "
        "operationally necessary, though both rely primarily on simulation and neither addresses the full "
        "rescue coordination workflow.")
    print(f"  OK [{idx}]: Literature section intro (AI decision support stream)")
else:
    print("  NOT FOUND: Literature section intro")

# [102] Equipment group — reframe as AI + dedicated hardware
idx, para = find_para("One group of studies employs dedicated equipment")
if para:
    set_para_text(para,
        "A related group of studies applies AI and analytics to dedicated infrastructure deployments. "
        "Tham et al. evaluated NerveNet nodes combining Wi-Fi and LoRa for disaster-resilient networking [15]. "
        "Rekha et al. built solar-powered ESP32 nodes with an offline web interface for field data "
        "collection [24]. Huang et al. applied deep reinforcement learning to optimize the deployment of "
        "emergency communication hubs, demonstrating that AI-guided placement can reduce coverage gaps [38]. "
        "Ortigoso et al. and Khamaisi et al. explored hybrid radio architectures that integrate AI-managed "
        "network control [25], [26]. These systems demonstrate the value of AI-guided resource optimization, "
        "but they depend on purpose-built hardware that must be purchased, pre-positioned, and maintained, "
        "which is a barrier for resource-constrained LGUs.")
    print(f"  OK [{idx}]: Equipment group (AI + dedicated hardware framing)")
else:
    print("  NOT FOUND: Equipment group para")

# [103] Smartphone group — reframe as AI-assisted coordination gap
idx, para = find_para("A third group, closest to this project, uses only ordinary smartphones")
if para:
    set_para_text(para,
        "A third group explores AI-assisted coordination through ordinary smartphones. Salamanca et al. "
        "developed Conecta2, an Android application that enables ad hoc communication between smartphones "
        "and location estimation in areas without infrastructure [14]. Behrooz and Ilbeigi showed that "
        "smartphones in an ad hoc network can estimate locations without GPS [31]. These studies confirm "
        "that smartphones can serve as the primary hardware for disaster coordination. What they lack is an "
        "AI layer that assesses incident urgency, routes reports to appropriate agencies, and provides "
        "situational intelligence to coordinators.")
    print(f"  OK [{idx}]: Smartphone group (AI-assisted framing)")
else:
    print("  NOT FOUND: Smartphone group para")

# Heading [104]: rename second literature section
idx, para = find_heading("Intelligent and Priority-Aware Resilient Networks")
if para:
    set_para_text(para, "GIS-Based Situational Awareness and Coordination")
    print(f"  OK [{idx}]: Heading renamed → 'GIS-Based Situational Awareness and Coordination'")
else:
    print("  NOT FOUND: Intelligent/Priority-Aware heading")

# [105] Routing AI group — reframe as GIS/coordination gap
idx, para = find_para("A further trend applies intelligence within the network itself")
if para:
    set_para_text(para,
        "A second stream applies AI and optimization to real-time situational awareness and resource "
        "coordination. Ozen and Ozen modified AODV to introduce priority queuing for emergency data in ad hoc "
        "networks [34]. Chandra et al. combined multiple network metrics with AI-assisted routing and reported "
        "delay reductions in simulation [35]. Chaitrashree et al. and Islam and Hasan explored machine-learning "
        "approaches to network routing [36], [37]. Critically, all of these works treat priority as a property "
        "of network traffic rather than a judgment about a person's condition or the urgency of a rescue case. "
        "They measure routing delay, not rescue outcome. The gap SurvAIve PH addresses is not network routing "
        "but operational coordination: identifying which victim needs help first, ensuring that the right "
        "agency receives the report, and tracking the case to resolution.")
    print(f"  OK [{idx}]: Routing/AI group (GIS/coordination gap framing)")
    # INSERT bridging paragraph after [105] (before Related Systems heading)
    new_p = insert_para_after(para,
        "Offline-capable communication is a supporting concern for AI-assisted coordination in "
        "connectivity-disrupted areas. The local-first software principle advocates treating the network as "
        "an enhancement rather than a requirement [56], [57]. Progressive Web Applications enable web-based "
        "dashboards to serve offline through service workers and cached assets [58]. Capacitor extends web "
        "applications to native Android, adding background services and local notifications [59]. These "
        "technologies allow SurvAIve PH to store SOS reports on the device and upload them automatically "
        "when connectivity returns, ensuring that the AI-assisted coordination workflow continues even "
        "during brief outages.", 'Normal')
    print(f"  INSERTED: Offline-as-supporting paragraph after [{idx}]")
else:
    print("  NOT FOUND: Routing AI group para")

# [115] Synthesis part 1
idx, para = find_para("The literature reviewed establishes three conclusions. First, communication can continue")
if para:
    set_para_text(para,
        "The literature reviewed establishes three conclusions. First, AI has been applied to message "
        "prioritization and network routing in disaster scenarios [16], [17], [38], but these applications "
        "optimize message delivery rather than the rescue decision itself. No studied work provides "
        "AI-assisted incident assessment from the responder's perspective: determining which victim is most "
        "critical, which agency should respond, how long a case has been waiting, and whether response "
        "resources are optimally distributed. Second, GIS-based situational awareness has been advanced in "
        "hazard mapping and population exposure, but integration with real-time SOS data, responder tracking, "
        "and AI-assisted analytics in one operational platform is absent from the literature.")
    print(f"  OK [{idx}]: Synthesis para 1 (AI-gap)")
else:
    print("  NOT FOUND: Synthesis para 1")

# [116] Synthesis part 2
idx, para = find_para("The works most pertinent to SurvAIve PH are therefore Conecta2")
if para:
    set_para_text(para,
        "The Philippine platforms reviewed—HANDA [18], GeoRiskPH [19], GeoMapperPH [40], and "
        "HazardHunterPH [41]—are authoritative for hazard intelligence and early warning and represent the "
        "current state of Philippine disaster informatics. HANDA incorporates AI-assisted tools but serves "
        "preparedness and early warning, not real-time rescue coordination. None of these platforms addresses "
        "the last-mile problem: routing a specific resident's SOS to the right agency, tracking it to "
        "resolution, and aggregating it with peer reports for AI-assisted situational analysis and "
        "policy support.")
    print(f"  OK [{idx}]: Synthesis para 2 (Philippine platforms)")
else:
    print("  NOT FOUND: Synthesis para 2")

# [117] Synthesis part 3 — justification
idx, para = find_para("The present project is not a duplication of these works")
if para:
    set_para_text(para,
        "The present project is not a duplication of these works. It extends them by filling a gap in "
        "operational integration. AI-assisted prioritization systems (Pliekhov, Perera) remain at the network "
        "or message level. Philippine hazard platforms operate at the community and regional level. What "
        "remains missing is a unified, mobile platform that assesses the urgency of an individual SOS, routes "
        "it to the appropriate responder, tracks the case lifecycle, aggregates reports into a real-time "
        "population safety picture, and derives AI-assisted analytics and policy recommendations—all in a "
        "workflow designed around Philippine DRRM practice and evaluated with actual DRRM personnel through "
        "the System Usability Scale.")
    print(f"  OK [{idx}]: Synthesis para 3 (justification)")
else:
    print("  NOT FOUND: Synthesis para 3")

# ===========================================================================
# CHAPTER 3 — TECHNICAL BACKGROUND
# ===========================================================================
print("\n--- Chapter 3 ---")

# [119] Chapter intro — AI as primary technical foundation
idx, para = find_para("This chapter discusses the technical concepts underlying SurvAIve PH. It explains the rule-based")
if para:
    set_para_text(para,
        "This chapter discusses the technical concepts underlying SurvAIve PH. It explains the AI-assisted "
        "decision-support models at the core of the system: emergency incident assessment and priority "
        "scoring, response delay analysis, responder field intelligence, situational analytics, evacuation "
        "center recommendation and capacity forecasting, and policy intelligence. It also covers the web "
        "platform technologies and offline synchronization that ensure the system operates reliably under "
        "variable connectivity, and the instrument used for usability evaluation.")
    print(f"  OK [{idx}]: Ch3 intro (AI as primary foundation)")
else:
    print("  NOT FOUND: Ch3 intro para")

# INSERT Response Delay Analysis and Responder Field Intelligence BEFORE [136]
# (after [135] = OSRM paragraph, before Offline-First heading)
idx_osrm, para_osrm = find_para("Distance is computed with the haversine great-circle formula")
if para_osrm:
    # Insert in REVERSE order because each insertion goes immediately after para_osrm
    # Final order: [135 OSRM] → [H3 Response Delay] → [Para Response Delay] →
    #              [H3 Responder Field] → [Para Responder Field] → [136 Offline heading]

    # 4th insertion (last in final order) → Responder Field Intelligence paragraph
    p4 = insert_para_after(para_osrm,
        "Responder field intelligence refers to the information surfaced to a field responder to support "
        "decision-making during rescue. The responder's application displays the ranked list of active "
        "assignments ordered by priority score, the GPS location and address of each reported victim, the "
        "number of people involved and any special conditions, the route to the site, the case history with "
        "all status updates, and the location of the nearest available evacuation center. The responder load "
        "predictor, part of the AI and Decision Support Layer, estimates the number of active assignments "
        "per responder and flags overloaded responders to the LGU administrator, who can redistribute cases.",
        'Normal')

    # 3rd insertion → Responder Field Intelligence heading
    p3 = insert_para_after(para_osrm, "Responder Field Intelligence", 'Heading 3')

    # 2nd insertion → Response Delay Analysis paragraph
    p2 = insert_para_after(para_osrm,
        "Response delay analysis monitors the time between key lifecycle events for each SOS report: "
        "submission, acknowledgment, responder assignment, responder arrival, and resolution. The system "
        "flags cases that have remained unacknowledged beyond a configurable threshold and surfaces them in "
        "the coordinator's dashboard as overdue. The delay data are aggregated per agency and per barangay "
        "for the AI Situational Analytics module, which incorporates delay patterns in its surge and workload "
        "assessment. Response time benchmarks for each service type can be configured by the LGU administrator.",
        'Normal')

    # 1st insertion → Response Delay Analysis heading
    p1 = insert_para_after(para_osrm, "Response Delay Analysis", 'Heading 3')

    print(f"  OK [{idx_osrm}]: Inserted Response Delay Analysis + Responder Field Intelligence sections")
else:
    print("  NOT FOUND: OSRM/haversine paragraph for Ch3 insertion")

# Rename Heading 2 "Offline-First and Web Platform Technologies"
idx, para = find_heading("Offline-First and Web Platform Technologies")
if para:
    set_para_text(para, "Web Platform Technologies and Offline Synchronization")
    print(f"  OK [{idx}]: Renamed heading → 'Web Platform Technologies and Offline Synchronization'")
else:
    print("  NOT FOUND: Offline-First heading")

# Update para [137] — offline-first section intro
idx, para = find_para("Offline-first design treats the local device as the primary location of data")
if para:
    set_para_text(para,
        "The system uses online services as its primary mode and employs offline synchronization as a "
        "fallback for connectivity interruptions. SOS reports that cannot be delivered immediately are stored "
        "in IndexedDB through browser-side storage [57] and uploaded automatically when a connection is "
        "restored. The local-first software principle underpins this approach: data is preserved on the "
        "device during outages and merged with the cloud database on reconnection [56].")
    print(f"  OK [{idx}]: Offline-First intro (demote to supporting role)")
else:
    print("  NOT FOUND: Offline-first design para")

# ===========================================================================
# CHAPTER 4 — METHODS
# ===========================================================================
print("\n--- Chapter 4 ---")

# [146] Chapter intro — AI-assisted solution emphasis
idx, para = find_para("This chapter presents the conceptual design of SurvAIve PH, the activities undertaken")
if para:
    set_para_text(para,
        "This chapter presents the conceptual design of SurvAIve PH, the activities undertaken to accomplish "
        "each specific objective, and the plans for evaluation. Consistent with the nature of a computing "
        "capstone, the emphasis is on the design of the AI-assisted solution. Data gathered from stakeholders "
        "serve as input to both the system design and the AI decision-support model configuration.")
    print(f"  OK [{idx}]: Ch4 intro (AI-assisted solution)")
else:
    print("  NOT FOUND: Ch4 intro para")

# [148] Conceptual framework — remove "relaying"
idx, para = find_para("offline capture, relaying, routing, prioritization")
if para:
    set_para_text(para,
        "Figure 2 presents the conceptual framework of the project in Input-Process-Output form. The inputs "
        "are the findings on existing procedures and the information that residents, responders, and "
        "administrators supply, together with the connectivity state of the device. The processes transform "
        "these inputs through AI-assisted incident assessment, intelligent routing, prioritization, "
        "coordination, situational analysis, evacuation recommendation, and policy intelligence. The outputs "
        "are the working system, the AI-assisted decision-support information it produces, and the "
        "evaluation results.")
    print(f"  OK [{idx}]: Conceptual framework (remove relaying)")
else:
    print("  NOT FOUND: Conceptual framework para")

# [198] AI Layer description — expand
idx, para = find_para("The AI and Decision Support Layer contains the rule-based priority score")
if para:
    set_para_text(para,
        "The AI and Decision Support Layer is the central operational intelligence of the system. It "
        "contains: the rule-based priority scoring engine that ranks each report by situation type, "
        "population count, age group, and special conditions; the response delay analyzer that flags "
        "overdue cases per configurable thresholds; the responder field intelligence module that surfaces "
        "ranked assignments, case details, and routes to field responders; the AI Situational Analytics "
        "engine with K-means spatial clustering and the responder load predictor; the AI Policy Intelligence "
        "rule engine that generates evidence-based recommendations from accumulated records; and the "
        "evacuation recommendation engine with weighted multi-criteria scoring, capacity forecasting, and "
        "the Smart Evacuation Center Finder.")
    print(f"  OK [{idx}]: AI Layer description (expanded)")
else:
    print("  NOT FOUND: AI Layer description para")

# [202] Modes of Operation — Online as primary
idx, para = find_para("The system moves data along two paths. In Online Mode")
if para:
    set_para_text(para,
        "The system is designed primarily for online operation. In Online Mode—the standard mode—the "
        "application writes directly to the cloud database through Supabase, and dashboards, responder "
        "phones, and the victim's tracking page receive updates in near real time. All AI and Decision "
        "Support Layer functions operate in Online Mode. Local Server Mode is a fallback for LGU hotspot "
        "environments without Internet access: a phone connected to the LGU's hotspot sends supported "
        "requests to the XAMPP server whose default address is 192.168.43.1. Reports stored on the device "
        "during a connectivity interruption are queued and uploaded automatically when a connection returns.")
    print(f"  OK [{idx}]: Modes of Operation (Online as primary)")
else:
    print("  NOT FOUND: Modes of Operation para")

# ===========================================================================
# TABLE 2 — SurvAIve PH row: expand AI cell (col 4) + add Offline Comms (col 2)
# ===========================================================================
print("\n--- Tables ---")
t2 = doc.tables[2]
row13 = t2.rows[13]
# col 4 = AI
set_cell(row13.cells[4],
    "Rule-based incident assessment, priority scoring, response delay analysis, "
    "responder field intelligence, evacuation forecasting, situational analytics, "
    "policy intelligence")
print("  OK: Table 2 row 13 col 4 (AI features expanded)")
# col 2 = Offline Comms (currently blank for SurvAIve PH)
set_cell(row13.cells[2], "Offline sync")
print("  OK: Table 2 row 13 col 2 (Offline Comms = Offline sync)")

# ===========================================================================
# SAVE
# ===========================================================================
doc.save(OUT)
print(f"\nSaved: {OUT}")

# ===========================================================================
# QUICK VERIFICATION
# ===========================================================================
print("\n--- Verification ---")
doc2 = Document(OUT)
checks = [
    ("AI-assisted", "AI-assisted appears in doc"),
    ("offline-first emergency systems", "OLD: offline-first architecture (should be GONE)"),
    ("communication failure, in which SOS", "OLD: communication failure framing (should be GONE)"),
    ("carry it across nearby devices", "OLD: relay phrase (should be GONE)"),
    ("Infrastructure-Independent Emergency Communication", "OLD: heading (should be GONE)"),
    ("AI and Decision Support in Emergency Response", "NEW heading in Ch2"),
    ("Response Delay Analysis", "NEW Ch3 section"),
    ("Responder Field Intelligence", "NEW Ch3 section"),
    ("Web Platform Technologies and Offline Synchronization", "RENAMED Ch3 heading"),
    ("inconsistent incident assessment", "NEW: AI problem framing in Ch1"),
]
paras2 = doc2.paragraphs
full_text = "\n".join(p.text for p in paras2)
for phrase, label in checks:
    found = phrase.lower() in full_text.lower()
    status = "PRESENT" if found else "ABSENT"
    print(f"  {status}: {label}")
