"""
SurvAIve PH - Manual Text Accuracy Fixes
Applies all corrections identified in the accuracy audit:

1. Table 0 Row 2  — remove remaining "Offline Mesh Communication and" text
2. Table 44        — fix Figure 26 sub-captions ("mesh node" removal + accurate labels)
3. Figure Index    — delete table rows for deleted Figures 19 and 33
4. Section 9.1     — fix wrong marker/panel references in procedure paragraphs
5. Section 9.8     — fix duplicate marker 3 (Support & Information should be marker 4)
6. Figure numbers  — renumber all "Figure N" refs: N 20-32 -> N-1, N>=34 -> N-2
                     (applies to paragraphs AND all table cells)

Run order matters: steps 1-5 (text fixes) must happen BEFORE step 6 (renumbering),
so that newly inserted "Figure 26" references in steps 4 also get renumbered.

Usage:
    python scripts/fix_manual_text.py
"""
import re
import shutil
from pathlib import Path
from docx import Document

PROJECT_ROOT = Path(__file__).parent.parent
MANUAL_PATH  = PROJECT_ROOT / "SurvAIve_PH_Complete_User_Manual.docx"
BACKUP_PATH  = PROJECT_ROOT / "SurvAIve_PH_Complete_User_Manual_PRE_TEXT_FIX.docx"

# ── Helpers ────────────────────────────────────────────────────────────────────

def get_cell_text(cell) -> str:
    return "".join(p.text for p in cell.paragraphs)

def set_cell_text(cell, new_text: str):
    """Replace all text in a table cell, keeping first run's format."""
    for para in cell.paragraphs:
        if para.runs:
            # Keep format of first run
            r0 = para.runs[0]
            bold, italic = r0.bold, r0.italic
            fsize, fname = r0.font.size, r0.font.name
            for r in para.runs:
                r.text = ""
            r0.text = new_text
            r0.bold = bold; r0.italic = italic
            r0.font.size = fsize; r0.font.name = fname
            new_text = ""  # only write to first paragraph of cell
        else:
            para.add_run(new_text if new_text else "")
            new_text = ""

def set_para_text(para, new_text: str):
    """Replace all text in a paragraph, preserving first run's format."""
    if not para.runs:
        para.add_run(new_text)
        return
    r0 = para.runs[0]
    bold, italic = r0.bold, r0.italic
    fsize, fname = r0.font.size, r0.font.name
    for r in para.runs:
        r.text = ""
    r0.text = new_text
    r0.bold = bold; r0.italic = italic
    r0.font.size = fsize; r0.font.name = fname

def replace_in_para(para, old: str, new: str) -> bool:
    full = para.text
    if old not in full:
        return False
    set_para_text(para, full.replace(old, new))
    return True

def replace_in_cell(cell, old: str, new: str) -> bool:
    full = get_cell_text(cell)
    if old not in full:
        return False
    set_cell_text(cell, full.replace(old, new))
    return True

def delete_table_row(row):
    """Remove a row element from its parent table."""
    tr = row._tr
    tbl = tr.getparent()
    if tbl is not None:
        tbl.remove(tr)

def renumber_figure_text(text: str) -> str:
    """Renumber Figure N references: 20-32 -> N-1, >=34 -> N-2."""
    def replace(m):
        n = int(m.group(1))
        if n <= 18:
            return m.group(0)   # unchanged
        elif 20 <= n <= 32:
            return f"Figure {n - 1}"
        elif n >= 34:
            return f"Figure {n - 2}"
        else:
            return m.group(0)   # 19 or 33 — no longer in doc; skip
    return re.sub(r"Figure (\d+)", replace, text)

# ── Main ───────────────────────────────────────────────────────────────────────

def main():
    shutil.copy2(MANUAL_PATH, BACKUP_PATH)
    print(f"Backup: {BACKUP_PATH.name}")

    doc = Document(str(MANUAL_PATH))
    paras = doc.paragraphs
    print(f"Paragraphs: {len(paras)}\n")

    # ── STEP 1: Table 0 Row 2 — remove mesh text ───────────────────────────────
    print("--- Step 1: Table 0 Row 2 mesh text ---")
    OLD_SYS = "An AI-Powered Offline Mesh Communication and Victim Rescue Coordination System"
    NEW_SYS = "An AI-Powered Emergency Response and Victim Rescue Coordination System"
    found = False
    for row in doc.tables[0].rows:
        for cell in row.cells:
            if OLD_SYS in get_cell_text(cell):
                replace_in_cell(cell, OLD_SYS, NEW_SYS)
                print(f"  Fixed Table 0: {OLD_SYS[:50]}...")
                found = True
    if not found:
        # Try partial match
        for row in doc.tables[0].rows:
            for cell in row.cells:
                ct = get_cell_text(cell)
                if "Offline Mesh Communication" in ct:
                    new_ct = ct.replace("Offline Mesh Communication and ", "Emergency Response and ")
                    set_cell_text(cell, new_ct)
                    print(f"  Fixed Table 0 (partial): {ct[:60]}...")
                    found = True
    if not found:
        print("  SKIP — 'Offline Mesh Communication' not found in Table 0")

    # ── STEP 2: Table 44 — fix Figure 26 sub-captions ─────────────────────────
    print("\n--- Step 2: Figure 26 sub-captions ---")
    MESH_SUB = "Quick actions, mesh node and QR card"
    LEFT_SUB_OLD = "Duty status, critical alerts and counters"
    LEFT_SUB_NEW = "Duty status, critical alerts and quick actions"
    RIGHT_SUB_NEW = "AI assistant and Scan Evacuee QR"
    sub_fixed = False
    for t_idx, table in enumerate(doc.tables):
        for row in table.rows:
            for cell in row.cells:
                ct = get_cell_text(cell)
                if MESH_SUB in ct:
                    replace_in_cell(cell, MESH_SUB, RIGHT_SUB_NEW)
                    print(f"  Fixed Table {t_idx} right sub-caption: '{MESH_SUB}' -> '{RIGHT_SUB_NEW}'")
                    sub_fixed = True
                elif LEFT_SUB_OLD in ct:
                    replace_in_cell(cell, LEFT_SUB_OLD, LEFT_SUB_NEW)
                    print(f"  Fixed Table {t_idx} left sub-caption: '{LEFT_SUB_OLD}' -> '{LEFT_SUB_NEW}'")
    if not sub_fixed:
        print("  SKIP — 'mesh node and QR card' not found in any table cell")

    # ── STEP 3: Figure Index table — delete rows for Figures 19 and 33 ─────────
    print("\n--- Step 3: Deleting Figure Index rows for Figures 19 and 33 ---")
    MESH_FIG_MARKERS = ["v_mesh_status", "r_relay.png", "Offline Mesh page", "Mesh Center"]
    rows_to_delete = []
    for t_idx, table in enumerate(doc.tables):
        for row in table.rows:
            full_row_text = " ".join(get_cell_text(c) for c in row.cells)
            if any(marker in full_row_text for marker in MESH_FIG_MARKERS):
                rows_to_delete.append((t_idx, row, full_row_text[:80]))
    for t_idx, row, preview in rows_to_delete:
        delete_table_row(row)
        print(f"  Deleted row in Table {t_idx}: {preview}")
    if not rows_to_delete:
        print("  SKIP — no mesh figure rows found in any table")

    # ── STEP 4: Section 9.1 procedure text corrections ──────────────────────────
    print("\n--- Step 4: Section 9.1 procedure text ---")

    # Para [453]: check if badge already has marker ref; add if missing
    p453 = paras[453]
    t453 = p453.text
    if "(Figure 26, marker 1)" in t453:
        print(f"  [453] OK — already has (Figure 26, marker 1)")
    elif "(Figure 26)" in t453:
        replace_in_para(p453, "(Figure 26)", "(Figure 26, marker 1)")
        print(f"  [453] Added marker 1 to Figure 26 reference")
    else:
        # Check if Figure 26 appears at all (might be truncated different)
        if "Figure 26" in t453:
            print(f"  [453] Figure 26 found but couldn't auto-fix: {t453[:100]}")
        else:
            print(f"  [453] SKIP — 'Figure 26' not found in para [453]: {t453[:100]}")

    # Para [457]: "Figure 26, right, marker 1" for View Queue -> "Figure 26, marker 5"
    p457 = paras[457]
    if replace_in_para(p457, "Figure 26, right, marker 1", "Figure 26, marker 5"):
        print(f"  [457] Fixed panel reference: 'right, marker 1' -> 'marker 5'")
    elif "Figure 26, right" in p457.text:
        # Fallback: replace just "right" in the Figure 26 context
        replace_in_para(p457, "Figure 26, right,", "Figure 26,")
        print(f"  [457] Removed 'right' from Figure 26, marker reference")
    else:
        print(f"  [457] SKIP — expected pattern not found: {p457.text[:100]}")

    # Para [459]: "(marker 4)" for Scan Evacuee QR -> "(Figure 26, right)"
    p459 = paras[459]
    if replace_in_para(p459, "(marker 4)", "(Figure 26, right)"):
        print(f"  [459] Fixed QR card ref: '(marker 4)' -> '(Figure 26, right)'")
    else:
        print(f"  [459] SKIP — '(marker 4)' not found in para [459]: {p459.text[:100]}")

    # ── STEP 5: Section 9.8 procedure text — marker 3 duplication ───────────────
    print("\n--- Step 5: Section 9.8 marker duplication ---")
    p572 = paras[572]
    # Support & Information should be marker 4, not marker 3
    if replace_in_para(p572, "Support & Information (left, marker 3)", "Support & Information (left, marker 4)"):
        print(f"  [572] Fixed: Support & Information marker 3 -> marker 4")
    elif "Support" in p572.text and "marker 3" in p572.text:
        replace_in_para(p572, "marker 3", "marker 4")
        print(f"  [572] Fixed marker 3 -> marker 4 (Support section)")
    else:
        print(f"  [572] SKIP — expected pattern not found: {p572.text[:100]}")

    # ── STEP 6: Figure renumbering in all paragraphs ────────────────────────────
    print("\n--- Step 6: Figure renumbering in paragraphs ---")
    renamed_paras = 0
    for i, para in enumerate(paras):
        old_text = para.text
        if "Figure " not in old_text:
            continue
        new_text = renumber_figure_text(old_text)
        if new_text != old_text:
            set_para_text(para, new_text)
            renamed_paras += 1
            # Print only first few to avoid flooding output
            if renamed_paras <= 10 or renamed_paras % 10 == 0:
                print(f"  [{i}] {old_text[:60]!r} -> {new_text[:60]!r}")
    print(f"  Total paragraphs renumbered: {renamed_paras}")

    # ── STEP 7: Figure renumbering in all table cells ───────────────────────────
    print("\n--- Step 7: Figure renumbering in table cells ---")
    renamed_cells = 0
    for t_idx, table in enumerate(doc.tables):
        for row in table.rows:
            for cell in row.cells:
                old_ct = get_cell_text(cell)
                if "Figure " not in old_ct:
                    continue
                new_ct = renumber_figure_text(old_ct)
                if new_ct != old_ct:
                    set_cell_text(cell, new_ct)
                    renamed_cells += 1
                    if renamed_cells <= 10:
                        print(f"  Table {t_idx}: {old_ct[:60]!r} -> {new_ct[:60]!r}")
    print(f"  Total cells renumbered: {renamed_cells}")

    # ── SAVE ────────────────────────────────────────────────────────────────────
    doc.save(str(MANUAL_PATH))
    print(f"\nSaved: {MANUAL_PATH.name}")
    print("\nVerification tips:")
    print("  python -c \"from docx import Document; d=Document(r'SurvAIve_PH_Complete_User_Manual.docx'); "
          "hits=[p.text for p in d.paragraphs if 'mesh' in p.text.lower() or 'Figure 19' in p.text "
          "or 'Figure 33' in p.text]; print(hits)\"")

if __name__ == "__main__":
    main()
