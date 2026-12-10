"""Force Arial 11 pt on every font declaration in the manual (styles, numbering, runs,
paragraph marks, headers/footers), including the ones Word adds when it updates fields.

    python scripts/manual/normalize_fonts.py [path.docx]
"""
import re
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import ROOT  # noqa: E402

RFONTS = re.compile(r"<w:rFonts\b[^>]*/>")
SZ = re.compile(r'<w:(sz|szCs) w:val="\d+"/>')
ARIAL = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/>'


def fix(xml: str, numbering=False) -> str:
    xml = RFONTS.sub(ARIAL, xml)
    xml = SZ.sub(lambda m: f'<w:{m.group(1)} w:val="22"/>', xml)
    if numbering:
        # Symbol/Wingdings bullet glyphs -> plain bullet characters in Arial
        xml = xml.replace('w:val=""', 'w:val="•"').replace('w:val=""', 'w:val="▪"')
        xml = xml.replace('<w:lvlText w:val="o"/>', '<w:lvlText w:val="◦"/>')
    return xml


def main():
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "SurvAIve_PH_User_Manual.docx"
    tmp = Path(tempfile.mkdtemp()) / path.name
    with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            name = item.filename
            if name.startswith("word/") and name.endswith(".xml") and (
                    name in ("word/document.xml", "word/styles.xml", "word/numbering.xml")
                    or re.match(r"word/(header|footer|footnotes|endnotes)\d*\.xml", name)):
                data = fix(data.decode("utf-8"), numbering=name == "word/numbering.xml").encode("utf-8")
            if name.endswith("/"):
                continue
            zout.writestr(item, data)
    shutil.move(tmp, path)
    print(f"normalized fonts in {path}")


if __name__ == "__main__":
    main()
