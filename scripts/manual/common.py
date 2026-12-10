"""Shared settings for the User's Manual screenshot pipeline."""
from __future__ import annotations

import base64
import json
import re
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANUAL_DIR = Path(__file__).resolve().parent
META_DIR = MANUAL_DIR / "meta"

DIR_RAW = ROOT / "User_Manual_Screenshots_Unannotated"
DIR_ANNOTATED = ROOT / "User_Manual_Screenshots"
DIR_WIREFRAME = ROOT / "User_Manual_Screenshots_Wireframe_low_fidelity"

BASE_URL = "http://localhost:5173"

MOBILE = {"width": 390, "height": 844}
DESKTOP = {"width": 1440, "height": 900}
MOBILE_SCALE = 2
DESKTOP_SCALE = 1.5

MUNICIPALITY = "Del Carmen"
PROVINCE = "Surigao del Norte"
# Del Carmen town proper (frontend/src/lib/philippineLocations.js)
HOME_LAT, HOME_LNG = 9.8695, 125.9748


def supabase_url() -> str:
    """Read VITE_SUPABASE_URL from frontend/.env.local (the anon key is never read)."""
    for name in (".env.local", ".env"):
        p = ROOT / "frontend" / name
        if p.exists():
            m = re.search(r'^VITE_SUPABASE_URL\s*=\s*"?([^"\s]+)', p.read_text(encoding="utf-8"), re.M)
            if m:
                return m.group(1).rstrip("/")
    raise SystemExit("VITE_SUPABASE_URL not found in frontend/.env.local")


def supabase_ref() -> str:
    return supabase_url().split("//", 1)[1].split(".", 1)[0]


def _b64(obj) -> str:
    raw = json.dumps(obj, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def fake_jwt(sub: str, role: str, meta: dict) -> str:
    """Unsigned, syntactically valid JWT. It never leaves the browser: every
    Supabase request is answered by the Playwright mock."""
    now = int(time.time())
    payload = {
        "sub": sub, "aud": "authenticated", "role": "authenticated",
        "iat": now, "exp": now + 10 * 365 * 86400,
        "app_metadata": {"role": role, "provider": "email"},
        "user_metadata": meta, "email": meta.get("email", f"{sub}@survaive.ph"),
    }
    return f"{_b64({'alg': 'HS256', 'typ': 'JWT'})}.{_b64(payload)}.mock-signature"
