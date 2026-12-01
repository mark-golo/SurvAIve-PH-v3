"""
SurvAIve PH - User Manual Update Tool
Updates SurvAIve_PH_Complete_User_Manual.docx to Version 1.0.

Operations:
  1. update-text   — Replace version strings, add Version 1.0 header
  2. list-images   — Extract & list all embedded images (run first to build mapping)
  3. replace-images — Replace embedded images using the mapping in image_mapping.json
  4. all           — Run text update + image replacement (after mapping is ready)

Usage:
  python scripts/update_manual.py update-text
  python scripts/update_manual.py list-images
  python scripts/update_manual.py replace-images
  python scripts/update_manual.py all
"""
import sys
import shutil
import zipfile
import json
from pathlib import Path
from datetime import date

try:
    from docx import Document
    from docx.shared import Pt, RGBColor, Inches
    from docx.oxml.ns import qn
    from docx.oxml import OxmlElement
    from lxml import etree
except ImportError:
    print("ERROR: python-docx not installed. Run: pip install python-docx")
    sys.exit(1)

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
PROJECT_ROOT   = Path(__file__).parent.parent
MANUAL_PATH    = PROJECT_ROOT / "SurvAIve_PH_Complete_User_Manual.docx"
BACKUP_PATH    = PROJECT_ROOT / "SurvAIve_PH_Complete_User_Manual_BACKUP.docx"
MAPPING_FILE   = Path(__file__).parent / "image_mapping.json"
EXTRACT_DIR    = Path(__file__).parent.parent / "_manual_images_extracted"
ANNOTATED_DIR  = PROJECT_ROOT / "User_Manual_Screenshots"

VERSION_LABEL  = "Version 1.0"
VERSION_DATE   = f"Version 1.0 — {date.today().strftime('%B %Y')}"

TEXT_REPLACEMENTS = {
    # Version strings
    "Version 0.":    "Version 1.",
    "v0.":           "v1.",
    "Beta Version":  "Version 1.0",
    "DRAFT":         "Version 1.0",
    # Theme-related text (if the original doc described dark mode as default)
    "default dark mode":  "default light mode",
    "dark theme is the default": "light theme is the default",
    "dark mode by default": "light mode by default",
    # Sign Out in Settings
    "click Sign Out in the Settings page": "use the logout option in the navigation sidebar",
    "Sign Out button in Admin Settings":   "logout option (Sign Out button removed from Settings in v1.0)",
    "Sign Out button in Agency Settings":  "logout option (Sign Out button removed from Settings in v1.0)",
    # Logout dialog
    "Confirm Logout":  "Logout",
}

# ---------------------------------------------------------------------------
# 1. Text update
# ---------------------------------------------------------------------------
def update_text(doc: Document) -> int:
    changes = 0

    def replace_in_run(run):
        nonlocal changes
        for old, new in TEXT_REPLACEMENTS.items():
            if old in run.text:
                run.text = run.text.replace(old, new)
                changes += 1

    for para in doc.paragraphs:
        for run in para.runs:
            replace_in_run(run)
        # Also fix direct para text that isn't in a run
        if any(old in para.text for old in TEXT_REPLACEMENTS):
            for run in para.runs:
                replace_in_run(run)

    # Update tables
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for para in cell.paragraphs:
                    for run in para.runs:
                        replace_in_run(run)

    # Update headers/footers
    for section in doc.sections:
        for para in (section.header.paragraphs if section.header else []):
            for run in para.runs:
                replace_in_run(run)
        for para in (section.footer.paragraphs if section.footer else []):
            for run in para.runs:
                replace_in_run(run)

    # Insert version info on the first page (after first paragraph)
    if doc.paragraphs:
        # Find the first heading/title paragraph
        for i, para in enumerate(doc.paragraphs[:10]):
            if para.style.name.startswith("Heading") or para.style.name == "Title":
                # Insert version paragraph after it
                new_para = OxmlElement("w:p")
                new_run = OxmlElement("w:r")
                new_text = OxmlElement("w:t")
                new_text.text = VERSION_DATE
                new_run.append(new_text)
                new_para.append(new_run)
                para._element.addnext(new_para)
                changes += 1
                break

    return changes

# ---------------------------------------------------------------------------
# 2. List embedded images
# ---------------------------------------------------------------------------
def list_images():
    if not MANUAL_PATH.exists():
        print(f"ERROR: Manual not found at {MANUAL_PATH}")
        sys.exit(1)

    EXTRACT_DIR.mkdir(exist_ok=True)

    with zipfile.ZipFile(MANUAL_PATH, "r") as z:
        all_names = z.namelist()
        media_files = sorted([n for n in all_names if n.startswith("word/media/")])

    if not media_files:
        print("No embedded images found in the document.")
        return

    # Extract all images
    with zipfile.ZipFile(MANUAL_PATH, "r") as z:
        for name in media_files:
            dest = EXTRACT_DIR / Path(name).name
            with z.open(name) as src, open(dest, "wb") as dst:
                dst.write(src.read())

    print(f"\nFound {len(media_files)} embedded image(s) → extracted to {EXTRACT_DIR}")
    print("\nImages in document order:")
    mapping = {}
    for i, name in enumerate(media_files, 1):
        stem = Path(name).name
        print(f"  {i:3d}.  {stem}  (internal path: {name})")
        mapping[stem] = {
            "internal_path": name,
            "index": i,
            "replace_with": ""
        }

    # Save mapping template
    with open(MAPPING_FILE, "w", encoding="utf-8") as f:
        json.dump(mapping, f, indent=2)

    print(f"\n📄 Mapping template saved to: {MAPPING_FILE}")
    print("   Fill in 'replace_with' for each image with the filename from User_Manual_Screenshots/")
    print("   Example: \"replace_with\": \"a_command_center.png\"")
    print("   Then run: python scripts/update_manual.py replace-images")

# ---------------------------------------------------------------------------
# 3. Replace images
# ---------------------------------------------------------------------------
def replace_images():
    if not MAPPING_FILE.exists():
        print(f"ERROR: Run 'list-images' first to generate {MAPPING_FILE}")
        sys.exit(1)

    with open(MAPPING_FILE, encoding="utf-8") as f:
        mapping = json.load(f)

    to_replace = {k: v for k, v in mapping.items() if v.get("replace_with")}
    if not to_replace:
        print("No 'replace_with' entries in mapping. Update image_mapping.json first.")
        return

    # Work on a temp copy
    temp_path = MANUAL_PATH.with_suffix(".tmp.docx")
    shutil.copy2(MANUAL_PATH, temp_path)

    replaced = 0
    skipped  = 0

    try:
        from PIL import Image as PILImage
        import io as _io
        has_pillow = True
    except ImportError:
        has_pillow = False

    with zipfile.ZipFile(MANUAL_PATH, "r") as z_in, \
         zipfile.ZipFile(temp_path, "w", zipfile.ZIP_DEFLATED) as z_out:

        for item in z_in.infolist():
            data = z_in.read(item.filename)
            stem = Path(item.filename).name
            orig_ext = Path(item.filename).suffix.lower()

            if stem in to_replace and item.filename.startswith("word/media/"):
                new_file = to_replace[stem]["replace_with"]
                new_path = ANNOTATED_DIR / new_file
                if not new_path.exists():
                    new_path = (PROJECT_ROOT / "User_Manual_Screenshots_Unannotated") / new_file
                if new_path.exists():
                    img_data = new_path.read_bytes()
                    # Convert PNG→JPEG if the slot was originally JPEG
                    if has_pillow and orig_ext in (".jpg", ".jpeg") \
                            and new_path.suffix.lower() == ".png":
                        with PILImage.open(_io.BytesIO(img_data)) as im:
                            buf = _io.BytesIO()
                            im.convert("RGB").save(buf, format="JPEG", quality=90)
                            img_data = buf.getvalue()
                    data = img_data
                    print(f"  ✓ Replaced {stem} → {new_file}")
                    replaced += 1
                else:
                    print(f"  ✗ Skipped {stem}: '{new_file}' not found in screenshot dirs")
                    skipped += 1

            z_out.writestr(item, data)

    # Swap files
    MANUAL_PATH.unlink()
    temp_path.rename(MANUAL_PATH)

    print(f"\n✅ Image replacement done: {replaced} replaced, {skipped} skipped")

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(0)

    command = sys.argv[1].lower()

    if not MANUAL_PATH.exists():
        print(f"ERROR: Manual not found: {MANUAL_PATH}")
        sys.exit(1)

    if command == "list-images":
        list_images()

    elif command in ("update-text", "all"):
        # Back up first
        if not BACKUP_PATH.exists():
            shutil.copy2(MANUAL_PATH, BACKUP_PATH)
            print(f"✓ Backup created: {BACKUP_PATH.name}")

        doc = Document(str(MANUAL_PATH))
        changes = update_text(doc)
        doc.save(str(MANUAL_PATH))
        print(f"✅ Text update complete: {changes} change(s) applied → {MANUAL_PATH.name}")

        if command == "all":
            replace_images()

    elif command == "replace-images":
        replace_images()

    else:
        print(f"Unknown command: {command}")
        print("Available: update-text | list-images | replace-images | all")
        sys.exit(1)

if __name__ == "__main__":
    main()
