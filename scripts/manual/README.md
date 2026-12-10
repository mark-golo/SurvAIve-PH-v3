# User's Manual pipeline

Regenerates `SurvAIve_PH_User_Manual.docx` and the three screenshot folders from the current code.
All screenshots are taken in a headless browser against **fictional mock data served inside
Playwright** (`mock_supabase.py` + `fixtures.py`): nothing is read from or written to the real
database and no real account is used.

## Requirements
- Python 3 with `playwright` (+ `python -m playwright install chromium`), `python-docx`, `Pillow`, `pymupdf`
- Node dependencies of `frontend/` installed; dev server running on http://localhost:5173
  (`npm run dev --prefix frontend`, or the `frontend-dev` entry in `.claude/launch.json`)
- Microsoft Word (for `finalize_manual.ps1`, which computes the TOC, lists and page numbers)

## Run order (from the project root)
```
python scripts/manual/capture.py            # 1. screenshots -> User_Manual_Screenshots_Unannotated/ + meta/*.json
python scripts/manual/annotate.py           # 2. callouts + legend -> User_Manual_Screenshots/
python scripts/manual/wireframe.py          # 3. wireframes -> User_Manual_Screenshots_Wireframe_low_fidelity/
python scripts/manual/build_manual.py       # 4. SurvAIve_PH_User_Manual.docx
powershell -ExecutionPolicy Bypass -File scripts/manual/finalize_manual.ps1 -Pdf <path\manual.pdf>   # 5. Word fields + Arial 11 pass
python scripts/manual/lint_manual.py <path\manual.pdf>                                               # 6. checks
```
`capture.py`, `annotate.py` and `wireframe.py` accept id prefixes to redo only some shots,
e.g. `python scripts/manual/capture.py a_evac g_`.

## Files
| File | Purpose |
|---|---|
| `common.py` | Paths, viewports, sample municipality, fake JWT helper |
| `fixtures.py` | Fictional sample data (Del Carmen, Surigao del Norte) |
| `mock_supabase.py` | PostgREST / auth / RPC / realtime emulation for Playwright |
| `session.py` | Browser context per role with seeded sign-in and theme |
| `shots.py` | Catalogue of every screenshot: role, route, actions, callouts |
| `capture.py` | Runs the catalogue; reports any failed step (exit 1) |
| `annotate.py` / `wireframe.py` | Render the annotated and wireframe folders from `meta/` |
| `content/` | Manual text, one module per part (`dsl.py` = block vocabulary) |
| `build_manual.py` | python-docx builder (A4, Arial 11 pt, numbered headings, captions, fields) |
| `normalize_fonts.py` | Forces Arial 11 pt on every font declaration (run by finalize) |
| `lint_manual.py` | A4 / font / removed-feature / figure / route coverage checks |
| `probe.py` | Developer helper: route lists used while writing the catalogue |

To add a figure: add a `shot(...)` in `shots.py`, capture it, then reference it with `F("<id>")`
in the matching `content/ch_*.py` module.
