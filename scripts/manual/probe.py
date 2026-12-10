"""Development probe: visit every route per role against the mock, save quick
screenshots and report Supabase calls, unknown tables and console errors.

    python scripts/manual/probe.py OUTDIR [role ...]
"""
from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

from playwright.sync_api import sync_playwright

from session import Session

ROUTES = {
    "public": (None, False, True, ["/", "/login", "/guest", "/signup"]),
    "staff": (None, False, False, ["/staff-login"]),
    "victim": ("victim", False, True, ["/home", "/sos", "/sos/new", "/sos/history", "/sos/tracking", "/sos/1003",
                                       "/sos/1019", "/sos/1019/feedback", "/assistant", "/map", "/settings"]),
    "guest": ("victim", True, True, ["/home", "/settings"]),
    "responder": ("responder", False, True, ["/responder", "/responder/queue", "/responder/queue/history",
                                             "/responder/rescue/1003", "/responder/map", "/responder/assistant",
                                             "/responder/settings"]),
    "admin": ("admin", False, False, ["/admin", "/admin/victims", "/admin/responders", "/admin/emergency-report",
                                      "/admin/response-feedback", "/admin/constituents",
                                      "/admin/evacuation-centers", "/admin/barangays-comparison", "/admin/sitrep",
                                      "/admin/situational-awareness", "/admin/policy-intelligence",
                                      "/admin/staff", "/admin/audit-logs", "/admin/system-health",
                                      "/admin/settings"]),
    "agency": ("response_agency", False, False, ["/agency", "/agency/victims", "/agency/reports",
                                                 "/agency/analytics", "/agency/service-feedback",
                                                 "/agency/settings"]),
}


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    only = sys.argv[2:]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for key, (role, guest, mobile, routes) in ROUTES.items():
            if only and key not in only:
                continue
            s = Session(browser, role, guest=guest, mobile=mobile)
            for r in routes:
                s.mock.log.clear()
                s.console.clear()
                s.goto(r)
                name = f"{key}{r.replace('/', '_') or '_root'}"
                s.page.screenshot(path=str(out / f"{name}.png"))
                calls = Counter(l.split("?")[0] for l in s.mock.log)
                errs = [l for l in s.mock.log if l.startswith(("ERROR", "RPC?"))]
                print(f"\n== {key} {r} -> {s.page.url.split('#')[-1]}")
                print("   calls:", dict(calls))
                for e in errs[:5]:
                    print("   !!", e[:300])
                for c in s.console[:6]:
                    print("   console", c[:300])
            if s.mock.unknown_tables:
                print("   UNKNOWN TABLES:", s.mock.unknown_tables)
            s.close()
        browser.close()


if __name__ == "__main__":
    main()
