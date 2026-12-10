"""Checks for the finished manual and screenshot folders.

    python scripts/manual/lint_manual.py [manual.pdf]

- page size A4 in every section; every style/run/font declaration is Arial, 11 pt
- no wording about removed features (mesh, BLE, relay)
- every figure exists in all three screenshot folders; same file set in each
- every route in router.jsx is covered by a shot or listed as not covered
- optional: every text span in the exported PDF is Arial 11 pt
"""
import re
import sys
import zipfile
from pathlib import Path

from docx import Document

sys.path.insert(0, str(Path(__file__).parent))
from common import DIR_ANNOTATED, DIR_RAW, DIR_WIREFRAME, META_DIR, ROOT  # noqa: E402

DOCX = ROOT / "SurvAIve_PH_User_Manual.docx"
problems = []

doc = Document(DOCX)
for i, s in enumerate(doc.sections):
    if abs(s.page_width.cm - 21.0) > 0.05 or abs(s.page_height.cm - 29.7) > 0.05:
        problems.append(f"section {i} is not A4")

with zipfile.ZipFile(DOCX) as z:
    xml = {n: z.read(n).decode("utf-8") for n in z.namelist()
           if re.match(r"word/(document|styles|numbering|header\d*|footer\d*)\.xml", n)}
for name, x in xml.items():
    fonts = re.findall(r'<w:rFonts\b([^>]*)/>', x)
    for f in {v for attrs in fonts for v in re.findall(r'w:(?:ascii|hAnsi|cs|eastAsia)="([^"]+)"', attrs)}:
        if f != "Arial":
            problems.append(f"{name}: font {f}")
    if re.search(r"w:(?:ascii|hAnsi)Theme=", x):
        problems.append(f"{name}: theme font reference")
    for sz in set(re.findall(r'<w:(?:sz|szCs) w:val="(\d+)"', x)):
        if sz != "22":
            problems.append(f"{name}: size {int(sz) / 2} pt")

text = "\n".join(p.text for p in doc.paragraphs)
for t in doc.tables:
    for row in t.rows:
        for c in row.cells:
            text += "\n" + c.text
for word in ("mesh", "BLE", "relay", "Bluetooth"):
    if re.search(rf"\b{word}\b", text, re.I if word != "BLE" else 0):
        problems.append(f"removed-feature word in text: {word}")

ids = {p.stem for p in META_DIR.glob("*.json")}
for d in (DIR_RAW, DIR_ANNOTATED, DIR_WIREFRAME):
    have = {p.stem for p in d.glob("*.png")}
    if have != ids:
        problems.append(f"{d.name}: missing {sorted(ids - have)} extra {sorted(have - ids)}")

import content  # noqa: E402
used = [b[1] for b in content.CHAPTERS + content.APPENDICES if b[0] == "fig"]
if sorted(used) != sorted(ids):
    problems.append(f"figures not used: {sorted(ids - set(used))}; unknown: {sorted(set(used) - ids)}")
if len(used) != len(set(used)):
    problems.append("a figure is used twice")

import shots  # noqa: E402
routes = re.findall(r"path:\s*'([^']+)'", (ROOT / "frontend/src/router.jsx").read_text(encoding="utf-8"))
shot_routes = {s.get("route") for s in shots.SHOTS}
not_covered = {"/dev", "/admin/credentials", "/admin/analytics", "/superadmin", "*"}
for r in routes:
    pat = "^" + re.sub(r":\w+", r"[^/]+", r) + "$"
    if r not in not_covered and not any(sr and re.match(pat, sr) for sr in shot_routes):
        problems.append(f"route without screenshot: {r}")

if len(sys.argv) > 1:
    import pymupdf
    pdf = pymupdf.open(sys.argv[1])
    for i, page in enumerate(pdf):
        for b in page.get_text("dict")["blocks"]:
            for line in b.get("lines", []):
                for sp in line["spans"]:
                    if sp["text"].strip() and ("Arial" not in sp["font"] or abs(sp["size"] - 11) > 0.1):
                        problems.append(f"pdf page {i + 1}: {sp['font']} {sp['size']} {sp['text'][:30]!r}")
    print(f"pdf pages: {pdf.page_count}")

print("\n".join(problems) if problems else "lint: all checks passed")
print(f"figures: {len(used)}, sections: {len(doc.sections)}")
sys.exit(1 if problems else 0)
