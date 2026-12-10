"""Build SurvAIve_PH_User_Manual.docx from scripts/manual/content/*.

    python scripts/manual/build_manual.py

Uses the annotated images in User_Manual_Screenshots/ (title strip cropped, resized to print
resolution). Fields (TOC, lists of figures/tables, SEQ, page numbers) are inserted as Word
fields; run finalize_manual.ps1 afterwards to let Word compute them.
"""
from __future__ import annotations

import copy
import json
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from common import DIR_ANNOTATED, META_DIR, ROOT  # noqa: E402
import annotate  # noqa: E402
import content  # noqa: E402
from content import front  # noqa: E402

OUT = ROOT / "SurvAIve_PH_User_Manual.docx"
IMG_CACHE = Path(__file__).parent / "build" / "img"
FONT = "Arial"
SIZE = Pt(11)
NAVY = RGBColor(0x0B, 0x25, 0x45)
BLUE = RGBColor(0x13, 0x31, 0x5C)
STEEL = RGBColor(0x13, 0x40, 0x74)
TEXT_W_CM = 21.0 - 2 * 2.54

META = {m.stem: json.loads(m.read_text(encoding="utf-8")) for m in META_DIR.glob("*.json")}
FIG_ORDER: list[tuple[int, str, str]] = []      # (n, id, caption) for Appendix E


# ── low-level helpers ────────────────────────────────────────────────────────
def set_font(rpr_parent_style):
    f = rpr_parent_style.font
    f.name = FONT
    f.size = SIZE
    rpr = rpr_parent_style.element.get_or_add_rPr()
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.insert(0, fonts)
    for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        fonts.set(qn(a), FONT)
    for a in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
        if fonts.get(qn(a)) is not None:
            del fonts.attrib[qn(a)]


def shade(cell, hex_fill):
    tcpr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement("w:shd")
    sh.set(qn("w:val"), "clear")
    sh.set(qn("w:color"), "auto")
    sh.set(qn("w:fill"), hex_fill)
    tcpr.append(sh)


def cell_borders(cell, **edges):
    tcpr = cell._tc.get_or_add_tcPr()
    b = OxmlElement("w:tcBorders")
    for edge, (val, sz, color) in edges.items():
        e = OxmlElement(f"w:{edge}")
        e.set(qn("w:val"), val)
        e.set(qn("w:sz"), str(sz))
        e.set(qn("w:color"), color)
        b.append(e)
    tcpr.append(b)


def para_border_bottom(p, color="0B2545", sz=8):
    ppr = p._p.get_or_add_pPr()
    pb = OxmlElement("w:pBdr")
    bt = OxmlElement("w:bottom")
    bt.set(qn("w:val"), "single")
    bt.set(qn("w:sz"), str(sz))
    bt.set(qn("w:space"), "4")
    bt.set(qn("w:color"), color)
    pb.append(bt)
    ppr.append(pb)


def add_field(paragraph, instr, placeholder=" "):
    def fc(kind):
        r = OxmlElement("w:r")
        c = OxmlElement("w:fldChar")
        c.set(qn("w:fldCharType"), kind)
        if kind == "begin":
            c.set(qn("w:dirty"), "true")
        r.append(c)
        return r
    paragraph._p.append(fc("begin"))
    r = OxmlElement("w:r")
    t = OxmlElement("w:instrText")
    t.set(qn("xml:space"), "preserve")
    t.text = f" {instr} "
    r.append(t)
    paragraph._p.append(r)
    paragraph._p.append(fc("separate"))
    run = paragraph.add_run(placeholder)
    paragraph._p.append(fc("end"))
    return run


def rich(paragraph, text, bold_all=False, color=None):
    """Add text with **bold** markup."""
    parts = re.split(r"(\*\*[^*]+\*\*)", text)
    for part in parts:
        if not part:
            continue
        b = part.startswith("**") and part.endswith("**")
        run = paragraph.add_run(part[2:-2] if b else part)
        run.bold = b or bold_all
        if color:
            run.font.color.rgb = color
    return paragraph


def keep_with_next(p, on=True):
    p.paragraph_format.keep_with_next = on


def no_split_row(row):
    trpr = row._tr.get_or_add_trPr()
    c = OxmlElement("w:cantSplit")
    trpr.append(c)


def repeat_header(row):
    trpr = row._tr.get_or_add_trPr()
    h = OxmlElement("w:tblHeader")
    trpr.append(h)


# ── styles and numbering ─────────────────────────────────────────────────────
def setup_styles(doc):
    st = doc.styles
    for s in st:
        if s.type in (WD_STYLE_TYPE.PARAGRAPH, WD_STYLE_TYPE.CHARACTER, WD_STYLE_TYPE.TABLE):
            try:
                set_font(s)
            except Exception:
                pass
    normal = st["Normal"]
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.15

    # theme fonts in docDefaults
    rpr_default = doc.styles.element.find(qn("w:docDefaults")).find(qn("w:rPrDefault")).find(qn("w:rPr"))
    fonts = rpr_default.find(qn("w:rFonts"))
    for k in list(fonts.attrib):
        del fonts.attrib[k]
    for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        fonts.set(qn(a), FONT)
    sz = rpr_default.find(qn("w:sz"))
    if sz is None:
        sz = OxmlElement("w:sz"); rpr_default.append(sz)
    sz.set(qn("w:val"), "22")

    def heading(name, color, before, after, caps=False, page_break=False):
        s = st[name]
        set_font(s)
        s.font.bold = True
        s.font.italic = False
        s.font.color.rgb = color
        s.font.all_caps = caps
        pf = s.paragraph_format
        pf.space_before = Pt(before)
        pf.space_after = Pt(after)
        pf.keep_with_next = True
        pf.page_break_before = page_break
        pf.line_spacing = 1.15
        return s

    heading("Heading 1", NAVY, 0, 14, caps=True, page_break=True)
    heading("Heading 2", BLUE, 16, 6)
    heading("Heading 3", STEEL, 12, 4)
    for name in ("Title", "Subtitle"):
        if name in [x.name for x in st]:
            set_font(st[name])

    def pstyle(name, base="Normal"):
        s = st.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        s.base_style = st[base]
        set_font(s)
        return s

    ah = pstyle("Appendix Heading", "Heading 1")
    ah.font.bold = True
    ah.font.color.rgb = NAVY
    ah.font.all_caps = True
    ah.paragraph_format.page_break_before = True
    ah.paragraph_format.space_after = Pt(14)
    ah.paragraph_format.keep_with_next = True
    ppr = ah.element.get_or_add_pPr()
    numpr = OxmlElement("w:numPr"); nid = OxmlElement("w:numId"); nid.set(qn("w:val"), "0"); numpr.append(nid)
    ppr.append(numpr)
    ol = OxmlElement("w:outlineLvl"); ol.set(qn("w:val"), "0"); ppr.append(ol)

    fh = pstyle("Front Heading")
    fh.font.bold = True
    fh.font.all_caps = True
    fh.font.color.rgb = NAVY
    fh.paragraph_format.space_after = Pt(14)
    fh.paragraph_format.keep_with_next = True

    cap = st["Caption"]
    set_font(cap)
    cap.font.bold = False
    cap.font.italic = False
    cap.font.color.rgb = RGBColor(0x33, 0x33, 0x33)
    cap.paragraph_format.space_before = Pt(4)
    cap.paragraph_format.space_after = Pt(12)

    tt = pstyle("Table Text")
    tt.paragraph_format.space_after = Pt(0)
    tt.paragraph_format.line_spacing = 1.0

    for name in ("List Bullet",):
        s = st[name]
        set_font(s)
        s.paragraph_format.space_after = Pt(3)

    step = pstyle("Step")
    step.paragraph_format.left_indent = Cm(0.9)
    step.paragraph_format.first_line_indent = Cm(-0.6)
    step.paragraph_format.space_after = Pt(3)

    for name in ("Header", "Footer"):
        set_font(st[name])

    # TOC styles so Word does not fall back to its own defaults
    for i in (1, 2, 3):
        try:
            s = st[f"TOC {i}"]
        except KeyError:
            s = st.add_style(f"TOC {i}", WD_STYLE_TYPE.PARAGRAPH)
            s.base_style = st["Normal"]
        set_font(s)
        s.paragraph_format.left_indent = Cm(0.6 * (i - 1))
        s.paragraph_format.space_after = Pt(2)
        s.font.bold = (i == 1)
    try:
        s = st["Table of Figures"]
    except KeyError:
        s = st.add_style("Table of Figures", WD_STYLE_TYPE.PARAGRAPH)
        s.base_style = st["Normal"]
    set_font(s)
    s.paragraph_format.space_after = Pt(2)
    try:
        hl = st["Hyperlink"]
    except KeyError:
        hl = st.add_style("Hyperlink", WD_STYLE_TYPE.CHARACTER)
    set_font(hl)


def setup_heading_numbering(doc):
    numbering = doc.part.numbering_part.element
    abs_id = 90
    an = OxmlElement("w:abstractNum")
    an.set(qn("w:abstractNumId"), str(abs_id))
    mlt = OxmlElement("w:multiLevelType"); mlt.set(qn("w:val"), "multilevel"); an.append(mlt)
    for lvl, (text, style) in enumerate([("%1.", "Heading1"), ("%1.%2", "Heading2"), ("%1.%2.%3", "Heading3")]):
        l = OxmlElement("w:lvl"); l.set(qn("w:ilvl"), str(lvl))
        for tag, val in (("w:start", "1"), ("w:numFmt", "decimal"), ("w:pStyle", style),
                         ("w:lvlText", text), ("w:lvlJc", "left")):
            e = OxmlElement(tag); e.set(qn("w:val"), val); l.append(e)
        ppr = OxmlElement("w:pPr")
        ind = OxmlElement("w:ind")
        ind.set(qn("w:left"), str([567, 709, 851][lvl])); ind.set(qn("w:hanging"), str([567, 709, 851][lvl]))
        ppr.append(ind); l.append(ppr)
        rpr = OxmlElement("w:rPr")
        f = OxmlElement("w:rFonts")
        for a in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
            f.set(qn(a), FONT)
        rpr.append(f)
        s = OxmlElement("w:sz"); s.set(qn("w:val"), "22"); rpr.append(s)
        l.append(rpr)
        an.append(l)
    # abstractNum must precede num elements
    first_num = numbering.find(qn("w:num"))
    if first_num is not None:
        first_num.addprevious(an)
    else:
        numbering.append(an)
    num = OxmlElement("w:num"); num.set(qn("w:numId"), "90")
    a = OxmlElement("w:abstractNumId"); a.set(qn("w:val"), str(abs_id)); num.append(a)
    numbering.append(num)
    for lvl, name in enumerate(("Heading 1", "Heading 2", "Heading 3")):
        ppr = doc.styles[name].element.get_or_add_pPr()
        numpr = OxmlElement("w:numPr")
        il = OxmlElement("w:ilvl"); il.set(qn("w:val"), str(lvl)); numpr.append(il)
        ni = OxmlElement("w:numId"); ni.set(qn("w:val"), "90"); numpr.append(ni)
        ppr.insert(0, numpr)


# ── sections, headers, footers ───────────────────────────────────────────────
def page_setup(section):
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(section, side, Cm(2.54))
    section.header_distance = Cm(1.25)
    section.footer_distance = Cm(1.25)


def pg_num(section, fmt, start=1):
    sp = section._sectPr
    for old in sp.findall(qn("w:pgNumType")):
        sp.remove(old)
    e = OxmlElement("w:pgNumType")
    e.set(qn("w:fmt"), fmt)
    e.set(qn("w:start"), str(start))
    sp.append(e)


def header_footer(section, page_instr_total):
    section.header.is_linked_to_previous = False
    section.footer.is_linked_to_previous = False
    hp = section.header.paragraphs[0]
    hp.text = ""
    r = hp.add_run("SurvAIve PH — User's Manual")
    r.font.color.rgb = BLUE
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    para_border_bottom(hp, "13315C", 4)
    fp = section.footer.paragraphs[0]
    fp.text = ""
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fp.add_run("Page ")
    add_field(fp, "PAGE", "1")
    if page_instr_total:
        fp.add_run(" of ")
        add_field(fp, page_instr_total, "1")


def clear_header_footer(section):
    section.header.is_linked_to_previous = False
    section.footer.is_linked_to_previous = False
    section.header.paragraphs[0].text = ""
    section.footer.paragraphs[0].text = ""


# ── content renderers ────────────────────────────────────────────────────────
class Builder:
    def __init__(self, doc):
        self.doc = doc
        self.fig_n = 0
        self.tab_n = 0

    def p(self, text, style=None):
        para = self.doc.add_paragraph(style=style)
        rich(para, text)
        return para

    def caption(self, kind, text, above=False):
        para = self.doc.add_paragraph(style="Caption")
        r = para.add_run(f"{kind} ")
        r.bold = True
        n = self.fig_n if kind == "Figure" else self.tab_n
        rn = add_field(para, f"SEQ {kind} \\* ARABIC", str(n))
        rn.bold = True
        r2 = para.add_run(". ")
        r2.bold = True
        para.add_run(text)
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER if kind == "Figure" else WD_ALIGN_PARAGRAPH.LEFT
        if above:
            keep_with_next(para)
            para.paragraph_format.space_before = Pt(10)
            para.paragraph_format.space_after = Pt(4)
        return para

    def table(self, caption, header, rows, widths):
        self.tab_n += 1
        self.caption("Table", caption, above=True)
        self._grid(header, rows, widths)

    def _grid(self, header, rows, widths, head=True):
        ncol = len(header) if header else len(rows[0])
        widths = widths or [TEXT_W_CM / ncol] * ncol
        t = self.doc.add_table(rows=0, cols=ncol)
        t.style = self.doc.styles["Table Grid"]
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        all_rows = ([header] if header else []) + rows
        for ri, row in enumerate(all_rows):
            cells = t.add_row().cells
            for ci, val in enumerate(row):
                c = cells[ci]
                c.width = Cm(widths[ci])
                para = c.paragraphs[0]
                para.style = self.doc.styles["Table Text"]
                if head and header and ri == 0:
                    rich(para, val, bold_all=True, color=RGBColor(0xFF, 0xFF, 0xFF))
                    shade(c, "0B2545")
                else:
                    rich(para, val)
                    if ri % 2 == 0:
                        shade(c, "F1F5F9")
            no_split_row(t.rows[ri])
            if head and header and ri == 0:
                repeat_header(t.rows[ri])
        # grid widths
        grid = t._tbl.tblGrid
        for gi, gc in enumerate(grid.findall(qn("w:gridCol"))):
            gc.set(qn("w:w"), str(int(widths[gi] / 2.54 * 1440)))
        # cell margins
        tblpr = t._tbl.tblPr
        mar = OxmlElement("w:tblCellMar")
        for side, v in (("top", 50), ("bottom", 50), ("left", 100), ("right", 100)):
            e = OxmlElement(f"w:{side}"); e.set(qn("w:w"), str(v)); e.set(qn("w:type"), "dxa"); mar.append(e)
        tblpr.append(mar)
        sp = self.doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)
        return t

    def note(self, label, text):
        t = self.doc.add_table(rows=1, cols=1)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        c = t.rows[0].cells[0]
        c.width = Cm(TEXT_W_CM)
        colors = {"Note": ("13315C", "EEF3FA"), "Tip": ("1F7A4D", "EEF8F2"),
                  "Important": ("B42318", "FEF3F2"), "Android app only": ("6B4FBB", "F4F1FC")}
        line, fill = colors.get(label, ("13315C", "EEF3FA"))
        shade(c, fill)
        cell_borders(c, left=("single", 24, line), top=("nil", 0, "auto"), bottom=("nil", 0, "auto"),
                     right=("nil", 0, "auto"))
        para = c.paragraphs[0]
        para.style = self.doc.styles["Table Text"]
        r = para.add_run(f"{label}: ")
        r.bold = True
        r.font.color.rgb = RGBColor.from_string(line)
        rich(para, text)
        no_split_row(t.rows[0])
        tblpr = t._tbl.tblPr
        mar = OxmlElement("w:tblCellMar")
        for side, v in (("top", 90), ("bottom", 90), ("left", 160), ("right", 160)):
            e = OxmlElement(f"w:{side}"); e.set(qn("w:w"), str(v)); e.set(qn("w:type"), "dxa"); mar.append(e)
        tblpr.append(mar)
        sp = self.doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(2)

    def _img(self, sid, meta, width_cm):
        img = annotate.render_shot(meta)
        px = int(width_cm / 2.54 * 240)
        if img.width > px:
            img = img.resize((px, int(img.height * px / img.width)), Image.LANCZOS)
        IMG_CACHE.mkdir(parents=True, exist_ok=True)
        out = IMG_CACHE / f"{sid}.jpg"
        img.save(out, "JPEG", quality=90, optimize=True)
        return out

    def _callout_rows(self, container, callouts, width_cm):
        """Numbered legend as a borderless table: red number cell + label/description."""
        t = container.add_table(rows=0, cols=2)
        t.autofit = False
        for c in callouts:
            cells = t.add_row().cells
            cells[0].width = Cm(0.75)
            cells[1].width = Cm(width_cm - 0.75)
            n = cells[0].paragraphs[0]
            n.style = self.doc.styles["Table Text"]
            n.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = n.add_run(str(c["n"]))
            r.bold = True
            r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            shade(cells[0], "D7263D")
            d = cells[1].paragraphs[0]
            d.style = self.doc.styles["Table Text"]
            r = d.add_run(c["label"])
            r.bold = True
            if c.get("desc"):
                d.add_run(" — " + c["desc"])
            for cell in cells:
                for pp in cell.paragraphs:
                    keep_with_next(pp)
            no_split_row(t.rows[-1])
        grid = t._tbl.tblGrid
        for gi, gc in enumerate(grid.findall(qn("w:gridCol"))):
            gc.set(qn("w:w"), str(int([0.75, width_cm - 0.75][gi] / 2.54 * 1440)))
        tblpr = t._tbl.tblPr
        mar = OxmlElement("w:tblCellMar")
        for side, v in (("top", 40), ("bottom", 40), ("left", 80), ("right", 80)):
            e = OxmlElement(f"w:{side}"); e.set(qn("w:w"), str(v)); e.set(qn("w:type"), "dxa"); mar.append(e)
        tblpr.append(mar)
        borders = OxmlElement("w:tblBorders")
        for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
            e = OxmlElement(f"w:{edge}"); e.set(qn("w:val"), "single"); e.set(qn("w:sz"), "24")
            e.set(qn("w:color"), "FFFFFF"); borders.append(e)
        tblpr.append(borders)
        return t

    def figure(self, sid, caption):
        meta = META.get(sid)
        if meta is None or not (DIR_ANNOTATED / f"{sid}.png").exists():
            raise SystemExit(f"missing figure {sid}")
        caption = caption or meta["title"]
        mobile = meta["viewport"]["width"] < 600
        callouts = meta["callouts"]
        if mobile:
            img_w = 7.0
            out = self._img(sid, meta, img_w)
            outer = self.doc.add_table(rows=1, cols=2 if callouts else 1)
            outer.alignment = WD_TABLE_ALIGNMENT.CENTER
            outer.autofit = False
            left = outer.rows[0].cells[0]
            left.width = Cm(img_w + 0.4)
            lp = left.paragraphs[0]
            lp.alignment = WD_ALIGN_PARAGRAPH.CENTER
            lp.add_run().add_picture(str(out), width=Cm(img_w))
            keep_with_next(lp)
            widths = [img_w + 0.4]
            if callouts:
                right = outer.rows[0].cells[1]
                rw = TEXT_W_CM - img_w - 0.4
                right.width = Cm(rw)
                widths.append(rw)
                hp = right.paragraphs[0]
                hp.style = self.doc.styles["Table Text"]
                r = hp.add_run("Callouts")
                r.bold = True
                r.font.color.rgb = BLUE
                hp.paragraph_format.space_after = Pt(4)
                keep_with_next(hp)
                self._callout_rows(right, callouts, rw - 0.3)
                tail = right.add_paragraph(style="Table Text")
                keep_with_next(tail)
            no_split_row(outer.rows[0])
            grid = outer._tbl.tblGrid
            for gi, gc in enumerate(grid.findall(qn("w:gridCol"))):
                gc.set(qn("w:w"), str(int(widths[gi] / 2.54 * 1440)))
            va = OxmlElement("w:vAlign"); va.set(qn("w:val"), "center")
            outer.rows[0].cells[-1]._tc.get_or_add_tcPr().append(va)
        else:
            out = self._img(sid, meta, TEXT_W_CM)
            para = self.doc.add_paragraph()
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER
            para.paragraph_format.space_before = Pt(6)
            para.paragraph_format.space_after = Pt(4)
            keep_with_next(para)
            para.add_run().add_picture(str(out), width=Cm(TEXT_W_CM))
            if callouts:
                self._callout_rows(self.doc, callouts, TEXT_W_CM)
        self.fig_n += 1
        FIG_ORDER.append((self.fig_n, sid, caption))
        self.caption("Figure", caption)

    def steps(self, items):
        for i, s in enumerate(items, 1):
            para = self.doc.add_paragraph(style="Step")
            para.add_run(f"{i}.\t")
            rich(para, s)
            tabs = para.paragraph_format.tab_stops
            tabs.add_tab_stop(Cm(0.9))
        self.doc.paragraphs[-1].paragraph_format.space_after = Pt(8)

    def bullets(self, items):
        for s in items:
            para = self.doc.add_paragraph(style="List Bullet")
            rich(para, s)
        self.doc.paragraphs[-1].paragraph_format.space_after = Pt(8)

    def render(self, blocks):
        for b in blocks:
            k = b[0]
            if k == "h1":
                self.doc.add_paragraph(b[1], style="Heading 1")
            elif k == "h2":
                self.doc.add_paragraph(b[1], style="Heading 2")
            elif k == "h3":
                self.doc.add_paragraph(b[1], style="Heading 3")
            elif k == "appx":
                self.doc.add_paragraph(b[1], style="Appendix Heading")
            elif k == "p":
                self.p(b[1])
            elif k == "bullets":
                self.bullets(b[1])
            elif k == "steps":
                self.steps(b[1])
            elif k == "note":
                self.note(b[1], b[2])
            elif k == "fig":
                self.figure(b[1], b[2])
            elif k == "table":
                self.table(b[1], b[2], b[3], b[4])
            elif k == "deftable":
                self._grid(None, [list(x) for x in b[1]], [5.0, 10.9], head=False)
            elif k == "figindex":
                self.figure_index()
            else:
                raise ValueError(k)

    def figure_index(self):
        rows = [[str(n), cap, f"{sid}.png"] for n, sid, cap in FIG_ORDER]
        self.tab_n += 1
        self.caption("Table", "Figure index and image file names", above=True)
        self._grid(["Figure", "Caption", "File name"], rows, [1.7, 9.6, 4.6])


# ── document ─────────────────────────────────────────────────────────────────
def title_page(doc):
    sec = doc.sections[0]
    page_setup(sec)
    for _ in range(4):
        doc.add_paragraph()
    logo = ROOT / "SurvAIve PH Logo.png"
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if logo.exists():
        p.add_run().add_picture(str(logo), width=Cm(5.0))
    doc.add_paragraph()
    for text, bold, color, caps in ((front.TITLE, True, NAVY, True), (front.DOC_NAME, True, BLUE, True)):
        q = doc.add_paragraph()
        q.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = q.add_run(text)
        r.bold = bold
        r.font.color.rgb = color
        r.font.all_caps = caps
        rpr = r._r.get_or_add_rPr()
        sp = OxmlElement("w:spacing"); sp.set(qn("w:val"), "60"); rpr.append(sp)
    q = doc.add_paragraph()
    q.alignment = WD_ALIGN_PARAGRAPH.CENTER
    q.paragraph_format.space_before = Pt(12)
    para_border_bottom(q, "0B2545", 12)
    q = doc.add_paragraph()
    q.alignment = WD_ALIGN_PARAGRAPH.CENTER
    q.paragraph_format.space_before = Pt(12)
    q.add_run(front.SUBTITLE).italic = True
    for _ in range(10):
        doc.add_paragraph()
    q = doc.add_paragraph()
    q.alignment = WD_ALIGN_PARAGRAPH.CENTER
    q.add_run(f"Version {front.VERSION}  ·  {front.DATE}")


def front_matter(doc, b: Builder):
    sec = doc.add_section(WD_SECTION.NEW_PAGE)
    page_setup(sec)
    pg_num(sec, "lowerRoman", 1)
    header_footer(sec, None)

    doc.add_paragraph("Document Information", style="Front Heading")
    b._grid(None, [list(x) for x in front.DOC_INFO], [4.6, 11.3], head=False)
    doc.add_paragraph("Revision History", style="Front Heading").paragraph_format.space_before = Pt(18)
    b._grid(["Version", "Description", "Status"], [list(x) for x in front.REVISIONS], [2.2, 10.9, 2.8])

    for title, instr in (("Table of Contents", 'TOC \\o "1-3" \\h \\z \\t "Appendix Heading,1"'),
                         ("List of Figures", 'TOC \\h \\z \\c "Figure"'),
                         ("List of Tables", 'TOC \\h \\z \\c "Table"')):
        h = doc.add_paragraph(title, style="Front Heading")
        h.paragraph_format.page_break_before = True
        p = doc.add_paragraph()
        add_field(p, instr, "Right-click and choose Update Field to build this list.")


def main():
    doc = Document()
    setup_styles(doc)
    setup_heading_numbering(doc)
    title_page(doc)
    clear_header_footer(doc.sections[0])
    b = Builder(doc)
    front_matter(doc, b)

    body = doc.add_section(WD_SECTION.NEW_PAGE)
    page_setup(body)
    pg_num(body, "decimal", 1)
    header_footer(body, "SECTIONPAGES")
    b.render(content.CHAPTERS)
    b.render(content.APPENDICES)
    # first chapter starts the section: avoid a blank page from page_break_before
    cp = doc.core_properties
    cp.title = "SurvAIve PH — User's Manual"
    cp.subject = front.SUBTITLE
    cp.keywords = "SurvAIve PH, user's manual, emergency response"
    cp.author = "SurvAIve PH"
    cp.comments = f"Version {front.VERSION}"
    doc.save(OUT)
    print(f"saved {OUT}  ({b.fig_n} figures, {b.tab_n} tables)")


if __name__ == "__main__":
    main()
