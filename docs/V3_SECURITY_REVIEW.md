# SurvAIve PH v3 — Security Review

**Performed:** December 2026 · Phase 1 roadmap audit  
**Scope:** Frontend source, PHP backend, gitignored config files on disk, git history

---

## Summary

| Finding | Severity | Status |
|---|---|---|
| `JWT_SECRET` hardcoded in `database.php`, in git since first commit | Critical | **Open — rotate required** |
| `/dev` route (DevLogin) accessible in production builds | High | **Fixed** — gated to `import.meta.env.DEV` in `router.jsx` |
| `SUPABASE_SERVICE_ROLE_KEY` on disk (bypasses all RLS) | High | **Correctly gitignored** — verify it's not in Vercel env vars |
| `PHILSMS_API_TOKEN` + `PHILSMS_WEBHOOK_SECRET` on disk | High | **Correctly gitignored** — verify hosting environment protection |
| `dev-admin` sentinel token in PHP middleware | Medium | **Acceptable** — localhost only; document and monitor |
| CORS wildcard `*` on PHP backend | Medium | **Open** — tighten before public deployment |
| `syncLocalStaffToCloud()` uses contact number as initial password | Medium | **Open** — requires password-change-on-first-login enforcement |
| AI review pending queue uses `localStorage`, not IndexedDB | Low | **Open** — migrate to IndexedDB in Phase 2 |
| `Vercel OIDC tokens` in `.env.local` | Low | **Correctly gitignored** — Vercel-injected ephemeral tokens |
| No unit tests | Info | **Open** — Phase 6 work |

---

## Finding Details

### 1. JWT_SECRET in git history (Critical — Open)

**File:** `backend/config/database.php:6` (now gitignored — value redacted from this document)  
**In git since:** First commit (c391e82, July 2026). Permanently in git history.

**Risk:** Anyone with read access to the repository can forge PHP JWT tokens for any user/role.

**Remediation steps:**
1. `database.php` has been added to `.gitignore` — no future commits will include it.
2. `backend/config/database.example.php` created as a safe template.
3. **Manual action required:** Rotate the JWT secret on the deployed PHP server. Generate a new secret (minimum 32 random characters) and update `database.php` on the server. All existing PHP-issued JWTs will be invalidated — users on Android LAN/offline builds will need to re-authenticate once.
4. Consider: since the app is migrating to Supabase-only auth, evaluate whether the PHP JWT stack is still needed at all. If not, retiring it eliminates this risk class entirely.

### 2. DevLogin `/dev` route (High — Fixed)

**File:** `frontend/src/router.jsx:75`  
**Before:** `{ path: '/dev', element: <DevLogin /> }` — accessible at `/#/dev` in all builds.  
**After:** Wrapped in `import.meta.env.DEV` guard — Vite tree-shakes this route out of production builds.

`DevLogin.jsx` also has a header comment warning that it must never be deployed.

### 3. SUPABASE_SERVICE_ROLE_KEY on disk (High — Gitignored)

**File:** `backend/config/supabase.php` (gitignored — value redacted from this document)  
**Risk:** Service role key bypasses all Supabase RLS policies. If the PHP backend is compromised, the attacker has unrestricted database access.

**Recommendations:**
- Never add this key to Vercel environment variables or any frontend build.
- Rotate this key if the PHP server is ever exposed publicly.
- Migrate PHP backend logic to Supabase Edge Functions (which use service role keys server-side safely) to reduce the surface area.

### 4. PhilSMS credentials on disk (High — Gitignored)

**File:** `backend/config/sms.php` (gitignored — values redacted from this document)  
**Risk:** Credential exposure allows unauthorized SMS sending (cost) and webhook spoofing (fake SOS triggers).

**Recommendations:**
- Rotate both values if the XAMPP server is ever network-accessible.
- Ensure `backend/config/` directory is not served by Apache (`.htaccess` deny).

### 5. `dev-admin` PHP middleware token (Medium — Acceptable for LAN)

**File:** `backend/middleware/auth.php:38-42`

```php
$fromLocal = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
if ($token === 'dev-admin' && $fromLocal) {
    return ['id' => 1, 'role' => $firstRole, 'name' => 'Dev Admin'];
}
```

Restricted to localhost only. Not exploitable remotely. Acceptable for local development.  
**Action:** Add a comment noting this must be removed before any public server deployment.

### 6. CORS wildcard on PHP backend (Medium — Open)

**File:** `backend/middleware/cors.php:4`  
`header('Access-Control-Allow-Origin: *');`

Acceptable for local LAN development. For any internet-facing deployment, restrict to the application origin.

### 7. Contact number as initial password (Medium — Open)

**File:** `frontend/src/lib/api.js` (~line 1349, `syncLocalStaffToCloud()`)

Staff accounts synced from local PHP to Supabase use the contact number as an initial password. This is a weak default credential pattern.

**Recommendation:** Enforce a password change on first cloud login for any account synced this way. Flag such accounts with a `requires_password_change` field.

### 8. AI review queue in localStorage (Low — Open)

**File:** `frontend/src/lib/offlineQueue.js:121-150` (`drainPendingReviews()`)

The AI human-review queue stores pending updates in `localStorage` as a JSON array. Unlike the SOS queue (IndexedDB), this does not survive in all browser/app scenarios (private mode, storage quota), has no retry counting, and no structured error state.

**Recommendation (Phase 2):** Migrate pending AI review updates to `sos_queue` or a separate IndexedDB store with the same retry/idempotency guarantees as SOS submissions.

---

## Supabase RLS Audit (Requires External Access)

The `supabase/migrations/` directory does not exist in the repository. Schema is managed via
`database/supabase_schema.sql`. The roadmap flags a legacy anonymous SOS UPDATE policy
with unrestricted conditions.

**Manual action required:** Log in to the Supabase dashboard and audit:
- `sos_reports` — all RLS policies (SELECT, INSERT, UPDATE, DELETE)
- `victims` — victim ownership scoping
- `responders`, `admins`, `response_agencies` — role-scoped access
- `evacuation_center_checkins` — check-in/check-out operations

For each table, verify: no anonymous UPDATE policies without row ownership conditions.

---

## Items Correctly Handled

- Supabase anon key: exposed via `VITE_SUPABASE_ANON_KEY` (intentionally client-side per Supabase design; RLS must enforce row-level authorization)
- No API keys hardcoded in `frontend/src/` — all use `import.meta.env.VITE_*`
- `sms.php` and `supabase.php` correctly gitignored since early commits
- IndexedDB SOS queue has proper idempotency keys and 409-as-success handling
