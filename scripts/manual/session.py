"""Browser/session helpers: one Playwright context per role, backed by the mock."""
from __future__ import annotations

import json

from common import (BASE_URL, DESKTOP, DESKTOP_SCALE, HOME_LAT, HOME_LNG, MOBILE, MOBILE_SCALE,
                    supabase_ref)
import fixtures
from fixtures import CAMP_CENTER_ID
from mock_supabase import MockSupabase

THEME_KEYS = ["survAIve-victim-theme", "survAIve-resp-theme", "survAIve-admin-theme",
              "survAIve-agency-theme", "survAIve-superadmin-theme"]

MOCK_WEATHER = {
    "latitude": HOME_LAT, "longitude": HOME_LNG, "timezone": "Asia/Manila",
    "current": {"time": "2026-12-10T14:00", "temperature_2m": 26.4, "relative_humidity_2m": 91,
                "apparent_temperature": 29.8, "precipitation": 18.6, "rain": 18.6, "weather_code": 65,
                "wind_speed_10m": 54.0, "wind_gusts_10m": 82.0, "wind_direction_10m": 95, "cloud_cover": 100,
                "is_day": 1, "surface_pressure": 996.2},
    "current_units": {"temperature_2m": "°C", "wind_speed_10m": "km/h", "precipitation": "mm"},
    "hourly": {"time": [f"2026-12-10T{h:02d}:00" for h in range(24)],
               "precipitation": [12.0] * 24, "precipitation_probability": [95] * 24,
               "wind_speed_10m": [50.0] * 24, "temperature_2m": [26.0] * 24, "weather_code": [65] * 24},
    "daily": {"time": ["2026-12-10"], "precipitation_sum": [180.0], "wind_speed_10m_max": [70.0],
              "weather_code": [65], "temperature_2m_max": [28.0], "temperature_2m_min": [24.0]},
}

MOCK_GEOCODE = {
    "display_name": "Rizal Street, Del Carmen (Pob.), Del Carmen, Surigao del Norte, Caraga, 8418, Philippines",
    "address": {"road": "Rizal Street", "village": "Del Carmen (Pob.)", "town": "Del Carmen",
                "state": "Surigao del Norte", "region": "Caraga", "country": "Philippines"},
    "name": "Rizal Street",
}


def auth_state(role: str | None, guest: bool = False) -> dict:
    if guest:
        state = {"token": None, "user": fixtures.GUEST_USER, "role": "victim", "isGuest": True, "scope": None}
    elif role is None:
        state = {"token": None, "user": None, "role": None, "isGuest": False, "scope": None}
    else:
        u = fixtures.app_user(role)
        scope = {"municipality": u.get("municipality"), "province": u.get("province"),
                 "agency_type": u.get("agency_type")}
        state = {"token": "mock-session-token", "user": u, "role": role, "isGuest": False, "scope": scope}
    return {"state": state, "version": 0}


class Session:
    """A browser context for one role (or unauthenticated / guest)."""

    def __init__(self, browser, role: str | None, *, guest=False, mobile=True, theme="light", store=None,
                 extra_storage: dict | None = None):
        self.role, self.guest, self.mobile = role, guest, mobile
        self.store = store if store is not None else fixtures.build()
        self.mock = MockSupabase(self.store)
        user_key = "victim" if (role == "victim" and not guest) else role
        self.mock.set_user(fixtures.USERS.get(user_key) if user_key else None)
        vp = MOBILE if mobile else DESKTOP
        self.ctx = browser.new_context(
            viewport=vp, device_scale_factor=MOBILE_SCALE if mobile else DESKTOP_SCALE,
            is_mobile=False, has_touch=mobile, geolocation={"latitude": HOME_LAT, "longitude": HOME_LNG,
                                                            "accuracy": 12},
            permissions=["geolocation", "notifications", "clipboard-read", "clipboard-write", "camera", "microphone"],
            service_workers="block", locale="en-PH", timezone_id="Asia/Manila",
        )
        self.mock.install(self.ctx)
        self.ctx.route("**/api.open-meteo.com/**", lambda r: r.fulfill(status=200, json=MOCK_WEATHER))
        self.ctx.route("**/nominatim.openstreetmap.org/**", lambda r: r.fulfill(status=200, json=MOCK_GEOCODE))

        storage = {k: theme for k in THEME_KEYS}
        storage["survAIve-auth"] = json.dumps(auth_state(role, guest))
        if role and not guest and self.mock.current_user:
            sess = self.mock.session_for(self.mock.current_user)
            storage[f"sb-{supabase_ref()}-auth-token"] = json.dumps(sess)
        if role == "victim" and not guest:
            storage["survAIve-last-victim-id"] = fixtures.VICTIM_ID
        if role == "camp_manager" and not guest:
            storage["survAIve-camp-active"] = str(CAMP_CENTER_ID)
        storage.update(extra_storage or {})
        self.ctx.add_init_script(
            "(() => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded','1');"
            f" const s = {json.dumps(storage)}; for (const k in s) localStorage.setItem(k, s[k]); }})();")
        self.page = self.ctx.new_page()
        self.console: list[str] = []
        self.page.on("console", lambda m: self.console.append(f"{m.type}: {m.text}") if m.type in ("error",) else None)
        self.page.on("pageerror", lambda e: self.console.append(f"pageerror: {e}"))

    HOME = {None: "/", "victim": "/home", "responder": "/responder", "admin": "/admin",
            "response_agency": "/agency", "camp_manager": "/camp"}

    def _settle(self, wait_ms):
        try:
            self.page.wait_for_load_state("networkidle", timeout=5000)
        except Exception:
            pass
        self.page.wait_for_timeout(wait_ms)

    WARM = {None: "/", "victim": "/settings", "responder": "/responder/settings", "admin": "/admin/settings",
            "response_agency": "/agency/settings", "camp_manager": "/camp/settings"}

    def goto(self, route: str, wait_ms: int = 1800, reload: bool = False):
        """Open a route the way a user would: start the app on a light screen so
        network/GPS state initialises, then navigate in-app to the target."""
        if reload or not getattr(self, "_loaded", False):
            if self.role is None:
                first = route or "/"
            else:
                first = self.WARM[self.role] if route != self.WARM[self.role] else self.HOME[self.role]
            url = BASE_URL + "/" if first == "/" else f"{BASE_URL}/#{first}"
            if self.page.url == url:
                self.page.reload(wait_until="domcontentloaded")
            else:
                self.page.goto(url, wait_until="domcontentloaded")
            self._loaded = True
            self._settle(1500)
            if first == route:
                self._settle(wait_ms)
                return
        target = "#" + (route or "/")
        if self.page.evaluate("() => window.location.hash") == target:
            # same route: bounce through the role's warm screen so it re-mounts fresh
            bounce = self.WARM.get(self.role, "/") if self.WARM.get(self.role) != route else self.HOME.get(self.role, "/")
            self.page.evaluate("h => { window.location.hash = h }", "#" + bounce)
            self.page.wait_for_timeout(600)
        self.page.evaluate("h => { window.location.hash = h }", target)
        self._settle(wait_ms)

    def close(self):
        self.ctx.close()
