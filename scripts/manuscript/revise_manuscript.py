# -*- coding: utf-8 -*-
"""Revise SurvAIve PH Capstone Manuscript.

Applies two mandatory changes:
1. Remove all references to BLE, Bluetooth, Wi-Fi Direct, P2P, and Mesh.
2. Add Camp Manager role and update screenshots to MEEI standard.
"""

import os, io, sys, traceback
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from copy import deepcopy
from lxml import etree
from docx import Document
from docx.text.paragraph import Paragraph
from docx.table import Table as DocxTable
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from PIL import Image as PILImage

import compose_figures

_HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(_HERE))
DOCX_PATH = os.path.join(ROOT, "SurvAIve PH Capstone Manuscript.docx")

# -- low-level helpers --------------------------------------------------------─

def _tag(elem):
    return elem.tag.split("}")[1] if "}" in elem.tag else elem.tag


def _body_elements(doc):
    """List of (elem, 'p'|'tbl'|other) for all direct body children."""
    return [
        (child, _tag(child))
        for child in doc.element.body
    ]


def _para_text(elem):
    return "".join(
        t.text or ""
        for t in elem.iter(qn("w:t"))
    )


def _heading_level(elem):
    """Return int heading level (1-9) or None if not a heading."""
    pStyle = elem.find(".//" + qn("w:pStyle"))
    if pStyle is None:
        return None
    val = pStyle.get(qn("w:val"), "")
    if val.lower().startswith("heading") and val[-1].isdigit():
        return int(val[-1])
    return None


def _has_drawing(elem):
    return elem.find(".//" + qn("w:drawing")) is not None


def _remove(elem):
    p = elem.getparent()
    if p is not None:
        p.remove(elem)


def _para_style_name(elem, doc):
    """Return style name string for a paragraph element."""
    try:
        return Paragraph(elem, doc).style.name
    except Exception:
        return ""


# -- deletion helpers ----------------------------------------------------------

def delete_section(doc, heading_contains, preserve_figure_nums=None, case=False):
    """Delete a heading and all following content up to the next heading
    of the same or higher level.  If preserve_figure_nums is set, any image
    paragraph immediately preceding the matching caption is kept, together
    with the caption paragraph itself.
    """
    preserve_figure_nums = preserve_figure_nums or []
    elems = _body_elements(doc)
    body = doc.element.body

    # find heading
    start = None
    level = None
    for i, (el, tag) in enumerate(elems):
        if tag != "p":
            continue
        txt = _para_text(el)
        needle = heading_contains if case else heading_contains.lower()
        hay = txt if case else txt.lower()
        if needle in hay and _heading_level(el) is not None:
            start = i
            level = _heading_level(el)
            break

    if start is None:
        print(f"  WARN delete_section: '{heading_contains}' not found")
        return

    # find section end
    end = len(elems)
    for i in range(start + 1, len(elems)):
        el, tag = elems[i]
        if tag == "p" and _heading_level(el) is not None:
            if _heading_level(el) <= level:
                end = i
                break

    # collect preserved captions and their image paras
    preserved = set()
    for i in range(start, end):
        el, tag = elems[i]
        if tag != "p":
            continue
        style_name = _para_style_name(el, doc).lower()
        if "caption" in style_name:
            txt = _para_text(el)
            for n in preserve_figure_nums:
                if f"Figure {n}." in txt or f"Figure {n} " in txt:
                    preserved.add(id(el))
                    # also preserve the image para before this caption
                    for j in range(i - 1, max(i - 10, start - 1), -1):
                        prev_el, prev_tag = elems[j]
                        if prev_tag == "p" and _has_drawing(prev_el):
                            preserved.add(id(prev_el))
                            break

    deleted = 0
    for i in range(start, end):
        el, tag = elems[i]
        if id(el) not in preserved:
            _remove(el)
            deleted += 1

    print(f"  Deleted section '{heading_contains[:50]}' "
          f"({deleted}/{end - start} elements, {end - start - deleted} preserved)")


def delete_paras_containing(doc, patterns, style_filter=None, case=False):
    """Delete paragraphs whose text contains any of the given patterns."""
    body = doc.element.body
    to_del = []
    for child in list(body):
        if _tag(child) != "p":
            continue
        txt = _para_text(child)
        if style_filter:
            sn = _para_style_name(child, doc).lower()
            if style_filter.lower() not in sn:
                continue
        for pat in patterns:
            needle = pat if case else pat.lower()
            hay = txt if case else txt.lower()
            if needle in hay:
                to_del.append(child)
                break
    for el in to_del:
        _remove(el)
    print(f"  Deleted {len(to_del)} paragraphs matching {patterns[:2]}...")
    return len(to_del)


def delete_table_rows(doc, table_caption_contains, row_patterns, case=False):
    """Delete rows in a table (identified by its preceding caption)
    whose first-cell text matches any of row_patterns."""
    body = doc.element.body
    children = list(body)

    # find the table following the matching caption
    target_tbl = None
    for i, el in enumerate(children):
        if _tag(el) != "p":
            continue
        sn = _para_style_name(el, doc).lower()
        if "caption" not in sn:
            continue
        txt = _para_text(el)
        needle = table_caption_contains if case else table_caption_contains.lower()
        hay = txt if case else txt.lower()
        if needle in hay:
            # find next table element
            for j in range(i + 1, min(i + 5, len(children))):
                if _tag(children[j]) == "tbl":
                    target_tbl = children[j]
                    break
            break

    if target_tbl is None:
        # fallback: search all tables by their content
        for el in children:
            if _tag(el) != "tbl":
                continue
            tbl = DocxTable(el, doc)
            for row in tbl.rows:
                cell_txt = row.cells[0].text
                needle = table_caption_contains if case else table_caption_contains.lower()
                hay = cell_txt if case else cell_txt.lower()
                if needle in hay:
                    target_tbl = el
                    break
            if target_tbl is not None:
                break

    if target_tbl is None:
        print(f"  WARN delete_table_rows: table '{table_caption_contains[:40]}' not found")
        return 0

    tbl_obj = DocxTable(target_tbl, doc)
    to_del = []
    for row in tbl_obj.rows:
        all_text = " ".join(c.text for c in row.cells)
        for pat in row_patterns:
            needle = pat if case else pat.lower()
            hay = all_text if case else all_text.lower()
            if needle in hay:
                to_del.append(row._tr)
                break

    for tr in to_del:
        tr.getparent().remove(tr)
    print(f"  Deleted {len(to_del)} rows from table '{table_caption_contains[:40]}'")
    return len(to_del)


def delete_entire_table(doc, caption_contains, case=False):
    """Delete a table and its caption paragraph."""
    body = doc.element.body
    children = list(body)
    cap_el = None
    tbl_el = None

    for i, el in enumerate(children):
        if _tag(el) != "p":
            continue
        sn = _para_style_name(el, doc).lower()
        if "caption" not in sn:
            continue
        txt = _para_text(el)
        needle = caption_contains if case else caption_contains.lower()
        hay = txt if case else txt.lower()
        if needle in hay:
            cap_el = el
            for j in range(i + 1, min(i + 5, len(children))):
                if _tag(children[j]) == "tbl":
                    tbl_el = children[j]
                    break
            break

    if cap_el is not None:
        _remove(cap_el)
        print(f"  Deleted caption '{caption_contains}'")
    if tbl_el is not None:
        _remove(tbl_el)
        print(f"  Deleted table '{caption_contains}'")
    if cap_el is None and tbl_el is None:
        print(f"  WARN delete_entire_table: '{caption_contains}' not found")


# -- text substitution helpers ------------------------------------------------─

def replace_para_text(doc, para_contains, new_text, case=False):
    """Find the first paragraph containing para_contains and replace its full text."""
    body = doc.element.body
    for el in body:
        if _tag(el) != "p":
            continue
        txt = _para_text(el)
        needle = para_contains if case else para_contains.lower()
        hay = txt if case else txt.lower()
        if needle in hay:
            _set_para_text(Paragraph(el, doc), new_text)
            print(f"  Replaced para containing '{para_contains[:50]}'")
            return True
    print(f"  WARN replace_para_text: '{para_contains[:50]}' not found")
    return False


def _set_para_text(para, new_text):
    """Replace paragraph's run text with new_text, preserving style of first run."""
    p_elem = para._element
    # Collect runs
    runs = p_elem.findall(qn("w:r"))
    # keep first run XML for formatting
    first_run = runs[0] if runs else None
    # remove all runs
    for r in runs:
        p_elem.remove(r)
    # insert new run
    new_r = OxmlElement("w:r")
    # copy rPr from first run if available
    if first_run is not None:
        rPr = first_run.find(qn("w:rPr"))
        if rPr is not None:
            new_r.append(deepcopy(rPr))
    t_elem = OxmlElement("w:t")
    t_elem.text = new_text
    t_elem.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    new_r.append(t_elem)
    p_elem.append(new_r)


def update_caption_text(doc, figure_num, new_caption):
    """Update the caption for a specific figure number."""
    body = doc.element.body
    for el in body:
        if _tag(el) != "p":
            continue
        sn = _para_style_name(el, doc).lower()
        if "caption" not in sn:
            continue
        txt = _para_text(el)
        if f"Figure {figure_num}." in txt:
            new_full = f"Figure {figure_num}. {new_caption}"
            _set_para_text(Paragraph(el, doc), new_full)
            print(f"  Updated Figure {figure_num} caption")
            return True
    print(f"  WARN: Caption for Figure {figure_num} not found")
    return False


def replace_text_in_cell(doc, table_caption_contains, row_contains, col_idx, new_text, case=False):
    """Find a table, find row matching row_contains in first cell, update col_idx cell."""
    body = doc.element.body
    children = list(body)
    target_tbl = None

    for i, el in enumerate(children):
        if _tag(el) != "p":
            continue
        sn = _para_style_name(el, doc).lower()
        if "caption" not in sn:
            continue
        txt = _para_text(el)
        needle = table_caption_contains if case else table_caption_contains.lower()
        if needle in (txt if case else txt.lower()):
            for j in range(i + 1, min(i + 5, len(children))):
                if _tag(children[j]) == "tbl":
                    target_tbl = children[j]
                    break
            break

    if target_tbl is None:
        print(f"  WARN replace_text_in_cell: table '{table_caption_contains[:40]}' not found")
        return False

    tbl_obj = DocxTable(target_tbl, doc)
    for row in tbl_obj.rows:
        cell_txt = row.cells[0].text
        needle = row_contains if case else row_contains.lower()
        hay = cell_txt if case else cell_txt.lower()
        if needle in hay:
            if col_idx < len(row.cells):
                # Update the cell
                cell = row.cells[col_idx]
                for para in cell.paragraphs:
                    _set_para_text(para, new_text if col_idx == 0 or para == cell.paragraphs[0] else "")
                    break
                print(f"  Updated cell in row '{row_contains[:30]}', col {col_idx}")
                return True

    print(f"  WARN replace_text_in_cell: row '{row_contains[:40]}' not found")
    return False


def update_row_first_cell(doc, table_caption_contains, row_contains, new_cell0, case=False):
    """Update first cell of a row identified by content in any cell."""
    return replace_text_in_cell(doc, table_caption_contains, row_contains, 0, new_cell0, case)


# -- figure image replacement --------------------------------------------------

def find_figure_image_para(doc, figure_num):
    """Return (image_elem, caption_elem) for a figure by number."""
    body = doc.element.body
    children = list(body)

    cap_idx = None
    cap_el = None
    for i, el in enumerate(children):
        if _tag(el) != "p":
            continue
        sn = _para_style_name(el, doc).lower()
        if "caption" not in sn:
            continue
        txt = _para_text(el)
        if f"Figure {figure_num}." in txt:
            cap_idx = i
            cap_el = el
            break

    if cap_idx is None:
        print(f"  WARN find_figure_image_para: caption for Figure {figure_num} not found")
        return None, None

    for i in range(cap_idx - 1, max(cap_idx - 15, -1), -1):
        el = children[i]
        if _tag(el) == "p" and _has_drawing(el):
            return el, cap_el

    print(f"  WARN find_figure_image_para: image para for Figure {figure_num} not found")
    return None, cap_el


def replace_figure_image(doc, figure_num, new_image_path):
    """Replace the embedded image for figure_num with new_image_path."""
    img_el, cap_el = find_figure_image_para(doc, figure_num)
    if img_el is None:
        return False

    blip = img_el.find(".//" + qn("a:blip"))
    if blip is None:
        print(f"  WARN replace_figure_image: no blip for Figure {figure_num}")
        return False

    r_embed = blip.get(qn("r:embed"))
    if not r_embed:
        print(f"  WARN replace_figure_image: no r:embed for Figure {figure_num}")
        return False

    # Replace image blob
    try:
        img_part = doc.part.related_parts[r_embed]
    except KeyError:
        print(f"  WARN replace_figure_image: related part {r_embed} not found")
        return False

    with open(new_image_path, "rb") as f:
        new_bytes = f.read()

    img_part._blob = new_bytes
    img_part._content_type = "image/png"

    # Update displayed dimensions to preserve width, adjust height for new aspect
    with PILImage.open(new_image_path) as pil_img:
        new_w, new_h = pil_img.size

    extent = img_el.find(".//" + qn("wp:extent"))
    if extent is not None:
        orig_cx = int(extent.get("cx", "5500000"))
        new_cy = int(orig_cx * new_h / new_w)
        extent.set("cy", str(new_cy))

    print(f"  Replaced image for Figure {figure_num} with {os.path.basename(new_image_path)}")
    return True


# -- add-content helpers ------------------------------------------------------─

def insert_bullet_after(doc, after_contains, new_text, case=False):
    """Insert a List Paragraph bullet after the first paragraph containing after_contains."""
    body = doc.element.body
    after_el = None
    for el in body:
        if _tag(el) != "p":
            continue
        txt = _para_text(el)
        needle = after_contains if case else after_contains.lower()
        hay = txt if case else txt.lower()
        if needle in hay:
            after_el = el
            break

    if after_el is None:
        print(f"  WARN insert_bullet_after: '{after_contains[:50]}' not found")
        return False

    # Build new paragraph element by cloning after_el structure
    new_p = deepcopy(after_el)
    _set_para_text(Paragraph(new_p, doc), new_text)
    after_el.addnext(new_p)
    print(f"  Inserted bullet after '{after_contains[:50]}'")
    return True


def add_table_row_after(doc, table_caption_contains, after_row_contains, new_cells, case=False):
    """Add a row to a table after the row matching after_row_contains."""
    body = doc.element.body
    children = list(body)
    target_tbl_el = None

    for i, el in enumerate(children):
        if _tag(el) != "p":
            continue
        sn = _para_style_name(el, doc).lower()
        if "caption" not in sn:
            continue
        txt = _para_text(el)
        needle = table_caption_contains if case else table_caption_contains.lower()
        if needle in (txt if case else txt.lower()):
            for j in range(i + 1, min(i + 5, len(children))):
                if _tag(children[j]) == "tbl":
                    target_tbl_el = children[j]
                    break
            break

    if target_tbl_el is None:
        print(f"  WARN add_table_row_after: table '{table_caption_contains[:40]}' not found")
        return False

    tbl_obj = DocxTable(target_tbl_el, doc)
    after_tr = None
    for row in tbl_obj.rows:
        all_txt = " ".join(c.text for c in row.cells)
        needle = after_row_contains if case else after_row_contains.lower()
        hay = all_txt if case else all_txt.lower()
        if needle in hay:
            after_tr = row._tr
            break

    if after_tr is None:
        # Append at end
        ref_tr = tbl_obj.rows[-1]._tr
    else:
        ref_tr = after_tr

    new_tr = deepcopy(ref_tr)
    # Update cell texts
    tcs = new_tr.findall(qn("w:tc"))
    for i, tc in enumerate(tcs):
        # Remove all runs from first paragraph
        paras = tc.findall(".//" + qn("w:p"))
        if paras:
            p_el = paras[0]
            for r in p_el.findall(qn("w:r")):
                p_el.remove(r)
            # Add new run
            new_r = OxmlElement("w:r")
            t_el = OxmlElement("w:t")
            t_el.text = new_cells[i] if i < len(new_cells) else ""
            t_el.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
            new_r.append(t_el)
            p_el.append(new_r)

    if after_tr is not None:
        after_tr.addnext(new_tr)
    else:
        target_tbl_el.append(new_tr)

    print(f"  Added row {new_cells[:2]} to table '{table_caption_contains[:40]}'")
    return True


# -- main revision ------------------------------------------------------------─

def revise(docx_path=DOCX_PATH):
    print(f"\n{'='*70}")
    print(f"Revising: {docx_path}")
    print(f"{'='*70}\n")

    doc = Document(docx_path)

    # -- 1. Delete entire Ch3 technical sections on BLE / Wi-Fi Direct --------─
    print("-- Step 1: Delete BLE and Wi-Fi Direct sections --")
    delete_section(doc, "Bluetooth Low Energy and the Generic Attribute Profile")
    delete_section(doc, "Wi-Fi Direct")

    # -- 2. Delete DTN section, preserving Figure 1 ----------------------------
    print("\n-- Step 2: Delete DTN section (preserve Figure 1) --")
    delete_section(doc, "Delay-Tolerant Networking and Store-and-Forward Relaying",
                   preserve_figure_nums=[1])

    # -- 3. Delete the Packet Format sub-section heading + Table 3 ------------─
    print("\n-- Step 3: Delete Packet Format subsection and Table 3 --")
    delete_paras_containing(doc, ["Packet Format"], style_filter="heading")
    delete_paras_containing(doc,
        ["Every unit of mesh traffic is a MeshPacket",
         "Every unit of mesh traffic"])
    delete_entire_table(doc, "Table 3. MeshPacket fields")
    delete_entire_table(doc, "MeshPacket fields")

    # -- 4. Delete Ch2 heading "Convergence of AI and Offline Mesh" ----------
    print("\n-- Step 4: Delete Ch2 mesh convergence section --")
    delete_section(doc, "Convergence of AI and Offline Mesh")

    # -- 5. Delete Mesh Test Procedure section and Table 20 --------------------
    print("\n-- Step 5: Delete Mesh Test Procedure section --")
    delete_section(doc, "Mesh Test Procedure")
    delete_entire_table(doc, "Table 20. Mesh test matrix")
    delete_entire_table(doc, "Mesh test matrix")

    # -- 6. Delete individual list items (features, limitations, assumptions) --
    print("\n-- Step 6: Delete mesh-related bullets --")
    delete_paras_containing(doc, [
        "Automatic relaying of a request from phone to phone over Bluetooth",
    ])
    delete_paras_containing(doc, [
        "Mesh dependence on nearby devices",
        "Android restriction. Relaying requires the native Android application",
        "Wi-Fi Direct. Android displays a system invitation",
        "Security of relayed packets. Mesh packets are not yet encrypted",
    ])
    delete_paras_containing(doc, [
        "Users possess Android 7.0 (API level 24) or later devices with BLE",
        "Bluetooth, Location, Nearby Devices, and Notification permissions are granted",
        "At least one relay path to a responder or connected device exists within five hops",
    ])

    # -- 7. Delete Kotlin / mesh-only body paragraphs ------------------------─
    print("\n-- Step 7: Delete mesh-only body paragraphs --")
    delete_paras_containing(doc, [
        "The Offline Communication Layer is a native Kotlin module",
    ])
    delete_paras_containing(doc, [
        "Mesh relay. A packet is first retained in a pending queue",
    ])

    # -- 8. Delete mesh rows from various tables ------------------------------─
    print("\n-- Step 8: Delete mesh table rows --")

    # Table 1: Scope
    delete_table_rows(doc, "Scope of each major function",
                      ["mesh relay"])

    # Table 4: Architectural decisions
    delete_table_rows(doc, "Architectural decisions",
                      ["native kotlin mesh", "smartphone relay",
                       "ble as primary transport",
                       "application-layer flooding"])

    # Table 5: Project activities
    delete_table_rows(doc, "Project activities",
                      ["system, mesh, and security testing"])

    # Table 6: Gantt chart
    delete_table_rows(doc, "Project schedule",
                      ["native ble mesh and offline layer",
                       "system and mesh testing"])

    # Table 8: Role access matrix
    delete_table_rows(doc, "Role access matrix",
                      ["mesh status", "mesh center"])

    # Table 11: Data dictionary sos_reports
    delete_table_rows(doc, "Data dictionary",
                      ["mesh_packet_id", "relay_source"])

    # Table 14: Issues
    delete_table_rows(doc, "Major issues encountered",
                      ["optimistic ble broadcast",
                       "automatic wi-fi direct pairing"])

    # Table 15: Program specification
    delete_table_rows(doc, "Program specification",
                      ["mesh bridge", "native relay"])

    # Table 17: Software specification
    delete_table_rows(doc, "Software specification",
                      ["kotlin / android sdk"])

    # Table 18: Hardware specification
    delete_table_rows(doc, "Hardware specification",
                      ["test phones of several brands"])

    # Table 19: Software testing plan – update mesh row to Camp Manager
    replace_text_in_cell(doc, "Software testing plan",
                         "mesh performance",
                         0, "Camp Manager module (Objective 4)")
    replace_text_in_cell(doc, "Software testing plan",
                         "camp manager module",
                         1, ("Functional and integration testing of evacuee registration, "
                             "welfare needs tracking, occupancy reporting, and role-based access"))
    replace_text_in_cell(doc, "Software testing plan",
                         "camp manager module",
                         2, ("All features function correctly; role access enforced; "
                             "data persists and is reflected in reports"))

    # LIST OF NOTATIONS – remove mesh-only entries
    delete_table_rows(doc, "LIST OF NOTATIONS",
                      ["acknowledgment packet returned through the mesh",
                       "attribute protocol of bluetooth",
                       "bluetooth low energy",
                       "peer-to-peer"])
    # Fallback: search by list body element (the notation table has no "caption" in the inspection)
    # Try to remove rows from the notations table directly
    for el in doc.element.body:
        if _tag(el) != "tbl":
            continue
        tbl = DocxTable(el, doc)
        # check if first row has "ACK" or "BLE" etc.
        try:
            first_cell = tbl.rows[0].cells[0].text.strip().upper()
        except Exception:
            continue
        if first_cell in ("ABBREVIATION", "ACK", "ATT", "BLE", "P2P", "NOTATION"):
            # This is likely the notations table
            to_del = []
            for row in tbl.rows:
                cell_txt = " ".join(c.text.lower() for c in row.cells)
                if any(k in cell_txt for k in [
                    "acknowledgment packet returned through the mesh",
                    "attribute protocol of bluetooth",
                    "bluetooth low energy",
                    "peer-to-peer",
                ]):
                    to_del.append(row._tr)
            for tr in to_del:
                tr.getparent().remove(tr)
            if to_del:
                print(f"  Deleted {len(to_del)} rows from LIST OF NOTATIONS table")

    # -- 9. Text substitutions ------------------------------------------------─
    print("\n-- Step 9: Text substitutions --")

    # Ch3 intro – remove mesh relay sentence
    replace_para_text(doc,
        "It explains the radio technologies and delay-tolerant principles behind the offline relay",
        ("This chapter discusses the technical concepts underlying SurvAIve PH. "
         "It explains the rule-based decision-support models used for prioritization, analytics, "
         "evacuation, and policy recommendation, the offline-first and web platform technologies "
         "used by the application, and the instrument used for usability evaluation."))

    # Android Platform Constraints – keep foreground service, remove BLE/mesh sentences
    replace_para_text(doc,
        "Long-running relay work on Android must run as a foreground service",
        ("Long-running background work on Android must run as a foreground service, which displays "
         "a persistent notification and declares its type. Camera and GPS require runtime "
         "permissions. Local notifications, used to inform victims of status changes on Android, "
         "are provided through a Capacitor plugin."))

    # System Architecture – User Layer: add Camp Manager
    replace_para_text(doc,
        "The User Layer comprises four roles",
        ("The User Layer comprises five roles. Victims and community users submit SOS reports and "
         "safety status and share their locations. Field responders accept assignments, update "
         "rescue progress, and record evacuee arrivals. Response agencies, namely the MDRRMO, "
         "hospital or ambulance services, BFP, PNP, and PCG, acknowledge and monitor the requests "
         "that need their service. LGU administrators oversee incidents, assign responders, and "
         "manage users, evacuation centers, reports, and policy review. Camp managers monitor an "
         "assigned evacuation centre, tracking evacuee arrivals, welfare needs, and relief "
         "inventory."))

    # Remove mesh mention from Application Layer description
    replace_para_text(doc,
        "Mesh reception and acknowledgment are enabled in the combined application",
        ("The Application Layer provides the role-specific interfaces. A single React code base "
         "produces an Android application through Capacitor and a Web/PWA dashboard through Vite "
         "and Workbox. Build modes generate a combined application as well as separate victim and "
         "responder variants."))

    # Modes of Operation – remove Mesh Mode
    replace_para_text(doc,
        "In Mesh Mode, the Android application stores the report",
        ("The system moves data along two paths. In Online Mode, the application writes directly "
         "to the cloud database, and dashboards, responder phones, and the victim's tracking page "
         "receive updates in near real time. In Local Server Mode, a phone without Internet access "
         "but connected to an LGU hotspot sends supported requests to the XAMPP server, whose "
         "default address is 192.168.43.1. Reports stored offline are queued on the device and "
         "sent automatically when a connection returns."))

    # Beneficiaries – add Camp Manager
    replace_para_text(doc,
        "The direct beneficiaries are victims and community users",
        ("The direct beneficiaries are victims and community users, who gain a means of requesting "
         "help during outages and of seeing what happens to their request; field responders, who "
         "receive organized and ranked assignments; response agencies, which see requests relevant "
         "to their mandate; LGU administrators, who gain a consolidated view for decision-making "
         "and policy; and camp managers, who gain digital tools for tracking evacuee arrivals, "
         "welfare needs, and relief inventory at their assigned centre. Secondary beneficiaries "
         "include provincial and municipal DRRM offices, other LGUs in Siargao that may adopt the "
         "system, and other typhoon-prone island communities that may adapt it."))

    # Contribution to Fund of Knowledge – remove peer-to-peer relay reference
    replace_para_text(doc,
        "cloud, local hotspot server, and peer-to-peer relay",
        ("The project contributes a documented, reusable architecture for hybrid offline-first "
         "emergency systems that operate across two delivery paths: cloud and local hotspot server. "
         "It contributes a transparent rule-based model for prioritization, evacuation centre "
         "recommendation, situational analytics, and policy recommendation that can be audited and "
         "refined by practitioners. It also documents the existing disaster response procedures of "
         "an island municipality and provides a local testbed for future research in disaster "
         "informatics."))

    # Scope paragraph – remove mesh testing sentence
    replace_para_text(doc,
        "Controlled mesh testing will be conducted at the developer",
        ("The general purpose of the project is to maintain the flow of emergency information "
         "during connectivity disruption and to support rescue coordination and disaster governance. "
         "The target users are victims and community users, field responders, response agencies "
         "(MDRRMO, hospital or ambulance services, BFP, PNP, and PCG), LGU administrators, and "
         "camp managers of the pilot municipality. Development began in August 2026 and has "
         "continued through iterative sprints. The investigation, testing, and pilot activities "
         "are scheduled from September to December 2026."))

    # Ch2 Synthesis – update paragraph citing Conecta2 / ResQMesh for mesh layer
    replace_para_text(doc,
        "The works most pertinent to SurvAIve PH are therefore Conecta2",
        ("The works most pertinent to SurvAIve PH are therefore Conecta2 for its evidence on "
         "phone-based ad hoc communication, Salamanca et al. for user-interface comparisons, and "
         "the Philippine platforms HANDA and GeoRiskPH for the national policy context. The "
         "evidence base has clear weaknesses: many network claims rest on simulation, usability "
         "with actual DRRM personnel is seldom measured, and reporting on operational outcomes is "
         "rare."))

    # Ch2 Synthesis – update paragraph mentioning multi-hop relay gap
    replace_para_text(doc,
        "relays it over multiple hops using readily available phones",
        ("The present project is not a duplication of these works. It extends them by addressing "
         "a gap in operational integration. Hazard platforms generally provide disaster "
         "intelligence, communication-oriented systems provide connectivity, and emerging "
         "AI-network systems prioritize messages or network resources. What remains missing is a "
         "unified, mobile, offline-first platform that identifies the appropriate recipient of an "
         "SOS, assesses the urgency of the individual victim, supports the rescue case to "
         "resolution, converts individual reports into municipality- and province-level "
         "population-safety information, and turns the accumulated records into analytics and "
         "policy recommendations for local disaster governance. SurvAIve PH is designed to fill "
         "that gap in the setting of typhoon-prone Philippine communities, and its field "
         "evaluation with actual DRRM personnel and residents responds directly to the weakness "
         "identified in the existing evidence."))

    # Figure 14 description
    replace_para_text(doc,
        "Figure 14 shows the offline mesh status and the responder Mesh Center",
        ("Figure 14 shows the camp manager portal: the dashboard with live evacuee counts "
         "and welfare needs overview, the evacuee list with individual registration records, "
         "the welfare needs tracker displaying needs by category, and the camp settings screen."))

    # Figure 33 description
    replace_para_text(doc,
        "Figure 33 presents the principal classes of the native mesh module",
        "Figure 33 presents the principal domain entities of the application.")

    # Figure 38 description
    replace_para_text(doc,
        "Figure 37 shows the priority scoring logic and Figure 38 shows the processing of an incoming mesh packet",
        ("Figure 37 shows the priority scoring logic and Figure 38 shows the offline queue drain "
         "and synchronization process."))

    # Table 5 Project activities – update sprint row
    replace_text_in_cell(doc, "Project activities",
                         "sprints: mobile, web, offline, mesh",
                         0, "Sprints: mobile, web, offline, analytics (Objective 2)")

    # Table 7 User specification – add Camp Manager row
    add_table_row_after(doc, "User specification",
                        "LGU administrator",
                        ["Camp Manager",
                         "Assigned by an LGU administrator; able to operate a smartphone or tablet",
                         "Basic smartphone use",
                         "Web/PWA and Android app"])

    # Table 15 Program specification – add Camp Manager row
    add_table_row_after(doc, "Program specification",
                        "Command center",
                        ["Camp Manager portal",
                         "Evacuee registration, welfare needs tracker, occupancy reports, settings",
                         "src/pages/camp_manager/"])

    # Table 18 Hardware specification – update Android row
    replace_text_in_cell(doc, "Hardware specification",
                         "Android smartphone",
                         1, "Android 8.0 or later with camera and GPS")
    replace_text_in_cell(doc, "Hardware specification",
                         "Android smartphone",
                         2, "Victim, responder, and camp manager node; QR scanning")

    # Table 2 (Related systems) – update SurvAIve PH row mesh column
    replace_text_in_cell(doc, "Comparison of related systems",
                         "SurvAIve PH",
                         2, "None (offline queue only)")

    # -- 10. Update figure captions ------------------------------------------─
    print("\n-- Step 10: Update figure captions --")
    update_caption_text(doc, 1,
        "Offline queue and synchronization: SOS stored on-device and uploaded on reconnect")
    update_caption_text(doc, 7,
        "Sequence diagram of offline SOS synchronization (device queue to cloud)")
    update_caption_text(doc, 14,
        "Camp manager dashboard, evacuee list, welfare needs, and settings screens")
    update_caption_text(doc, 33,
        "Class diagram of the principal domain entities")
    update_caption_text(doc, 38,
        "Program flowchart of offline queue drain and synchronization")

    # -- 11. Compose and replace UI figure images (Figures 8–32) ------------─
    print("\n-- Step 11: Compose and replace figure images --")
    fig_paths = compose_figures.compose_all()
    replaced = 0
    for num, path in fig_paths.items():
        if replace_figure_image(doc, num, path):
            replaced += 1
    print(f"  Replaced {replaced}/{len(fig_paths)} figure images")

    # -- 12. Table 1 Scope – add Camp Manager row ----------------------------
    print("\n-- Step 12: Add Camp Manager to Table 1 (Scope) --")
    add_table_row_after(doc, "Scope of each major function",
                        "quick safety status",
                        ["Evacuee and welfare management",
                         "Camp Manager role only; evacuee registration, welfare needs "
                         "by category, occupancy tracking, and reporting",
                         "Available online only; data is cloud-synced in real time"])

    # -- 13. Add Camp Manager feature bullet --------------------------------─
    print("\n-- Step 13: Add Camp Manager feature bullet --")
    insert_bullet_after(doc,
        "A Command Center for agencies and the municipality",
        ("An evacuation centre management portal for the camp manager, with evacuee "
         "registrations, welfare needs tracking by category, relief inventory monitoring, "
         "occupancy reports, and census generation."))

    # -- 14. Save ------------------------------------------------------------─
    out_path = docx_path.replace(".docx", "_revised.docx")
    print(f"\n-- Saving to {out_path} --")
    doc.save(out_path)
    # Attempt atomic rename over original
    try:
        os.replace(out_path, docx_path)
        print(f"  Saved as {docx_path}")
    except PermissionError:
        print(f"  NOTE: Original file locked. Saved as:\n  {out_path}")
        print("  Close the file in Word then rename, or re-run to overwrite.")
    print("  Done.\n")


if __name__ == "__main__":
    try:
        revise()
        print("Revision complete.")
    except Exception:
        traceback.print_exc()
        sys.exit(1)
