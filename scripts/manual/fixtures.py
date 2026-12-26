"""Sample (TEST) data for the User's Manual screenshots.

All names, numbers and incidents are fictional. Timestamps are relative to the
moment the capture starts so "x min ago" labels and "Today" filters look real.
"""
from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from common import HOME_LAT, HOME_LNG, MUNICIPALITY as MUNI, PROVINCE as PROV

R = random.Random(20261210)
NOW = datetime.now(timezone.utc)


def ts(minutes_ago: float = 0, days_ago: float = 0) -> str:
    t = NOW - timedelta(minutes=minutes_ago, days=days_ago)
    return t.strftime("%Y-%m-%dT%H:%M:%S.000Z")


def day(days_ago: int) -> str:
    return (NOW - timedelta(days=days_ago)).strftime("%Y-%m-%d")


BARANGAYS = {
    # name: (lat, lng) — spread across the municipality, on land
    "Del Carmen (Pob.)": (9.8695, 125.9748),
    "San Jose (Pob.)": (9.8662, 125.9790),
    "Antipolo": (9.8838, 125.9905),
    "Bagakay": (9.8521, 125.9932),
    "Bitoon": (9.8950, 126.0070),
    "Cabugao": (9.8405, 125.9851),
    "Cancohoy": (9.9050, 125.9810),
    "Caub": (9.8760, 126.0125),
    "Domoyog": (9.8608, 126.0201),
    "Esperanza": (9.8450, 126.0105),
    "Halian": (9.8902, 125.9686),
    "Jamoyaon": (9.8320, 126.0012),
    "Katipunan": (9.9120, 126.0170),
    "Lobogon": (9.8235, 125.9928),
    "Mabuhay": (9.8790, 126.0290),
    "Mahayahay": (9.8995, 126.0285),
    "Quezon": (9.8550, 125.9705),
    "San Fernando": (9.9185, 125.9950),
    "Sayak": (9.8370, 126.0260),
    "Tuboran": (9.8705, 126.0388),
}

ADMIN_UID  = "6f0a1c2e-0000-4000-8000-00000000a001"
AGENCY_UID = "6f0a1c2e-0000-4000-8000-00000000b001"
RESP_UID   = "6f0a1c2e-0000-4000-8000-00000000c001"
VICTIM_UID = "6f0a1c2e-0000-4000-8000-00000000d001"
CAMP_UID   = "6f0a1c2e-0000-4000-8000-00000000f001"
CAMP_CENTER_ID = 1  # Del Carmen Central School

VICTIM_ID = "VCT-7K4M2QXA"

SVC = {"disaster": "mdrrmo", "medical": "hospital", "fire": "bfp", "crime": "pnp", "maritime": "pcg"}


def jitter(lat, lng, d=0.004):
    return round(lat + R.uniform(-d, d), 6), round(lng + R.uniform(-d, d), 6)


def build():
    S: dict[str, list[dict]] = {}

    # ── Staff ────────────────────────────────────────────────────────────────
    S["admins"] = [
        dict(id=1, name="Ana Liza Reyes", contact_number="09171230001", gmail="mdrrmo.delcarmen@example.ph",
             province=PROV, municipality=MUNI, status="active", is_verified=True, trust_score="HIGH",
             created_at=ts(days_ago=120)),
        dict(id=2, name="Jose Ramon Lim", contact_number="09171230002", gmail="ops.delcarmen@example.ph",
             province=PROV, municipality=MUNI, status="active", is_verified=True, trust_score="HIGH",
             created_at=ts(days_ago=60)),
        dict(id=3, name="Carmela Duran", contact_number="09171230003", gmail="dapa.drrm@example.ph",
             province=PROV, municipality="Dapa", status="inactive", is_verified=True, trust_score="HIGH",
             created_at=ts(days_ago=45)),
    ]
    S["response_agencies"] = [
        dict(id=1, name="MDRRMO Del Carmen", contact_number="09181110001", agency_type="mdrrmo",
             province=PROV, municipality=MUNI, status="active", created_at=ts(days_ago=100)),
        dict(id=2, name="BFP Del Carmen Fire Station", contact_number="09181110002", agency_type="bfp",
             province=PROV, municipality=MUNI, status="active", created_at=ts(days_ago=90)),
        dict(id=3, name="PNP Del Carmen Municipal Police Station", contact_number="09181110003", agency_type="pnp",
             province=PROV, municipality=MUNI, status="active", created_at=ts(days_ago=90)),
        dict(id=4, name="PCG Siargao Sub-Station", contact_number="09181110004", agency_type="pcg",
             province=PROV, municipality=MUNI, status="active", created_at=ts(days_ago=80)),
        dict(id=5, name="Del Carmen Rural Health Unit", contact_number="09181110005", agency_type="hospital",
             province=PROV, municipality=MUNI, status="inactive", created_at=ts(days_ago=70)),
    ]
    resp_rows = [
        ("Juan dela Cruz", "TEAM-01", "Rescue Alpha", "Zone A", "Del Carmen (Pob.)", "on_duty", 4),
        ("Rhea Mae Gonzaga", "TEAM-01", "Rescue Alpha", "Zone A", "Antipolo", "on_duty", 7),
        ("Marlon Bautista", "TEAM-02", "Rescue Bravo", "Zone B", "Caub", "on_duty", 2),
        ("Kristine Ocampo", "TEAM-02", "Rescue Bravo", "Zone B", "Domoyog", "standby", 55),
        ("Rodel Santiago", "TEAM-03", "Medical Charlie", "Zone C", "Cabugao", "on_duty", 9),
        ("Lorna Villanueva", "TEAM-03", "Medical Charlie", "Zone C", "Esperanza", "standby", 180),
    ]
    S["responders"] = []
    for i, (name, team, unit, zone, brgy, duty, seen) in enumerate(resp_rows, start=1):
        lat, lng = jitter(*BARANGAYS[brgy], 0.003)
        S["responders"].append(dict(
            id=i, name=name, contact_number=f"0919222000{i}", gmail=None, province=PROV, municipality=MUNI,
            barangay=brgy, status="active", is_verified=True, trust_score="HIGH", team_id=team, unit_name=unit,
            assigned_zone=zone, assigned_barangay=brgy, duty_status=duty, lat=lat, lng=lng,
            last_seen_at=ts(minutes_ago=seen), created_at=ts(days_ago=90 - i)))

    # ── Victims / constituents ───────────────────────────────────────────────
    first = ["Maria", "Jose", "Liza", "Ramon", "Teresita", "Pedro", "Grace", "Rogelio", "Nenita", "Arnel",
             "Cristina", "Ernesto", "Joy", "Romeo", "Analyn", "Danilo", "Marites", "Efren", "Rowena", "Benjie",
             "Lourdes", "Victor", "Elena", "Noel", "Jocelyn", "Ricardo", "Imelda", "Samuel", "Gina", "Allan",
             "Felicidad", "Mario", "Rosalie", "Edgar", "Shiela", "Ferdinand", "Divina", "Alvin", "Corazon", "Raul"]
    last = ["Santos", "Reyes", "Cruz", "Bautista", "Garcia", "Mendoza", "Torres", "Flores", "Gonzales", "Ramos",
            "Aquino", "Navarro", "Castillo", "Pascual", "Salazar", "Mercado", "Dizon", "Lopez", "Villareal", "Ortega"]
    vulns = [["elderly"], ["pwd"], ["infant"], ["pregnant"], [], [], ["elderly", "pwd"], [], ["infant"], []]
    S["victims"] = []
    S["profiles"] = []
    brgy_names = list(BARANGAYS)
    for i in range(40):
        name = "Maria Santos" if i == 0 else f"{first[i]} {last[i % len(last)]}"
        brgy = "Del Carmen (Pob.)" if i == 0 else brgy_names[i % len(brgy_names)]
        status = R.choice(["active"] * 5 + ["sos_sent", "rescued", "unknown"])
        verified = i % 5 != 3
        vid = VICTIM_ID if i == 0 else "VCT-" + "".join(R.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(8))
        row = dict(
            id=i + 1, victim_id=vid, name=name, contact_number=f"0920333{i:04d}", gmail=None,
            province=PROV, municipality=MUNI, barangay=brgy, sitio=f"Purok {1 + i % 6}",
            household_count=1 + (i * 3) % 7, vulnerabilities=vulns[i % len(vulns)] if i else ["elderly"],
            medical_conditions="Hypertension" if i % 7 == 0 else None,
            emergency_contact_name=f"{first[(i + 7) % 40]} {last[(i + 3) % 20]}",
            emergency_contact_number=f"0921444{i:04d}",
            emergency_contact_relationship=["Spouse", "Parent", "Sibling", "Child", "Neighbor"][i % 5],
            status="active" if i == 0 else status, is_verified=True if i == 0 else verified,
            trust_score="HIGH" if (i == 0 or verified) else "LOW",
            safety_status=["SAFE", "SAFE", "UNSAFE", None][i % 4] if i else "SAFE",
            registration_source="self" if i % 6 else "admin",
            created_at=ts(days_ago=150 - i * 3))
        S["victims"].append(row)
        S["profiles"].append(dict(id=VICTIM_UID if i == 0 else f"00000000-0000-4000-9000-{i:012d}",
                                  role="victim", name=name, contact_number=row["contact_number"],
                                  province=PROV, municipality=MUNI, barangay=brgy, agency_type=None,
                                  status="active" if i % 9 else "inactive", created_at=row["created_at"]))
    S["profiles"] += [
        dict(id=ADMIN_UID, role="admin", name="Ana Liza Reyes", contact_number="09171230001", province=PROV,
             municipality=MUNI, barangay=None, agency_type=None, status="active", created_at=ts(days_ago=120)),
        dict(id=AGENCY_UID, role="response_agency", name="MDRRMO Del Carmen", contact_number="09181110001",
             province=PROV, municipality=MUNI, barangay=None, agency_type="mdrrmo", status="active",
             created_at=ts(days_ago=100)),
        dict(id=RESP_UID, role="responder", name="Juan dela Cruz", contact_number="09192220001", province=PROV,
             municipality=MUNI, barangay="Del Carmen (Pob.)", agency_type=None, status="active",
             created_at=ts(days_ago=89)),
        dict(id=CAMP_UID, role="camp_manager", name="Lourdes Dela Torre", contact_number="09196660001",
             province=PROV, municipality=MUNI, barangay="Del Carmen (Pob.)", agency_type=None, status="active",
             created_at=ts(days_ago=30)),
    ]
    S["camp_managers"] = [
        dict(id=CAMP_UID, name="Lourdes Dela Torre", contact_number="09196660001",
             center_ids=[CAMP_CENTER_ID], province=PROV, municipality=MUNI, status="active",
             created_at=ts(days_ago=30)),
    ]
    needs_pool = ["needs_food", "needs_water", "needs_medical", "needs_psychosocial",
                  "needs_clothing", "needs_bedding", "needs_hygiene"]
    S["evacuee_registrations"] = []
    for i, vic in enumerate(S["victims"][:20]):
        needs = {k: bool((i % 4 == 0 and k in needs_pool[:2]) or (i % 7 == 0)) for k in needs_pool}
        S["evacuee_registrations"].append(dict(
            id=i + 1, center_id=CAMP_CENTER_ID, victim_id=vic["victim_id"],
            evacuee_name=vic["name"], barangay=vic["barangay"],
            household_count=vic["household_count"], vulnerabilities=vic["vulnerabilities"],
            arrival_date=ts(days_ago=R.randint(1, 5)), departure_date=None,
            status="checked_in" if i < 15 else "checked_out",
            created_at=ts(days_ago=5 - i // 4), **needs))

    # ── SOS reports ──────────────────────────────────────────────────────────
    # (minutes_ago, victim_idx|None, brgy, status, people, age, conds, svc, rescue, resp_id, notes, channel)
    sos_spec = [
        (6, 5, "Bitoon", "trapped", 4, "senior", "flooding,needs_evacuation", ["disaster"], "pending", None,
         "Tubig hanggang dibdib na, may lola kami na hindi makalakad. Trapped on the roof.", "internet"),
        (14, None, "Caub", "injured", 2, "adult", "medical_emergency", ["medical", "disaster"], "acknowledged", None,
         "My brother hit his head when the wall collapsed, bleeding.", "internet"),
        (21, 0, "Del Carmen (Pob.)", "trapped", 4, "senior", "flooding,needs_evacuation", ["disaster", "medical"],
         "en_route", 1, "Tubig hanggang tuhod na sa loob ng bahay. Lola ko hindi makalakad, need help po.",
         "internet"),
        (33, 12, "Domoyog", "stranded", 3, "adult", "flooding", ["disaster"], "on_scene", 3,
         "Stranded sa second floor, rising water.", "internet"),
        (47, None, "Cabugao", "injured", 1, "senior", "medical_emergency", ["medical", "disaster"], "pending",
         None, "Lolo fell and cannot stand, chest pain.", "sms"),
        (58, 15, "Esperanza", "missing", 1, "child", "", ["disaster", "crime"], "acknowledged", 1,
         "My 9-year-old son has not come home since the flood started.", "internet"),
        (75, 18, "Halian", "trapped", 5, "adult", "fire", ["fire"], "en_route", 5,
         "Sunog sa kusina, hindi makalabas sa likod.", "internet"),
        (95, None, "Sayak", "unknown", 2, "adult", "", ["maritime"], "pending", None,
         "Fishing boat overdue since morning, 2 aboard.", "internet"),
        (120, 21, "Mabuhay", "injured", 2, "adult", "", ["medical"], "rescued", 2,
         "Minor cuts from broken glass.", "internet"),
        (150, 24, "Quezon", "trapped", 3, "senior", "flooding", ["disaster"], "rescued", 1,
         "Water rising fast near the river bank.", "internet"),
        (190, 27, "Katipunan", "stranded", 8, "child", "flooding,needs_evacuation", ["disaster"], "rescued", 3,
         "Eight of us on the roof, including toddlers.", "internet"),
        (230, None, "Jamoyaon", "safe", 1, "adult", "", ["disaster"], "cannot_reach", 5,
         "Road blocked by landslide.", "internet"),
        (260, 30, "Tuboran", "injured", 1, "adult", "medical_emergency", ["medical"], "rescued", 5,
         "Leg injury, needs transport to RHU.", "internet"),
        (300, 33, "Lobogon", "trapped", 2, "senior", "structural_collapse", ["disaster"], "on_scene", 1,
         "Old house partially collapsed.", "internet"),
        (340, None, "San Fernando", "missing", 1, "adult", "", ["crime", "disaster"], "pending", None,
         "Neighbor missing after evacuating, not at the center.", "internet"),
        (420, 36, "Cancohoy", "injured", 3, "adult", "fire", ["fire", "medical"], "rescued", 4,
         "Burns from kerosene lamp.", "internet"),
        (600, 2, "San Jose (Pob.)", "stranded", 4, "adult", "flooding", ["disaster"], "rescued", 1,
         "Stranded at the plaza.", "internet"),
        (900, 7, "Bagakay", "trapped", 2, "child", "flooding", ["disaster"], "rescued", 3,
         "", "queue_sync"),
        (1500, 0, "Del Carmen (Pob.)", "injured", 2, "senior", "medical_emergency", ["medical", "disaster"],
         "rescued", 1, "Lola slipped while evacuating, possible fracture.", "internet"),
        (2900, 11, "Mahayahay", "trapped", 3, "adult", "flooding", ["disaster"], "rescued", 2, "", "internet"),
        (4300, None, "Antipolo", "unknown", 1, "adult", "", ["crime"], "pending", None,
         "test test", "internet"),
        (5800, 0, "Del Carmen (Pob.)", "stranded", 3, "adult", "flooding", ["disaster"], "rescued", 3,
         "Stranded at home, road flooded.", "internet"),
        (7200, 17, "Esperanza", "stranded", 5, "senior", "flooding", ["disaster"], "rescued", 3, "", "internet"),
        (9000, 20, "Bitoon", "trapped", 2, "adult", "structural_collapse", ["disaster"], "rescued", 1, "",
         "internet"),
    ]
    from_score = __import__("math")
    S["sos_reports"] = []
    ai_class = {"disaster": "flood_water_rescue", "medical": "medical_emergency", "fire": "fire",
                "crime": "missing_person", "maritime": "maritime"}
    for i, (mins, vidx, brgy, st, ppl, age, conds, svc, rescue, rid, notes, ch) in enumerate(sos_spec, start=1):
        v = S["victims"][vidx] if vidx is not None else None
        lat, lng = jitter(*BARANGAYS[brgy])
        score = 50 + {"trapped": 30, "injured": 20, "missing": 15, "stranded": 10}.get(st, 0)
        score += 25 if ppl >= 10 else 15 if ppl >= 5 else 5 if ppl >= 2 else 0
        score += {"senior": 20, "child": 15}.get(age, 0)
        for c, w in (("medical_emergency", 20), ("fire", 15), ("structural_collapse", 10), ("flooding", 10),
                     ("needs_evacuation", 15)):
            if c in conds:
                score += w
        verified = v is not None and v["is_verified"]
        if not verified:
            score -= 10
        score = min(score, 99) - (25 if i in (2, 8, 12) else 0)
        acked = rescue != "pending"
        row = dict(
            id=1000 + i, user_id=v["id"] if v else None, name=v["name"] if v else "Guest User",
            barangay=brgy, municipality=MUNI, province=PROV, lat=lat, lng=lng, status=st, people_count=ppl,
            victim_age_group=age, special_conditions=conds, notes=notes or None, is_verified=verified,
            trust_score="HIGH" if verified else "LOW", ai_priority_score=max(score, 20),
            assigned_responder_id=rid, rescue_status=rescue,
            field_notes="Victims transferred to Del Carmen Central School evacuation center." if rescue == "rescued" else None,
            created_at=ts(minutes_ago=mins), synced_at=ts(minutes_ago=mins - 0.5),
            confirmed_by_name=(("Ana Liza Reyes" if i % 3 else "MDRRMO Del Carmen") if acked else None),
            confirmed_by_role=("admin" if i % 3 else "response_agency") if acked else None,
            confirmed_at=ts(minutes_ago=mins - 3) if acked else None,
            dismissed=(i == 21), flagged=(i == 21), removed_from_view=False, service_type=[SVC[x] for x in svc],
            sos_dedup_id=f"sos-{i:04d}-0000-4000-8000-0000000000{i:02d}",
            victim_device_id=VICTIM_ID if vidx == 0 else None,
            ai_classification=ai_class[svc[0]], ai_confidence=60 + (i * 7) % 35, ai_rules_version="1.0",
            ai_review_status="unreviewed" if i in (1, 3, 5, 6) else ["unreviewed", "confirmed", "corrected"][i % 3],
            ai_review_note=None, ai_reviewed_by=None, ai_reviewed_at=None,
            source_channel=ch, sms_sender_number="09205550147" if ch == "sms" else None,
            contact_number=v["contact_number"] if v else None)
        S["sos_reports"].append(row)

    # ── Status events / assignments ──────────────────────────────────────────
    S["sos_status_events"] = []
    S["sos_response_assignments"] = []
    order = ["pending", "acknowledged", "en_route", "on_scene", "rescued"]
    labels = {"acknowledged": "SOS acknowledged by LGU", "en_route": "Responder en route",
              "on_scene": "Responder arrived on scene", "rescued": "Rescue completed",
              "cannot_reach": "Responder could not reach location"}
    for r in S["sos_reports"]:
        created = datetime.strptime(r["created_at"], "%Y-%m-%dT%H:%M:%S.000Z").replace(tzinfo=timezone.utc)
        steps = order[1: order.index(r["rescue_status"]) + 1] if r["rescue_status"] in order else \
            ["acknowledged", "en_route", "cannot_reach"]
        prev = "pending"
        for k, s in enumerate(steps, start=1):
            t = created + timedelta(minutes=2 + k * 4)
            if t > NOW:
                t = NOW - timedelta(minutes=0.5)
            resp = next((x for x in S["responders"] if x["id"] == r["assigned_responder_id"]), None)
            S["sos_status_events"].append(dict(
                id=f"e{r['id']}-{k}", sos_id=r["id"], assignment_id=None, event_type="status_change",
                old_status=prev, new_status=s, actor_role="admin" if s == "acknowledged" else "responder",
                actor_id=None, actor_name_snapshot=("Ana Liza Reyes" if s == "acknowledged" else
                                                    (resp["name"] if resp else "Responder")),
                message=labels.get(s), notes=None, source="online",
                created_at=t.strftime("%Y-%m-%dT%H:%M:%S.000Z")))
            prev = s
        for atype in (r["service_type"] or []) if r["rescue_status"] != "pending" else []:
            ag = next((a for a in S["response_agencies"] if a["agency_type"] == atype), None)
            st = "pending_acknowledgment" if r["rescue_status"] == "pending" else (
                "completed" if r["rescue_status"] == "rescued" else "acknowledged")
            S["sos_response_assignments"].append(dict(
                id=f"a{r['id']}-{atype}", sos_id=r["id"], agency_id=ag["id"] if ag else None, agency_type=atype,
                status=st, assigned_responder_id=r["assigned_responder_id"],
                acknowledged_by=(ag["name"] if ag and st != "pending_acknowledgment" else None),
                acknowledged_at=r["confirmed_at"], assigned_at=r["confirmed_at"],
                completed_at=r["confirmed_at"] if st == "completed" else None, decline_reason=None,
                created_at=r["created_at"], updated_at=r["created_at"]))

    # ── Feedback ─────────────────────────────────────────────────────────────
    comments = ["Very fast response, salamat po sa rescue team!", "Responder was kind and explained everything.",
                "Arrived after almost an hour but handled it well.", "Excellent, they carried my lola to safety.",
                "Communication could be better, we did not know they were coming.",
                "Maayo kaayo ang serbisyo, daghang salamat.", "Professional and calm under pressure."]
    S["response_feedback"] = []
    rescued = [r for r in S["sos_reports"] if r["rescue_status"] == "rescued"]
    for k, r in enumerate(rescued):
        if r["id"] == 1019:   # Maria's latest rescued report stays "pending review" for the feedback flow
            continue
        rating = [5, 4, 3, 5, 2, 5, 4][k % 7]
        S["response_feedback"].append(dict(
            id=f"f{r['id']}-r", sos_id=r["id"], victim_id=S["profiles"][(r["user_id"] or 1) - 1]["id"],
            target_type="responder", target_id=str(r["assigned_responder_id"]), rating=rating,
            comments=comments[k % len(comments)], display_anonymously=k % 4 == 0,
            moderation_status="flagged" if k == 4 else "visible", moderation_reason=None, moderated_by=None,
            moderated_at=None, created_at=ts(minutes_ago=60 + k * 300)))
        S["response_feedback"].append(dict(
            id=f"f{r['id']}-a", sos_id=r["id"], victim_id=S["profiles"][(r["user_id"] or 1) - 1]["id"],
            target_type="agency", target_id=r["service_type"][0], rating=max(1, rating - (k % 2)),
            comments=["MDRRMO coordinated well.", "Agency updates were clear.", None][k % 3],
            display_anonymously=False, moderation_status="visible", moderation_reason=None, moderated_by=None,
            moderated_at=None, created_at=ts(minutes_ago=62 + k * 300)))

    # ── Evacuation centers ───────────────────────────────────────────────────
    centers = [
        ("Del Carmen Central School", "Del Carmen (Pob.)", 450, 312, "open", "Safe", "Operational", "Accessible"),
        ("Del Carmen Municipal Gymnasium", "San Jose (Pob.)", 600, 588, "open", "Safe", "Operational", "Accessible"),
        ("Antipolo Barangay Hall", "Antipolo", 120, 120, "full", "Safe", "Operational", "Accessible"),
        ("Caub National High School", "Caub", 350, 140, "open", "Safe", "Operational", "Partially Accessible"),
        ("Bitoon Covered Court", "Bitoon", 200, 0, "closed", "Unsafe", "Not Operational", "Inaccessible"),
        ("Cabugao Elementary School", "Cabugao", 250, 96, "open", "Unverified", "Operational", "Unverified"),
        ("Esperanza Multi-Purpose Hall", "Esperanza", 180, 61, "open", "Safe", "Operational", "Accessible"),
    ]
    S["evacuation_centers"] = []
    for i, (name, brgy, cap, occ, st, safety, oper, acc) in enumerate(centers, start=1):
        lat, lng = jitter(*BARANGAYS[brgy], 0.002)
        overall = "Unsafe" if safety == "Unsafe" else ("Verified Safe" if safety == "Safe" else "Unverified")
        S["evacuation_centers"].append(dict(
            id=i, name=name, province=PROV, municipality=MUNI, barangay=brgy,
            address=f"National Road, Brgy. {brgy}, {MUNI}, {PROV}", lat=lat, lng=lng, capacity=cap,
            current_occupancy=occ, contact_number=f"0917888{i:04d}", status=st, safety_status=safety,
            operational_status=oper, accessibility_status=acc, overall_status=overall,
            last_verified_at=ts(minutes_ago=90 + i * 40), last_updated_at=ts(minutes_ago=10 + i * 7),
            capacity_status="Full" if occ >= cap else ("Near Full" if occ >= cap * 0.9 else "Not Full"),
            last_occupancy_update=ts(minutes_ago=10 + i * 7), occupancy_data_source="QR_SCAN",
            occupancy_verification_status="Verified", created_at=ts(days_ago=200 - i)))
    S["evacuation_center_assessments"] = []
    for c in S["evacuation_centers"]:
        for k in range(2):
            S["evacuation_center_assessments"].append(dict(
                id=c["id"] * 10 + k, center_id=c["id"], safety_status=c["safety_status"],
                operational_status=c["operational_status"], accessibility_status=c["accessibility_status"],
                hazard_report=("Roof leak near stage area" if k else None) if c["id"] != 5 else
                "Flooded up to 1 m; access road under water",
                assessment_result=c["overall_status"], assessment_source=["MDRRMO Inspection", "Barangay Report"][k],
                assessed_by=1, verified_by=1 if k == 0 else None, assessed_at=ts(minutes_ago=100 + k * 1440),
                verified_at=ts(minutes_ago=95) if k == 0 else None))
    res_names = [("Drinking Water", "gallons"), ("Rice", "sacks"), ("Canned Goods", "boxes"),
                 ("Sleeping Mats", "pcs"), ("Hygiene Kits", "kits"), ("First Aid Kits", "kits")]
    S["evacuation_center_resources"] = []
    for c in S["evacuation_centers"]:
        for k, (rn, unit) in enumerate(res_names):
            q = (c["capacity"] // (k + 2)) if c["id"] != 5 else 0
            S["evacuation_center_resources"].append(dict(
                id=c["id"] * 100 + k, center_id=c["id"], resource_name=rn, quantity_available=q, unit=unit,
                availability_status="Available" if q > 40 else ("Low" if q > 0 else "Out of Stock"),
                last_updated_at=ts(minutes_ago=30 + k * 11)))
    S["evacuation_occupancy_logs"] = []
    S["evacuation_center_occupancy_events"] = []
    S["evacuation_center_checkins"] = []
    S["evacuation_center_checkouts"] = []
    ev_id = 1
    for c in S["evacuation_centers"][:4]:
        occ = 0
        for k in range(6):
            q = [24, 18, 9, 31, 4, 12][k]
            et = "DEPARTURE" if k == 4 else "ARRIVAL"
            prev = occ
            occ = occ - q if et == "DEPARTURE" else occ + q
            S["evacuation_occupancy_logs"].append(dict(
                id=ev_id, center_id=c["id"], previous_occupancy=prev, updated_occupancy=occ,
                maximum_capacity=c["capacity"], available_spaces=c["capacity"] - occ, updated_by_role="admin",
                recorded_at=ts(minutes_ago=400 - k * 60)))
            vic = S["victims"][(ev_id * 3) % 40]
            S["evacuation_center_occupancy_events"].append(dict(
                id=ev_id, center_id=c["id"], event_type=et, quantity=q,
                source="QR_SCAN" if k % 2 == 0 else "ADMIN", idempotency_key=f"evt-{ev_id}",
                verification_status="CONFIRMED", evacuee_ref=vic["victim_id"], recorded_by="Ana Liza Reyes",
                reason=None, occurred_at=ts(minutes_ago=400 - k * 60), recorded_at=ts(minutes_ago=400 - k * 60)))
            if et == "ARRIVAL":
                S["evacuation_center_checkins"].append(dict(
                    id=ev_id, center_id=c["id"], evacuee_id=vic["victim_id"], evacuee_name=vic["name"],
                    group_size=min(q, 6), occupancy_event_id=ev_id, checked_in_by="Ana Liza Reyes",
                    checked_in_at=ts(minutes_ago=400 - k * 60), status="Active"))
            else:
                S["evacuation_center_checkouts"].append(dict(
                    id=ev_id, center_id=c["id"], checkin_id=ev_id - 1, evacuee_id=vic["victim_id"],
                    evacuee_name=vic["name"], group_size=4, occupancy_event_id=ev_id,
                    checked_out_by="Juan dela Cruz", checked_out_at=ts(minutes_ago=400 - k * 60),
                    status="Confirmed"))
            ev_id += 1
    S["evacuation_capacity_forecasts"] = [
        dict(id=1, center_id=1, current_occupancy=312, projected_incoming=80, projected_occupancy=392,
             maximum_capacity=450, projected_remaining=58, forecast_status="Can Accommodate",
             forecast_method="deterministic", generated_at=ts(minutes_ago=50)),
        dict(id=2, center_id=2, current_occupancy=588, projected_incoming=40, projected_occupancy=628,
             maximum_capacity=600, projected_remaining=-28, forecast_status="Will Exceed Capacity",
             forecast_method="deterministic", generated_at=ts(minutes_ago=48)),
    ]
    S["evacuation_history"] = [
        dict(id=1, center_id=1, event_name="Typhoon Odette (Rai) Pre-emptive Evacuation", event_date="2021-12-15",
             previous_occupancy=0, maximum_occupancy=438, total_evacuees=512,
             resource_summary={"water": 300, "rice": 40}, utilization_percentage=97.3, recorded_at=ts(days_ago=1800)),
        dict(id=2, center_id=2, event_name="Shear Line Flooding", event_date="2024-01-12", previous_occupancy=0,
             maximum_occupancy=402, total_evacuees=455, resource_summary=None, utilization_percentage=67.0,
             recorded_at=ts(days_ago=1060)),
        dict(id=3, center_id=4, event_name="Tropical Depression Evacuation Drill", event_date="2025-07-03",
             previous_occupancy=0, maximum_occupancy=180, total_evacuees=180, resource_summary=None,
             utilization_percentage=51.4, recorded_at=ts(days_ago=520)),
    ]

    # ── Audit logs ───────────────────────────────────────────────────────────
    acts = [
        ("LOGIN", "auth", "profiles", ADMIN_UID, "admin"),
        ("UPDATE_SOS_STATUS", "sos", "sos_reports", "1003", "responder"),
        ("ACKNOWLEDGE_SOS", "sos", "sos_reports", "1002", "admin"),
        ("CREATE_RESPONDER", "staff", "responders", "6", "admin"),
        ("UPDATE_EVACUATION_CENTER", "evacuation", "evacuation_centers", "2", "admin"),
        ("RECORD_ARRIVAL", "evacuation", "evacuation_center_checkins", "4", "responder"),
        ("ACKNOWLEDGE_SOS", "sos", "sos_reports", "1006", "response_agency"),
        ("FLAG_SOS", "sos", "sos_reports", "1021", "admin"),
        ("UPDATE_CONSTITUENT", "constituents", "victims", "12", "admin"),
        ("LOGOUT", "auth", "profiles", RESP_UID, "responder"),
        ("MODERATE_FEEDBACK", "feedback", "response_feedback", "f1009-r", "admin"),
        ("LOGIN", "auth", "profiles", AGENCY_UID, "response_agency"),
    ]
    actors = {"admin": (ADMIN_UID, "Ana Liza Reyes"), "responder": (RESP_UID, "Juan dela Cruz"),
              "response_agency": (AGENCY_UID, "MDRRMO Del Carmen")}
    S["activity_logs"] = []
    for k in range(36):
        a, mod, table, tid, role = acts[k % len(acts)]
        uid, nm = actors[role]
        S["activity_logs"].append(dict(
            id=500 - k, actor_id=uid, actor_role=role, action=a, target_table=table, target_id=tid,
            details={"module": mod, "actor_name": nm, "name": nm, "municipality": MUNI},
            created_at=ts(minutes_ago=5 + k * 47)))

    S["province_reports"] = [
        dict(id=k + 1, province=PROV, date=day(k), label=f"Daily Report — {day(k)}", total=12 - (k % 5),
             critical=3 - (k % 3), rescued=9 - (k % 4), reporting=1, saved_at=ts(days_ago=k))
        for k in range(1, 8)
    ]
    S["welfare_checks"] = []
    S["escalations"] = []
    S["notifications"] = []
    S["superadmins"] = []
    S["sms_communication_log"] = []
    S["evacuation_center_headcounts"] = []
    return S


USERS = {
    "admin": dict(id=ADMIN_UID, role="admin", user_metadata=dict(
        role="admin", name="Ana Liza Reyes", contact_number="09171230001", province=PROV, municipality=MUNI)),
    "response_agency": dict(id=AGENCY_UID, role="response_agency", user_metadata=dict(
        role="response_agency", name="MDRRMO Del Carmen", contact_number="09181110001", province=PROV,
        municipality=MUNI, agency_type="mdrrmo")),
    "responder": dict(id=RESP_UID, role="responder", user_metadata=dict(
        role="responder", name="Juan dela Cruz", contact_number="09192220001", province=PROV, municipality=MUNI,
        barangay="Del Carmen (Pob.)")),
    "victim": dict(id=VICTIM_UID, role="victim", user_metadata=dict(
        role="victim", name="Maria Santos", contact_number="09203330000", province=PROV, municipality=MUNI,
        barangay="Del Carmen (Pob.)", email="09203330000@internal.survaive.ph")),
    "camp_manager": dict(id=CAMP_UID, role="camp_manager", user_metadata=dict(
        role="camp_manager", name="Lourdes Dela Torre", contact_number="09196660001",
        province=PROV, municipality=MUNI)),
}


def app_user(role: str) -> dict:
    """The user object the app keeps in the 'survAIve-auth' Zustand store."""
    if role == "admin":
        return dict(id=ADMIN_UID, role="admin", name="Ana Liza Reyes", contact_number="09171230001",
                    province=PROV, municipality=MUNI, barangay=None, agency_type=None, status="active")
    if role == "response_agency":
        return dict(id=AGENCY_UID, role="response_agency", name="MDRRMO Del Carmen", contact_number="09181110001",
                    province=PROV, municipality=MUNI, agency_type="mdrrmo", status="active")
    if role == "responder":
        return dict(id=RESP_UID, role="responder", name="Juan dela Cruz", contact_number="09192220001",
                    province=PROV, municipality=MUNI, barangay="Del Carmen (Pob.)", status="active",
                    team_id="TEAM-01", unit_name="Rescue Alpha", assigned_zone="Zone A")
    if role == "victim":
        return dict(id=1, role="victim", name="Maria Santos", contact_number="09203330000", victim_id=VICTIM_ID,
                    province=PROV, municipality=MUNI, barangay="Del Carmen (Pob.)", sitio="Purok 1",
                    household_count=4, vulnerabilities=["elderly"], is_verified=True, trust_score="HIGH",
                    emergency_contact_name="Pedro Santos", emergency_contact_number="09214440000",
                    emergency_contact_relationship="Spouse", medical_conditions="Hypertension",
                    lat=9.8695, lng=125.9748)
    if role == "camp_manager":
        return dict(id=CAMP_UID, role="camp_manager", name="Lourdes Dela Torre",
                    contact_number="09196660001", province=PROV, municipality=MUNI,
                    barangay="Del Carmen (Pob.)", status="active")
    raise KeyError(role)


GUEST_USER = dict(role="victim", name="Guest User", mode="guest", barangay="Del Carmen (Pob.)",
                  municipality=MUNI, province=PROV, lat=9.8695, lng=125.9748)
