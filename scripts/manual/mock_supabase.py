"""In-browser mock of the Supabase backend for screenshot capture.

Every request the app makes to Supabase (REST, RPC, Auth, Realtime) is answered
from an in-memory store built by fixtures.py, so screenshots show realistic data
without signing in to, or writing to, the real project.
"""
from __future__ import annotations

import copy
import itertools
import json
import re
import uuid
from datetime import datetime, timezone
from urllib.parse import parse_qsl, unquote, urlsplit

from common import fake_jwt, supabase_url


def iso_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


# ── PostgREST filter helpers ────────────────────────────────────────────────

def split_top(s: str, sep: str = ",") -> list[str]:
    """Split on sep at paren depth 0, respecting double quotes."""
    out, buf, depth, q = [], [], 0, False
    for ch in s:
        if ch == '"':
            q = not q
        elif not q and ch == "(":
            depth += 1
        elif not q and ch == ")":
            depth -= 1
        if ch == sep and depth == 0 and not q:
            out.append("".join(buf))
            buf = []
        else:
            buf.append(ch)
    if buf:
        out.append("".join(buf))
    return [x for x in out if x != ""]


def unq(v: str) -> str:
    v = v.strip()
    if len(v) >= 2 and v[0] == '"' and v[-1] == '"':
        return v[1:-1]
    return v


def coerce(sample, raw: str):
    """Convert a filter string to the type of the stored value."""
    if raw == "null":
        return None
    if isinstance(sample, bool):
        return raw.lower() == "true"
    if isinstance(sample, (int, float)) and not isinstance(sample, bool):
        try:
            return float(raw)
        except ValueError:
            return raw
    return raw


def as_list(v) -> list:
    if v is None:
        return []
    if isinstance(v, list):
        return v
    if isinstance(v, str):
        s = v.strip()
        if s.startswith("{") and s.endswith("}"):
            return [unq(x) for x in split_top(s[1:-1])]
        try:
            j = json.loads(s)
            return j if isinstance(j, list) else [j]
        except Exception:
            return [s]
    return [v]


def like_to_re(pat: str, flags=0):
    pat = pat.replace("%", "*")
    rx = "^" + ".*".join(re.escape(p) for p in pat.split("*")) + "$"
    return re.compile(rx, flags | re.S)


def test_op(val, op: str, raw: str) -> bool:
    neg = False
    if op == "not":
        op, raw = raw.split(".", 1)
        neg = True
    r = _test(val, op, raw)
    return (not r) if neg else r


def _test(val, op, raw) -> bool:
    if op == "is":
        if raw in ("null", "NULL"):
            return val is None
        if raw == "true":
            return val is True
        if raw == "false":
            return val is False
        return False
    if op == "in":
        items = [unq(x) for x in split_top(raw.strip()[1:-1])]
        return any(_eq(val, i) for i in items)
    if op in ("cs", "cd", "ov"):
        want = as_list(raw)
        have = [str(x) for x in as_list(val)]
        want = [str(x) for x in want]
        if op == "cs":
            return all(w in have for w in want)
        if op == "cd":
            return all(h in want for h in have)
        return any(w in have for w in want)
    if op in ("like", "ilike"):
        if val is None:
            return False
        return bool(like_to_re(raw, re.I if op == "ilike" else 0).match(str(val)))
    if op == "eq":
        return _eq(val, unq(raw))
    if op == "neq":
        return not _eq(val, unq(raw))
    if op in ("gt", "gte", "lt", "lte"):
        if val is None:
            return False
        c = coerce(val, unq(raw))
        try:
            a, b = (float(val), float(c)) if isinstance(c, float) else (str(val), str(c))
        except (TypeError, ValueError):
            a, b = str(val), str(c)
        return {"gt": a > b, "gte": a >= b, "lt": a < b, "lte": a <= b}[op]
    if op == "fts" or op.endswith("fts"):
        return raw.lower() in str(val or "").lower()
    return True


def _eq(val, raw: str) -> bool:
    if val is None:
        return raw == "null"
    c = coerce(val, raw)
    if isinstance(c, float):
        try:
            return float(val) == c
        except (TypeError, ValueError):
            return False
    return str(val) == str(c)


def get_path(row: dict, col: str):
    """Support json paths like data->>key."""
    if "->" in col:
        parts = re.split(r"->>?", col)
        v = row.get(parts[0])
        for p in parts[1:]:
            if isinstance(v, str):
                try:
                    v = json.loads(v)
                except Exception:
                    return None
            v = (v or {}).get(p) if isinstance(v, dict) else None
        return v
    return row.get(col)


def eval_logic(row: dict, expr: str, is_and: bool) -> bool:
    """Evaluate the inside of or=(...) / and=(...)."""
    parts = split_top(expr)
    results = []
    for p in parts:
        p = p.strip()
        m = re.match(r"^(not\.)?(and|or)\((.*)\)$", p, re.S)
        if m:
            r = eval_logic(row, m.group(3), m.group(2) == "and")
            results.append(not r if m.group(1) else r)
            continue
        col, rest = p.split(".", 1)
        op, raw = rest.split(".", 1) if "." in rest else (rest, "")
        results.append(test_op(get_path(row, col), op, raw))
    return all(results) if is_and else any(results)


# ── Embedded resources (select=*,victims(name)) ──────────────────────────────

# (parent_table, embed_name) -> (local_col, foreign_table, foreign_col, many)
RELATIONS = {
    ("sos_reports", "victims"): ("user_id", "victims", "id", False),
    ("sos_reports", "responders"): ("assigned_responder_id", "responders", "id", False),
    ("sos_reports", "sos_status_events"): ("id", "sos_status_events", "sos_id", True),
    ("sos_reports", "sos_response_assignments"): ("id", "sos_response_assignments", "sos_id", True),
    ("sos_reports", "response_feedback"): ("id", "response_feedback", "sos_id", True),
    ("response_feedback", "sos_reports"): ("sos_id", "sos_reports", "id", False),
    ("sos_response_assignments", "sos_reports"): ("sos_id", "sos_reports", "id", False),
    ("sos_response_assignments", "responders"): ("assigned_responder_id", "responders", "id", False),
    ("sos_status_events", "sos_reports"): ("sos_id", "sos_reports", "id", False),
    ("evacuation_center_assessments", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_center_resources", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_occupancy_logs", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_capacity_forecasts", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_history", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_center_checkins", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_center_checkouts", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_center_occupancy_events", "evacuation_centers"): ("center_id", "evacuation_centers", "id", False),
    ("evacuation_centers", "evacuation_center_resources"): ("id", "evacuation_center_resources", "center_id", True),
    ("evacuation_centers", "evacuation_center_assessments"): ("id", "evacuation_center_assessments", "center_id", True),
}


def parse_select(sel: str):
    cols, embeds = [], []
    for part in split_top(sel or "*"):
        part = part.strip()
        m = re.match(r"^(?:(\w+):)?(\w+)(?:!\w+)?\((.*)\)$", part, re.S)
        if m:
            embeds.append((m.group(1) or m.group(2), m.group(2), m.group(3)))
        else:
            cols.append(part.split("::")[0])
    return cols, embeds


class MockSupabase:
    def __init__(self, store: dict[str, list[dict]], users: dict[str, dict] | None = None):
        self.store = store
        self.users = users or {}
        self.current_user: dict | None = None
        self.base = supabase_url()
        self.host = urlsplit(self.base).netloc
        self.log: list[str] = []
        self.unknown_tables: set[str] = set()
        self._ids = itertools.count(100000)
        self.sockets = []
        self.login_fail = False

    # ── public helpers ───────────────────────────────────────────────────────
    def table(self, name: str) -> list[dict]:
        return self.store.setdefault(name, [])

    def insert(self, table: str, row: dict, broadcast: bool = True) -> dict:
        row = self._with_defaults(table, dict(row))
        self.table(table).insert(0, row)
        if broadcast:
            self.broadcast(table, "INSERT", row)
        return row

    def set_user(self, user: dict | None):
        self.current_user = user

    # ── install into a Playwright context ───────────────────────────────────
    def install(self, context):
        context.route(re.compile(re.escape(self.base) + r"/rest/v1/.*"), self._rest)
        context.route(re.compile(re.escape(self.base) + r"/auth/v1/.*"), self._auth)
        context.route(re.compile(re.escape(self.base) + r"/(storage|functions)/v1/.*"),
                      lambda r: r.fulfill(status=200, json={}))
        context.route(re.compile(re.escape(self.base) + r"/rest/v1/?$"), self._rest_root)
        # Local XAMPP fallback: not part of the screenshots, fail fast.
        context.route(re.compile(r"https?://[^/]+/SurvAIve%20PH%20v3/backend/.*"),
                      lambda r: r.abort("connectionrefused"))
        try:
            context.route_web_socket(re.compile(r"wss?://" + re.escape(self.host) + r"/realtime/.*"),
                                     self._ws)
        except AttributeError:
            pass

    # ── REST ─────────────────────────────────────────────────────────────────
    def _rest_root(self, route):
        route.fulfill(status=200, json={})

    def _rest(self, route):
        req = route.request
        try:
            status, body, headers = self.handle_rest(req.method, req.url, req.headers, req.post_data)
        except Exception as e:  # never break the page; log for debugging
            self.log.append(f"ERROR {req.method} {req.url}: {e!r}")
            status, body, headers = 200, [], {}
        if body is None:
            route.fulfill(status=status, headers=headers, body="")
        else:
            route.fulfill(status=status, headers={"Content-Type": "application/json", **headers},
                          body=json.dumps(body, default=str))

    def handle_rest(self, method, url, headers, post_data):
        parts = urlsplit(url)
        path = unquote(parts.path.split("/rest/v1/", 1)[1]).strip("/")
        params = parse_qsl(parts.query, keep_blank_values=True)
        accept = headers.get("accept", "")
        prefer = headers.get("prefer", "")
        single = "vnd.pgrst.object" in accept
        self.log.append(f"{method} {path}?{parts.query}")
        if method == "OPTIONS":
            return 200, None, {}

        if path.startswith("rpc/"):
            args = {}
            if post_data:
                try:
                    args = json.loads(post_data)
                except Exception:
                    args = {}
            for k, v in params:
                args.setdefault(k, v)
            res = self.rpc(path[4:], args)
            return 200, res, {}

        table = path
        if table not in self.store:
            self.unknown_tables.add(table)
        rows = self.table(table)
        select, filters, order, limit, offset, on_conflict = "*", [], None, None, 0, None
        for k, v in params:
            if k == "select":
                select = v
            elif k == "order":
                order = v
            elif k == "limit":
                limit = int(v)
            elif k == "offset":
                offset = int(v)
            elif k == "on_conflict":
                on_conflict = v
            elif k == "columns":
                pass
            else:
                filters.append((k, v))

        def match(r):
            for k, v in filters:
                if k in ("or", "and"):
                    if not eval_logic(r, v.strip()[1:-1], k == "and"):
                        return False
                elif k.startswith("not.") and k[4:] in ("or", "and"):
                    if eval_logic(r, v.strip()[1:-1], k[4:] == "and"):
                        return False
                else:
                    op, raw = v.split(".", 1) if "." in v else (v, "")
                    if not test_op(get_path(r, k), op, raw):
                        return False
            return True

        if method in ("GET", "HEAD"):
            res = [r for r in rows if match(r)]
            if order:
                for spec in reversed(split_top(order)):
                    bits = spec.split(".")
                    col = bits[0]
                    desc = "desc" in bits[1:]
                    nulls_first = "nullsfirst" in bits[1:]
                    present = [r for r in res if r.get(col) is not None]
                    missing = [r for r in res if r.get(col) is None]
                    present.sort(key=lambda r: (isinstance(r.get(col), str), r.get(col)), reverse=desc)
                    res = (missing + present) if nulls_first else (present + missing)
            total = len(res)
            rng = headers.get("range")
            if rng and "-" in rng:
                a, b = rng.split("-")
                offset, limit = int(a), int(b) - int(a) + 1
            res = res[offset: offset + limit] if limit is not None else res[offset:]
            out = [self._shape(table, r, select) for r in res]
            hdr = {}
            if "count=" in prefer or method == "HEAD":
                end = offset + len(out) - 1 if out else 0
                hdr["Content-Range"] = f"{offset}-{end}/{total}"
            else:
                hdr["Content-Range"] = f"{offset}-{offset + max(len(out) - 1, 0)}/*"
            if method == "HEAD" or "head=true" in prefer:
                return 200, None, hdr
            if single:
                if len(out) != 1:
                    return 406, {"code": "PGRST116", "message": "JSON object requested, multiple (or no) rows returned",
                                 "details": f"The result contains {len(out)} rows", "hint": None}, {}
                return 200, out[0], hdr
            return 200, out, hdr

        body = json.loads(post_data) if post_data else {}
        want_rep = "return=representation" in prefer

        if method == "POST":
            items = body if isinstance(body, list) else [body]
            created = []
            for item in items:
                existing = None
                if "merge-duplicates" in prefer or "ignore-duplicates" in prefer:
                    keys = (on_conflict or "id").split(",")
                    for r in rows:
                        if all(str(r.get(k)) == str(item.get(k)) for k in keys if k in item) and \
                                any(k in item for k in keys):
                            existing = r
                            break
                if existing is not None:
                    if "merge-duplicates" in prefer:
                        existing.update(item)
                        self.broadcast(table, "UPDATE", existing)
                    created.append(existing)
                else:
                    created.append(self.insert(table, item))
            out = [self._shape(table, r, select) for r in created]
            if not want_rep:
                return 201, None, {}
            return 201, (out[0] if single and out else out), {}

        if method == "PATCH":
            changed = []
            for r in rows:
                if match(r):
                    r.update(body)
                    changed.append(r)
                    self.broadcast(table, "UPDATE", r)
            out = [self._shape(table, r, select) for r in changed]
            if not want_rep:
                return 204, None, {}
            if single:
                return (200, out[0], {}) if out else (406, {"code": "PGRST116", "message": "no rows"}, {})
            return 200, out, {}

        if method == "DELETE":
            keep, gone = [], []
            for r in rows:
                (gone if match(r) else keep).append(r)
            rows[:] = keep
            for r in gone:
                self.broadcast(table, "DELETE", r)
            if not want_rep:
                return 204, None, {}
            return 200, [self._shape(table, r, select) for r in gone], {}

        return 200, [], {}

    def _shape(self, table, row, select):
        cols, embeds = parse_select(select)
        out = dict(row) if ("*" in cols or not cols) else {c: row.get(c) for c in cols}
        if "*" in cols:
            out = dict(row)
        for alias, name, inner in embeds:
            rel = RELATIONS.get((table, name))
            if not rel:
                out[alias] = None
                continue
            local, ftable, fcol, many = rel
            matches = [r for r in self.table(ftable) if str(r.get(fcol)) == str(row.get(local))]
            shaped = [self._shape(ftable, m, inner) for m in matches]
            out[alias] = shaped if many else (shaped[0] if shaped else None)
        return copy.deepcopy(out)

    def _with_defaults(self, table, row):
        if "id" not in row or row["id"] in (None, ""):
            uuid_tables = {"sos_response_assignments", "sos_status_events", "response_feedback", "profiles"}
            row["id"] = str(uuid.uuid4()) if table in uuid_tables else next(self._ids)
        row.setdefault("created_at", iso_now())
        if table == "sos_reports":
            defaults = dict(rescue_status="pending", dismissed=False, flagged=False, removed_from_view=False,
                            is_verified=False, trust_score="LOW", ai_priority_score=50, people_count=1,
                            victim_age_group="adult", special_conditions="", source_channel="internet",
                            ai_review_status="unreviewed", confirmed_by_name=None, confirmed_at=None,
                            assigned_responder_id=None, field_notes=None, municipality=None)
            for k, v in defaults.items():
                row.setdefault(k, v)
        if table == "sos_status_events":
            row.setdefault("source", "online")
        if table == "response_feedback":
            row.setdefault("moderation_status", "visible")
        return row

    # ── RPC ──────────────────────────────────────────────────────────────────
    def rpc(self, name, args):
        sos = self.table("sos_reports")
        if name == "get_victim_sos_reports":
            vid = str(args.get("p_victim_id"))
            victim = next((v for v in self.table("victims") if v.get("victim_id") == vid), None)
            return [copy.deepcopy(r) for r in sos
                    if r.get("victim_device_id") == vid or (victim and r.get("user_id") == victim["id"])]
        if name == "update_sos_by_id":
            sid = args.get("p_id") or args.get("p_sos_id") or args.get("sos_id")
            upd = {k[2:]: v for k, v in args.items() if k.startswith("p_") and k not in ("p_id", "p_sos_id")}
            upd = {k: v for k, v in upd.items() if v is not None}
            for r in sos:
                if str(r["id"]) == str(sid):
                    r.update(upd)
                    self.broadcast("sos_reports", "UPDATE", r)
                    return [copy.deepcopy(r)]
            return []
        if name == "update_victim_safety_status":
            return {"ok": True}
        if name == "get_responder_location_for_sos":
            sid = args.get("p_sos_id")
            r = next((x for x in sos if str(x["id"]) == str(sid)), None)
            rid = r and r.get("assigned_responder_id")
            resp = next((x for x in self.table("responders") if x["id"] == rid), None)
            if not resp:
                return []
            return [{"lat": resp.get("lat"), "lng": resp.get("lng"), "last_seen_at": resp.get("last_seen_at"),
                     "name": resp.get("name"), "unit_name": resp.get("unit_name"), "responder_id": resp["id"],
                     "id": resp["id"], "team_id": resp.get("team_id"), "contact_number": resp.get("contact_number")}]
        if name in ("update_staff_password", "update_responder_location"):
            return True
        if name == "get_sos_with_priority":
            return copy.deepcopy(sos)
        if name == "get_evacuee_summary":
            cid = int(args.get("p_center_id", 0))
            regs = [r for r in self.table("evacuee_registrations") if r.get("center_id") == cid]
            checked_in = [r for r in regs if r.get("status") == "checked_in"]
            checked_out = [r for r in regs if r.get("status") == "checked_out"]
            today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            arrivals_today = sum(1 for r in regs if r.get("arrival_date", "")[:10] == today)
            departures_today = sum(1 for r in checked_out if r.get("departure_date", today)[:10] == today)
            needs_medical = sum(1 for r in checked_in if r.get("needs_medical"))
            return {
                "total_registered": len(regs),
                "total_checked_in": len(checked_in),
                "total_checked_out": len(checked_out),
                "arrivals_today": arrivals_today,
                "departures_today": departures_today,
                "needs_food": sum(1 for r in checked_in if r.get("needs_food")),
                "needs_water": sum(1 for r in checked_in if r.get("needs_water")),
                "needs_medical": needs_medical,
                "needs_psychosocial": sum(1 for r in checked_in if r.get("needs_psychosocial")),
                "needs_clothing": sum(1 for r in checked_in if r.get("needs_clothing")),
                "needs_bedding": sum(1 for r in checked_in if r.get("needs_bedding")),
                "needs_hygiene": sum(1 for r in checked_in if r.get("needs_hygiene")),
            }
        self.log.append(f"RPC? {name} {args}")
        return None

    # ── Auth ─────────────────────────────────────────────────────────────────
    def session_for(self, user):
        token = fake_jwt(user["id"], user["role"], user["user_metadata"])
        import time
        now = int(time.time())
        return {
            "access_token": token, "token_type": "bearer", "expires_in": 10 * 365 * 86400,
            "expires_at": now + 10 * 365 * 86400, "refresh_token": "mock-refresh",
            "user": self.auth_user(user),
        }

    def auth_user(self, user):
        return {
            "id": user["id"], "aud": "authenticated", "role": "authenticated",
            "email": user["user_metadata"].get("email", user["id"] + "@survaive.ph"),
            "app_metadata": {"provider": "email", "role": user["role"]},
            "user_metadata": user["user_metadata"], "created_at": "2026-06-01T00:00:00Z",
        }

    def _auth(self, route):
        req = route.request
        path = urlsplit(req.url).path.split("/auth/v1/", 1)[1]
        self.log.append(f"AUTH {req.method} {path}")
        if path.startswith("user"):
            if self.current_user:
                return route.fulfill(status=200, json=self.auth_user(self.current_user))
            return route.fulfill(status=401, json={"message": "not signed in", "code": 401})
        if path.startswith("token"):
            if self.login_fail or not self.current_user:
                return route.fulfill(status=400, json={"error": "invalid_grant",
                                                       "error_description": "Invalid login credentials",
                                                       "code": 400, "msg": "Invalid login credentials"})
            return route.fulfill(status=200, json=self.session_for(self.current_user))
        if path.startswith("logout"):
            return route.fulfill(status=204, body="")
        return route.fulfill(status=200, json={})

    # ── Realtime ─────────────────────────────────────────────────────────────
    def _ws(self, ws):
        self.sockets.append(ws)
        ws.channels = {}

        def on_message(msg):
            try:
                m = json.loads(msg)
            except Exception:
                return
            # supabase-js v2 may use the array serializer [join_ref, ref, topic, event, payload]
            arr = isinstance(m, list)
            ws.array_mode = arr
            if arr:
                join_ref, ref, topic, event, payload = m
            else:
                join_ref, ref, topic, event, payload = (m.get("join_ref"), m.get("ref"), m.get("topic"),
                                                         m.get("event"), m.get("payload"))
            reply_payload = {"status": "ok", "response": {}}
            if event == "phx_join":
                pcs = (payload or {}).get("config", {}).get("postgres_changes", []) or []
                bindings = []
                for i, pc in enumerate(pcs):
                    b = dict(pc)
                    b["id"] = 1000 + i
                    bindings.append(b)
                ws.channels[topic] = {"join_ref": join_ref, "bindings": bindings}
                reply_payload["response"] = {"postgres_changes": bindings}
            elif event == "phx_leave":
                ws.channels.pop(topic, None)
            reply = ([join_ref, ref, topic, "phx_reply", reply_payload] if arr else
                     {"topic": topic, "event": "phx_reply", "payload": reply_payload, "ref": ref,
                      "join_ref": join_ref})
            try:
                ws.send(json.dumps(reply))
            except Exception:
                pass

        ws.on_message(on_message)

    def broadcast(self, table, event_type, record):
        for ws in list(self.sockets):
            for topic, ch in list(getattr(ws, "channels", {}).items()):
                ids = [b["id"] for b in ch["bindings"]
                       if b.get("table") in (table, "*", None) and b.get("event") in (event_type, "*")]
                if not ids:
                    continue
                data = {"schema": "public", "table": table, "commit_timestamp": iso_now(),
                        "type": event_type, "columns": [], "errors": None,
                        "record": copy.deepcopy(record) if event_type != "DELETE" else {},
                        "old_record": copy.deepcopy(record) if event_type != "INSERT" else {}}
                payload = {"data": data, "ids": ids}
                if getattr(ws, "array_mode", False):
                    msg = [ch["join_ref"], None, topic, "postgres_changes", payload]
                else:
                    msg = {"topic": topic, "event": "postgres_changes", "payload": payload, "ref": None,
                           "join_ref": ch["join_ref"]}
                try:
                    ws.send(json.dumps(msg, default=str))
                except Exception:
                    pass
