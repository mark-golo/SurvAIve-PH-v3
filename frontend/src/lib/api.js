// Supabase compatibility wrapper — maps old PHP URL patterns to Supabase calls
import { supabase, signupClient } from './supabase'
import { hashPIN, createOfflineToken, storeStaffOfflineCredentials, verifyStaffOffline } from './deviceAuth'
import { getNetworkOnline } from './capacitor'
import { classifyIncident } from './ai/emergencyIntelligence'
import { db } from './db'

const AI_RULES_VERSION = '1.0'

// ── Incident status transition graph ──────────────────────────────────────────
// Enforced client-side (disable buttons) and server-side (PHP 422 response).
// Admin-only escalations (e.g. re-opening) are out of scope for responder clients.
export const VALID_TRANSITIONS = {
  pending:      ['acknowledged'],
  acknowledged: ['en_route'],
  en_route:     ['on_scene', 'cannot_reach'],
  on_scene:     ['rescued', 'cannot_reach'],
  rescued:      [],
  cannot_reach: [],
}

/** Returns true if transitioning from currentStatus → nextStatus is a valid move. */
export function canTransition(currentStatus, nextStatus) {
  return (VALID_TRANSITIONS[currentStatus] ?? []).includes(nextStatus)
}

// ── Local PHP backend (XAMPP) ── used in offline / Wi-Fi hotspot mode ─────────
//
// Problem in Capacitor WebView:
//   window.location.hostname returns 'localhost' because assets are served from
//   capacitor://localhost — not the actual machine running XAMPP.  So the old
//   `${hostname}/SurvAIve PH v3/...` URL resolves to the device itself, not the
//   admin's XAMPP server on the local Wi-Fi hotspot.
//
// Fix:
//   Cache the XAMPP host from Capacitor Preferences (set by the user in Settings).
//   Default: 192.168.43.1 — the standard Android hotspot gateway IP, which is
//   typically the address of the admin device running XAMPP.
//
// The user can override this default in VictimSettings / ResponderSettings.

let _cachedXamppHost = null  // null = not yet initialised

/** Detect a safe default: use window hostname except when inside a Capacitor WebView */
function getDefaultXamppHost() {
  const { hostname } = window.location
  // In a Capacitor WebView hostname is 'localhost' — fall back to hotspot default
  if (hostname === 'localhost' && window.Capacitor?.isNativePlatform?.()) {
    return '192.168.43.1'
  }
  // On a production/Vercel host XAMPP is never reachable. Always return 'localhost'
  // so localPhpUrl builds http://localhost/... — browsers treat localhost as a
  // "potentially trustworthy" origin so this avoids Mixed Content blocks; the
  // fetch simply fails with a network error, caught by .catch(() => {}) callers.
  return 'localhost'
}

/**
 * Load the persisted XAMPP host from Capacitor Preferences (async, called once
 * at module load time). Capacitor Preferences is backed by Android SharedPreferences
 * so it survives app restarts.
 */
async function initXamppHost() {
  try {
    const { Preferences } = await import('@capacitor/preferences')
    const { value } = await Preferences.get({ key: 'survAIve-xampp-host' })
    _cachedXamppHost = value || getDefaultXamppHost()
  } catch {
    // Capacitor Preferences not available (web build) — use window hostname
    _cachedXamppHost = getDefaultXamppHost()
  }
}

/**
 * Override the XAMPP host at runtime. Called from VictimSettings and
 * ResponderSettings after the user saves a new IP address.
 *
 * @param {string} host e.g. '192.168.43.1' or '192.168.1.10'
 */
export function setXamppHost(host) {
  _cachedXamppHost = host
}

// Kick off initialisation immediately — subsequent calls to localPhpUrl() will
// use the cached value (synchronous) after the first async resolution.
initXamppHost()

function localPhpUrl(path) {
  const host = _cachedXamppHost || getDefaultXamppHost()
  // Always use HTTP for the local XAMPP server (no TLS on LAN)
  return `http://${host}/SurvAIve%20PH%20v3/backend/api/router.php?path=${path}`
}

export async function localFetch(path, opts = {}, timeoutMs = 8000) {
  // Pass the local PHP JWT if available (stored after offline login)
  let token = null
  try {
    const stored = JSON.parse(localStorage.getItem('survAIve-auth') ?? '{}')
    token = stored?.state?.token ?? null
  } catch { /* ignore */ }

  // 8-second timeout: fail fast when XAMPP is not reachable so callers can
  // fall through to the Supabase fallback without waiting for the OS TCP timeout
  // (which can be 30–75 s on Android when the host IP is unreachable).
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(localPhpUrl(path), {
      ...opts,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers ?? {}),
      },
    })
    clearTimeout(timer)
    let json
    if (res.ok) {
      json = await res.json().catch(() => {
        throw new Error(`Server returned non-JSON response (${res.status})`)
      })
    } else {
      json = await res.json().catch(() => ({}))
    }
    if (!res.ok) {
      const msg = json.error ?? `Local request failed (${res.status})`
      throw Object.assign(new Error(msg), { error: msg, status: res.status })
    }
    return json
  } catch (err) {
    clearTimeout(timer)
    // TypeError "Failed to fetch" or AbortError from the 8-second timeout —
    // give callers an actionable message instead of a raw browser error.
    if (err.name === 'TypeError' || err.name === 'AbortError') {
      throw new Error(
        'Cannot reach the local server. ' +
        'This feature requires the XAMPP backend — connect to the local Wi-Fi network and ensure XAMPP is running.'
      )
    }
    throw err
  }
}

const TABLE = {
  evacuation_centers:              'evacuation_centers',
  evacuation_center_assessments:   'evacuation_center_assessments',
  evacuation_center_resources:     'evacuation_center_resources',
  evacuation_occupancy_logs:       'evacuation_occupancy_logs',
  evacuation_capacity_forecasts:   'evacuation_capacity_forecasts',
  evacuation_history:                    'evacuation_history',
  evacuation_center_checkins:            'evacuation_center_checkins',
  evacuation_center_checkouts:           'evacuation_center_checkouts',
  evacuation_center_occupancy_events:    'evacuation_center_occupancy_events',
  sos:                'sos_reports',
  victims:            'victims',
  constituents:       'victims',        // alias used by ConstituentRegistry
  responders:         'responders',
  admins:             'admins',
  agencies:           'response_agencies',
  superadmins:        'superadmins',
  escalations:            'escalations',
  camp_managers:          'camp_managers',
  evacuee_registrations:  'evacuee_registrations',
  victim_extended_profiles: 'victim_extended_profiles',
}

// Query params that map directly to column equality filters
const FILTER_COLS = new Set([
  'municipality', 'province', 'barangay', 'status',
  'rescue_status', 'is_verified', 'duty_status',
  'center_id', 'victim_id', 'evacuee_id', 'assigned_to',
  'agency_type',
])

function parsePath(rawPath) {
  const [p, qs] = rawPath.split('?')
  const parts = p.replace(/^\//, '').split('/')
  const resource = parts[0]
  const id = parts[1] ? decodeURIComponent(parts[1]) : null
  const table = TABLE[resource] ?? resource
  const params = new URLSearchParams(qs ?? '')
  return { resource, id, table, params }
}

// Unified heuristic priority score — matches PHP backend exactly
export function calcPriorityScore(body) {
  let score = 50
  const s = (body.status ?? '').toLowerCase()
  if      (s === 'trapped') score += 30
  else if (s === 'injured') score += 20
  else if (s === 'missing') score += 15
  else if (s === 'stranded') score += 10

  const n = Number(body.people_count) || 1
  if      (n >= 10) score += 25
  else if (n >= 5)  score += 15
  else if (n >= 2)  score += 5

  const age = body.victim_age_group ?? 'adult'
  if      (age === 'senior') score += 20
  else if (age === 'child')  score += 15

  const conds = Array.isArray(body.special_conditions) ? body.special_conditions.filter(Boolean)
    : typeof body.special_conditions === 'string' ? body.special_conditions.split(',').filter(Boolean)
    : []
  if (conds.includes('medical_emergency'))   score += 20
  if (conds.includes('fire'))                score += 15
  if (conds.includes('structural_collapse')) score += 10
  if (conds.includes('flooding'))            score += 10
  if (conds.includes('needs_evacuation'))    score += 15

  if (!body.is_verified) score -= 10

  return Math.min(score, 99)
}

// Normalize SOS row: add priority label (time-escalated) and human-readable time_ago
export function normalizeSos(r) {
  if (!r) return r
  const rawScore   = r.ai_priority_score ?? 50
  const minutesAgo = r.minutes_ago != null
    ? Number(r.minutes_ago)
    : r.created_at
      ? Math.round((Date.now() - new Date(r.created_at).getTime()) / 60000)
      : 0
  const timeBonus = minutesAgo >= 240 ? 20
                  : minutesAgo >= 120 ? 15
                  : minutesAgo >= 60  ? 10
                  : minutesAgo >= 30  ? 5
                  : 0
  const displayScore = Math.min(rawScore + timeBonus, 99)
  const priority = displayScore >= 80 ? 'CRITICAL'
                 : displayScore >= 60 ? 'HIGH'
                 : displayScore >= 40 ? 'MODERATE'
                 : 'LOW'
  let time_ago = ''
  if (r.created_at) {
    const mins = minutesAgo
    time_ago = mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : `${Math.round(mins / 60)}h ago`
  }
  // victims join comes back as r.victims.name when using select('*, victims(name,...)')
  const joinedName    = r.victims?.name ?? null
  const joinedContact = r.victims?.contact_number ?? null
  return {
    ...r,
    // Supabase RPC returns `created_at`; MySQL offline path returns `timestamp`.
    // isToday() in CommandCenter filters on `r.timestamp` — unify both sources here.
    timestamp:      r.timestamp ?? r.created_at,
    name:           r.name ?? joinedName,
    contact_number: r.contact_number ?? joinedContact,
    // Derive 'acknowledged' when confirmed_by_name is set without confirmed_at.
    // Supabase rescue_status stays 'pending' (CHECK constraint bypass); MySQL has real value.
    rescue_status: (r.rescue_status === 'pending' && r.confirmed_by_name && !r.confirmed_at)
      ? 'acknowledged'
      : r.rescue_status,
    priority,
    displayScore,
    time_ago,
    source_channel: r.source_channel ?? 'internet',
    victims: undefined,
  }
}

function throwErr(msg, status = 400) {
  const e = Object.assign(new Error(msg), { error: msg, status })
  throw e
}

function sbThrow(error) {
  throwErr(error?.message ?? 'Database error')
}

// Read auth role/scope from localStorage without importing the Zustand store
function _getAuthState() {
  try {
    const stored = JSON.parse(localStorage.getItem('survAIve-auth') ?? '{}')
    return stored?.state ?? {}
  } catch { return {} }
}

// ── PHP-only resources — always routed to localFetch, never to Supabase ───────
// All camp manager tables have been migrated to Supabase; this set is now empty.
const PHP_ONLY_RESOURCES = new Set([])

// ── GET ────────────────────────────────────────────────────────────────────────
async function get(path) {
  const rawPath = path.replace(/^\//, '')

  // ── Victim-scoped SOS list ────────────────────────────────────────────────
  // parsePath('sos/mine') returns {resource:'sos', id:'mine'} which would query
  // Supabase for sos_reports.id = 'mine', find nothing, and silently return [].
  // Intercept here before parsePath runs.
  if (rawPath === 'sos/mine') {
    const authState = _getAuthState()
    const victimId  = authState.user?.victim_id ?? null
    if (getNetworkOnline() && victimId) {
      let supaRows = null

      // 1. Try SECURITY DEFINER RPC — only trust result when it returns rows
      //    (the RPC filters by victim_device_id which may not match the integer victimId)
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_victim_sos_reports', { p_victim_id: victimId })
      if (!rpcErr && rpcData?.length) supaRows = rpcData.map(normalizeSos)

      // 2. Direct query by user_id — runs if RPC failed OR returned empty rows.
      //    Uses the integer victims.id; only viable when the victim authenticated via
      //    the email/password path (which sets authState.user.id to the integer row id).
      if (!supaRows?.length && authState.user?.id) {
        const { data: directData, error: directErr } = await supabase
          .from('sos_reports')
          .select('*')
          .eq('user_id', authState.user.id)
          .order('created_at', { ascending: false })
          .limit(100)
        if (!directErr && directData?.length) supaRows = directData.map(normalizeSos)
      }

      if (supaRows?.length) {
        // Merge PHP/MySQL data: PHP rescue_status overrides stale Supabase when Strategy 3
        // fallback wrote the status update to MySQL but Supabase wasn't yet updated.
        // Use a 1 s timeout — this is best-effort; on Vercel XAMPP is unreachable.
        try {
          const phpRows = await localFetch('sos/mine', {}, 1000)
          if (Array.isArray(phpRows) && phpRows.length) {
            // Keyed by sos_dedup_id — MySQL and Supabase use independent integer sequences,
            // so bare integer id cannot be used for cross-store dedup or status lookup.
            const phpMap = new Map(
              phpRows.filter(r => r.sos_dedup_id).map(r => [r.sos_dedup_id, r])
            )
            const sbDedupeIds = new Set(supaRows.map(r => r.sos_dedup_id).filter(Boolean))
            supaRows = supaRows.map(r => {
              const ph = r.sos_dedup_id ? phpMap.get(r.sos_dedup_id) : null
              if (ph && ph.rescue_status && ph.rescue_status !== 'pending' && ph.rescue_status !== r.rescue_status) {
                return { ...r, rescue_status: ph.rescue_status, confirmed_at: ph.confirmed_at ?? r.confirmed_at }
              }
              return r
            })
            // Append rows that exist only in MySQL (not yet synced to Supabase)
            const phpOnly = phpRows
              .filter(r => !r.sos_dedup_id || !sbDedupeIds.has(r.sos_dedup_id))
              .map(normalizeSos)
            if (phpOnly.length) supaRows = [...supaRows, ...phpOnly]
          }
        } catch { /* PHP unreachable (e.g. Vercel) — use Supabase data as-is */ }
        return supaRows
      }
      // Both Supabase paths failed — fall through to PHP/MySQL
    }
    // Offline, no victimId, or both Supabase paths failed → PHP mine.php → MySQL
    try {
      const rows = await localFetch('sos/mine')
      return (Array.isArray(rows) ? rows : []).map(normalizeSos)
    } catch {
      return []
    }
  }

  const { resource, id, table, params } = parsePath(path)

  // PHP-only resources bypass Supabase entirely
  if (PHP_ONLY_RESOURCES.has(resource)) {
    const qs = params.toString()
    const pathStr = id ? `${resource}/${id}` : `${resource}${qs ? '?' + qs : ''}`
    const rows = await localFetch(pathStr)
    return Array.isArray(rows) ? rows : (rows ? [rows] : [])
  }

  // ── Evacuee registrations summary (aggregate via Supabase RPC) ──────────────
  if (resource === 'evacuee_registrations' && params.get('summary') === '1') {
    const centerId = params.get('center_id')
    if (!centerId) throwErr('center_id required for summary', 400)
    const { data: summaryData, error: summaryErr } = await supabase.rpc('get_evacuee_summary', { p_center_id: Number(centerId) })
    if (summaryErr) sbThrow(summaryErr)
    return summaryData ?? {}
  }

  // Auto-inject service_type for response_agency role on every SOS fetch
  if (resource === 'sos' && !params.has('service_type')) {
    const authState = _getAuthState()
    if (authState.role === 'response_agency' && authState.scope?.agency_type) {
      params.set('service_type', authState.scope.agency_type)
    }
  }

  // ── Province reports — Supabase primary, XAMPP merge for hotspot-only rows ──
  if (resource === 'province_reports') {
    const prov = params.get('province')
    if (!prov) return []
    const { data, error } = await supabase
      .from('province_reports')
      .select('id, province, date, label, total, critical, rescued, reporting, saved_at')
      .eq('province', prov)
      .order('date', { ascending: false })
      .limit(90)
    if (error) sbThrow(error)
    try {
      const qs = params.toString()
      const mysqlRows = await localFetch(`province_reports${qs ? '?' + qs : ''}`)
      if (Array.isArray(mysqlRows) && mysqlRows.length) {
        const sbDates = new Set((data ?? []).map(r => r.date))
        const mysqlOnly = mysqlRows.filter(r => !sbDates.has(r.date))
        return [...(data ?? []), ...mysqlOnly]
      }
    } catch { /* XAMPP not running */ }
    return data ?? []
  }

  // ── Offline: route all reads to local XAMPP PHP backend ─────────────────────
  if (!getNetworkOnline() && resource === 'sos') {
    const qs = params.toString()
    const pathStr = id ? `sos/${id}` : `sos${qs ? '?' + qs : ''}`
    const rows = await localFetch(pathStr)
    return (Array.isArray(rows) ? rows : [rows]).map(normalizeSos)
  }

  if (!getNetworkOnline() && resource === 'evacuation_centers') {
    const qs = params.toString()
    const pathStr = id ? `evacuation_centers/${id}` : `evacuation_centers${qs ? '?' + qs : ''}`
    const rows = await localFetch(pathStr)
    return Array.isArray(rows) ? rows : (rows ? [rows] : [])
  }

  if (!getNetworkOnline() && resource === 'constituents') {
    const qs = params.toString()
    const pathStr = id ? `constituents/${id}` : `constituents${qs ? '?' + qs : ''}`
    const rows = await localFetch(pathStr)
    return (Array.isArray(rows) ? rows : (rows ? [rows] : [])).map(r => ({
      ...r,
      account_status: null, // profiles join not available offline
    }))
  }

  if (!getNetworkOnline() && (resource === 'responders' || resource === 'admins' || resource === 'superadmins')) {
    const qs = params.toString()
    const pathStr = id ? `${resource}/${id}` : `${resource}${qs ? '?' + qs : ''}`
    const rows = await localFetch(pathStr)
    return Array.isArray(rows) ? rows : (rows ? [rows] : [])
  }

  // ── SOS ──
  if (resource === 'sos') {
    const muni    = params.get('municipality') || null
    const prov    = params.get('province')     || null
    const svcType = params.get('service_type') || null

    if (id) {
      const { data, error } = await supabase
        .from('sos_reports')
        .select('*, victims(name, contact_number, vulnerabilities, household_count)')
        .eq('id', id)
        .single()
      if (error) sbThrow(error)
      return normalizeSos(data)
    }

    // Direct table SELECT — replaced the get_sos_with_priority RPC which is not
    // guaranteed to exist in every Supabase project deployment.
    // ai_priority_score is stored directly on the row at INSERT time so nothing is lost.
    let q = supabase
      .from('sos_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    q = q.eq('removed_from_view', false)
    if (muni)    q = q.or(`municipality.eq."${muni}",municipality.is.null`)
    if (prov)    q = q.or(`province.eq."${prov}",province.is.null`)
    if (svcType) q = q.contains('service_type', [svcType])
    // assigned_to=me: filter by the current responder's integer ID
    const assignedTo = params.get('assigned_to')
    if (assignedTo === 'me') {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        const contact = authUser?.user_metadata?.contact_number
        if (contact) {
          const { data: rdr } = await supabase
            .from('responders').select('id').eq('contact_number', contact).single()
          if (rdr?.id) q = q.eq('assigned_responder_id', rdr.id)
        }
      } catch { /* fall through without filter rather than crash */ }
    }
    const { data, error } = await q
    if (error) sbThrow(error)
    const sbRows = (data ?? []).map(normalizeSos)

    // Secondary source: MySQL via XAMPP (offline SOS submitted via local hotspot).
    // Fails silently when not on the hotspot or running on Vercel — that's expected.
    let mysqlRows = []
    try {
      const qs = params.toString()
      const raw = await localFetch(`sos${qs ? '?' + qs : ''}`)
      mysqlRows = (Array.isArray(raw) ? raw : []).map(normalizeSos)
    } catch { /* not on XAMPP network — ignore */ }

    // Merge: MySQL rows not already in Supabase, deduped by sos_dedup_id.
    // MySQL and Supabase use independent auto-increment sequences so bare integer id
    // cannot be used for dedup — the same integer may refer to different reports.
    const sbDedupeIds = new Set(sbRows.map(r => r.sos_dedup_id).filter(Boolean))
    return [
      ...sbRows,
      ...mysqlRows.filter(r => !r.sos_dedup_id || !sbDedupeIds.has(r.sos_dedup_id)),
    ]
  }

  // ── Constituents (victims enriched with account status from profiles) ──
  if (resource === 'constituents' && !id) {
    const qs = params.toString()

    // Primary source: Supabase (authoritative online store)
    let q = supabase.from('victims').select('*')
    for (const [key, val] of params.entries()) {
      if (FILTER_COLS.has(key)) q = q.eq(key, val)
    }
    const { data: sbVictims, error: ve } = await q
    if (ve) sbThrow(ve)

    const contacts = (sbVictims ?? []).map(v => v.contact_number).filter(Boolean)
    let profileMap = {}
    if (contacts.length) {
      const { data: profs } = await supabase
        .from('profiles').select('contact_number, status').eq('role', 'victim')
        .in('contact_number', contacts)
      for (const p of profs ?? []) profileMap[p.contact_number] = p.status
    }
    const supabaseRows = (sbVictims ?? []).map(v => ({ ...v, account_status: profileMap[v.contact_number] ?? null }))

    // Secondary source: local MySQL via PHP — catches victims registered via the PHP
    // backend (XAMPP / admin hotspot) who have not yet been mirrored to Supabase.
    let mysqlRows = []
    try {
      const raw = await localFetch(`constituents${qs ? '?' + qs : ''}`)
      mysqlRows = (Array.isArray(raw) ? raw : (raw ? [raw] : [])).map(r => ({ ...r, account_status: null }))
    } catch { /* XAMPP not running — use Supabase-only results */ }

    // Merge: Supabase rows first (authoritative), then MySQL-only rows (dedup by contact_number)
    const seen = new Set(supabaseRows.map(v => v.contact_number).filter(Boolean))
    const mysqlOnly = mysqlRows.filter(v => !seen.has(v.contact_number))

    return [...supabaseRows, ...mysqlOnly]
  }

  // ── Single item (non-SOS) ──
  if (id) {
    const { data, error } = await supabase.from(table).select('*').eq('id', id).single()
    if (error) sbThrow(error)
    return data
  }

  // ── List with optional filters ──
  let q = supabase.from(table).select('*')
  for (const [key, val] of params.entries()) {
    if (FILTER_COLS.has(key)) q = q.eq(key, val)
  }
  const { data, error } = await q
  if (error) sbThrow(error)
  return data ?? []
}

// ── POST ───────────────────────────────────────────────────────────────────────
async function post(path, body = {}) {
  const { resource, table, params } = parsePath(path)

  // PHP-only resources bypass Supabase entirely
  if (PHP_ONLY_RESOURCES.has(resource)) {
    return localFetch(resource, { method: 'POST', body: JSON.stringify(body) })
  }

  // ── Province reports — Supabase primary, XAMPP mirror fire-and-forget ───────
  if (resource === 'province_reports') {
    const { province, date, label = '', total = 0, critical = 0, rescued = 0, reporting = 0 } = body
    const { error } = await supabase
      .from('province_reports')
      .upsert(
        { province, date, label, total, critical, rescued, reporting, saved_at: new Date().toISOString() },
        { onConflict: 'province,date' }
      )
    if (error) sbThrow(error)
    localFetch('province_reports', { method: 'POST', body: JSON.stringify(body) }).catch(() => {})
    return { ok: true }
  }

  // ── Auth endpoints ──
  if (resource === 'auth') {
    const action = path.replace(/\?.*/, '').split('/')[2]

    if (action === 'login') {
      // ── Offline login: authenticate against local XAMPP MySQL ──
      if (!getNetworkOnline()) {
        try {
          const data = await localFetch('auth/login', {
            method: 'POST',
            body: JSON.stringify({
              contact_number: body.contact_number,
              password:       body.password,
              role:           body.role,
            }),
          })
          return { token: data.token, user: { ...data.user, role: data.user.role } }
        } catch {
          // XAMPP unreachable — fall back to on-device PBKDF2 credential cache
          const user = await verifyStaffOffline(body.contact_number, body.password)
          if (user) {
            console.log('[api] offline staff login via cached credentials for', body.contact_number)
            return { token: createOfflineToken(user), user }
          }
          throw Object.assign(
            new Error('Login requires internet or the admin hotspot. Connect and try again.'),
            { status: 503 },
          )
        }
      }

      const email = body.role === 'victim'
        ? `${body.contact_number}@internal.survaive.ph`
        : `${body.contact_number}@survaive.ph`
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: body.password })
      if (error) throwErr('Invalid credentials. Check your contact number and password.', 401)

      // Try profiles table first
      const { data: profile } = await supabase
        .from('profiles').select('*').eq('id', data.user.id).maybeSingle()

      // Fall back to user_metadata in JWT (set by seed script or Fix A SQL)
      const meta = data.user.user_metadata ?? {}
      let userInfo = profile ?? (meta.role ? { id: data.user.id, ...meta } : null)

      if (!userInfo) throwErr('Account not fully set up. Contact your administrator.', 403)

      // Block inactive/deleted staff from logging in (all roles)
      const staffTableMap = {
        responder:       'responders',
        admin:           'admins',
        response_agency: 'response_agencies',
        superadmin:      'superadmins',
        victim:          'victims',
        camp_manager:    'camp_managers',
      }
      const staffTable = staffTableMap[userInfo.role]
      if (staffTable) {
        const { data: staffRow } = await supabase
          .from(staffTable).select('status').eq('contact_number', userInfo.contact_number).maybeSingle()
        if (!staffRow || staffRow.status === 'inactive') {
          await supabase.auth.signOut().catch(() => {})
          throwErr(
            !staffRow
              ? 'Account not found. Contact your administrator.'
              : 'Your account has been disabled. Contact your administrator.',
            403,
          )
        }
      }

      if (body.role && body.role !== 'victim' && userInfo.role !== body.role) {
        await supabase.auth.signOut().catch(() => {})
        throwErr('Invalid credentials. Please try again.', 401)
      }

      // Silently mirror credentials into local MySQL so offline login works
      // after the admin has logged in at least once while online.
      localFetch('sync?action=staff', {
        method: 'POST',
        body: JSON.stringify({
          role:           body.role,
          name:           userInfo.name ?? '',
          contact_number: body.contact_number,
          province:       userInfo.province       ?? null,
          municipality:   userInfo.municipality   ?? null,
          password:       body.password,
        }),
      }).catch(() => {}) // fire-and-forget — XAMPP may not be running

      // Cache PBKDF2 hash on-device so the offline fallback can verify without XAMPP
      storeStaffOfflineCredentials(body.contact_number, body.password, userInfo.role, userInfo).catch(() => {})

      // Backfill agency_type for response_agency accounts that predate the column
      if (userInfo.role === 'response_agency' && !userInfo.agency_type) {
        const { data: agRow } = await supabase
          .from('response_agencies')
          .select('agency_type')
          .eq('contact_number', userInfo.contact_number)
          .maybeSingle()
        if (agRow?.agency_type) {
          userInfo = { ...userInfo, agency_type: agRow.agency_type }
          Promise.resolve(supabase.from('profiles')
            .update({ agency_type: agRow.agency_type })
            .eq('id', data.user.id)).catch(() => {})
        }
      }

      return { token: data.session.access_token, user: userInfo }
    }

    if (action === 'otp') {
      if (body.action === 'send') {
        if (body.method === 'phone') {
          const digits = body.contact.replace(/\D/g, '')
          const phone = '+63' + (digits.startsWith('0') ? digits.slice(1) : digits)
          const { data: fnData, error: fnErr } = await supabase.functions.invoke('otp', {
            body: { action: 'send', phone },
          })
          if (fnErr) {
            let msg = 'Failed to send OTP via SMS'
            try { const b = await fnErr.context.json(); if (b?.error) msg = b.error } catch {}
            throwErr(msg)
          }
          if (fnData?.error) throwErr(fnData.error)
          return { message: 'OTP sent via SMS' }
        }
        // email method
        const { error } = await supabase.auth.signInWithOtp({
          email: body.email,
          options: { shouldCreateUser: true },
        })
        if (error) {
          const msg = error.message
            || (error.status === 429 ? 'Too many OTP requests. Please wait a few minutes and try again.' : null)
            || `Failed to send OTP (${error.status ?? 500}). Check your Supabase email settings.`
          throwErr(msg)
        }
        return { message: 'OTP sent to email' }
      }

      if (body.action === 'verify') {
        if (body.method === 'phone') {
          const digits = body.contact.replace(/\D/g, '')
          const phone  = '+63' + (digits.startsWith('0') ? digits.slice(1) : digits)
          const { data: fnData, error: fnErr } = await supabase.functions.invoke('otp', {
            body: { action: 'verify', phone, otp: body.otp },
          })
          if (fnErr) {
            let msg = 'Invalid or expired OTP'
            try { const b = await fnErr.context.json(); if (b?.error) msg = b.error } catch {}
            throwErr(msg)
          }
          if (fnData?.error) throwErr(fnData.error)
          const { data, error } = await supabase.auth.verifyOtp({ token_hash: fnData.hashed_token, type: 'email' })
          if (error || !data?.session) throwErr('Authentication failed. Please try again.')
          const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).maybeSingle()
          if (profile) {
            if (profile.status === 'inactive') throwErr('Your account has been disabled. Contact your administrator.', 403)
            const { data: victim } = await supabase.from('victims').select('*')
              .eq('contact_number', body.contact.replace(/\D/g, '')).maybeSingle()
            return { existing_user: true, token: data.session.access_token, user: { ...profile, ...(victim ?? {}) } }
          }
          return { existing_user: false, token: data.session.access_token }
        }
        // email path
        const { data, error } = await supabase.auth.verifyOtp({ email: body.email, token: body.otp, type: 'email' })
        if (error) throwErr('Invalid or expired OTP')
        const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).maybeSingle()
        if (profile) {
          if (profile.status === 'inactive') throwErr('Your account has been disabled. Contact your administrator.', 403)
          return { existing_user: true, token: data.session.access_token, user: { ...profile } }
        }
        return { existing_user: false, token: data.session.access_token }
      }
    }

    // ── Device-bound victim registration (no OTP / Supabase Auth) ──────────────
    if (action === 'register') {
      // Shared victim data object used by both paths below
      const victimData = {
        victim_id:                      body.victim_id ?? null,
        name:                           body.name,
        contact_number:                 body.contact_number,
        province:                       body.province ?? null,
        municipality:                   body.municipality ?? null,
        barangay:                       body.barangay ?? null,
        sitio:                          body.sitio ?? null,
        household_count:                body.household_count ?? 1,
        vulnerabilities:                body.vulnerabilities ?? null,
        medical_conditions:             body.medical_conditions ?? null,
        emergency_contact_name:         body.emergency_contact_name ?? null,
        emergency_contact_number:       body.emergency_contact_number ?? null,
        emergency_contact_relationship: body.emergency_contact_relationship ?? null,
        pin_hash:                       body.pin_hash ?? null,
        device_key_hash:                body.device_key_hash ?? null,
        pin_salt:                       body.pin_salt ?? null,
        is_verified:                    true,
        trust_score:                    'HIGH',
      }

      // Supabase-first: insert victim row directly with the anon key.
      // Do NOT use .select() after insert — "staff read victims" SELECT policy blocks
      // anon from reading back the row, causing PostgREST to raise a false RLS error
      // even when the INSERT itself succeeds.
      const { error: ve } = await supabase
        .from('victims').insert(victimData)
      if (ve) sbThrow(ve)

      // Mirror to XAMPP (dev / Wi-Fi hotspot support) — fire-and-forget.
      // Silently fails in production when XAMPP is not running.
      localFetch('auth/register', { method: 'POST', body: JSON.stringify(body) }).catch(() => {})

      const user = {
        id:             null, // DB-generated id not readable by anon; not needed for offline token
        role:           'victim',
        name:           body.name,
        victim_id:      body.victim_id ?? null,
        contact_number: body.contact_number,
        municipality:   body.municipality,
        province:       body.province,
        barangay:       body.barangay,
        sitio:          body.sitio ?? null,
        emergency_contact_name:         body.emergency_contact_name ?? null,
        emergency_contact_number:       body.emergency_contact_number ?? null,
        emergency_contact_relationship: body.emergency_contact_relationship ?? null,
      }
      return { token: createOfflineToken(user), user }
    }

    // ── Device-bound victim login (Victim ID + PIN + device key) ─────────────
    if (action === 'victim-login') {
      // Offline: forward to local XAMPP only (cannot reach Supabase)
      if (!getNetworkOnline()) {
        return localFetch('auth/victim-login', { method: 'POST', body: JSON.stringify(body) })
      }

      // Online: Supabase-first — verify victim directly, no XAMPP timeout
      const { data: victim, error: qe } = await supabase
        .from('victims')
        .select('id, name, contact_number, province, municipality, barangay, sitio, emergency_contact_name, emergency_contact_number, emergency_contact_relationship, pin_hash, device_key_hash, pin_salt, status')
        .eq('victim_id', body.victim_id)
        .maybeSingle()
      if (qe) sbThrow(qe)
      if (!victim) throwErr('Invalid Victim ID or PIN', 401)
      if (victim.status === 'inactive') throwErr('Account is not active. Contact your local DRRM office.', 403)

      // Verify PIN via PBKDF2 (same hash stored in pin_hash)
      const computed = victim.pin_salt
        ? await hashPIN(body.pin, victim.pin_salt)
        : null
      const pinOk = computed && computed === victim.pin_hash
      if (!pinOk) throwErr('Invalid Victim ID or PIN', 401)

      // Verify device key
      if (victim.device_key_hash && victim.device_key_hash !== body.device_key_hash) {
        throwErr('Device not recognised. Please log in from your registered device.', 401)
      }

      const user = {
        id:             victim.id,
        role:           'victim',
        name:           victim.name,
        victim_id:      body.victim_id,
        contact_number: victim.contact_number,
        province:       victim.province,
        municipality:   victim.municipality,
        barangay:       victim.barangay,
        sitio:          victim.sitio ?? null,
        emergency_contact_name:         victim.emergency_contact_name ?? null,
        emergency_contact_number:       victim.emergency_contact_number ?? null,
        emergency_contact_relationship: victim.emergency_contact_relationship ?? null,
      }
      // Mirror to XAMPP (dev / hotspot sync) — fire-and-forget
      localFetch('auth/victim-login', { method: 'POST', body: JSON.stringify(body) })
        .then(phpRes => {
          if (phpRes?.user) {
            const m = phpRes.user
            Promise.resolve(supabase.from('victims').upsert({
              victim_id:                      m.victim_id                      ?? body.victim_id,
              name:                           m.name                           ?? null,
              contact_number:                 m.contact_number                 ?? null,
              province:                       m.province                       ?? null,
              municipality:                   m.municipality                   ?? null,
              barangay:                       m.barangay                       ?? null,
              sitio:                          m.sitio                          ?? null,
              emergency_contact_name:         m.emergency_contact_name         ?? null,
              emergency_contact_number:       m.emergency_contact_number       ?? null,
              emergency_contact_relationship: m.emergency_contact_relationship ?? null,
            }, { onConflict: 'victim_id' })).catch(() => {})
          }
        }).catch(() => {})
      return { token: createOfflineToken(user), user }
    }

    throwErr('Unknown auth action', 404)
  }

  // ── SOS submit ──
  if (resource === 'sos') {
    // Offline: POST directly to local XAMPP (victim on admin's Wi-Fi hotspot).
    // If XAMPP is also unreachable (no hotspot), throw a clean 'offline' error
    // so the caller's catch block can queue to IndexedDB without leaking raw network errors.
    if (!getNetworkOnline()) {
      try {
        return await localFetch('sos', { method: 'POST', body: JSON.stringify(body) })
      } catch {
        throw new Error('offline')
      }
    }

    // AI classification — runs fully offline, stored for traceability (blueprint §6.1)
    // try/catch ensures a classifier bug never blocks the SOS submission (blueprint §2.1)
    let score = 50
    let aiClassification = { primary: null, confidence: null }
    try {
      score = calcPriorityScore(body)
      aiClassification = classifyIncident(body.notes || '')
    } catch {}

    // Resolve device-auth victim_id → verified status + best-effort Supabase user_id
    // victim_id is only included in the payload for authenticated users (PIN-verified),
    // so its presence is sufficient proof of identity — don't gatekeep on Supabase row.
    let supabaseUserId = null
    let isVerified     = false
    let trustScore     = 'LOW'
    if (body.victim_id) {
      isVerified = true
      trustScore = 'HIGH'
      // Still try to resolve Supabase user_id so the JOIN in get_sos_with_priority works
      const { data: vRow } = await supabase
        .from('victims')
        .select('id')
        .eq('victim_id', body.victim_id)
        .maybeSingle()
      if (vRow?.id) supabaseUserId = vRow.id
    }

    // Victims log in via PIN (createOfflineToken = local JWT, NOT a Supabase session).
    // Without a session auth.uid() is null, which fails any RLS WITH CHECK (auth.uid() IS NOT NULL).
    // signInAnonymously() creates an authenticated Supabase anon user so auth.uid() is non-null.
    // If the Supabase Dashboard has anonymous sign-ins disabled, this 422s silently and we try anyway.
    const { data: _sess } = await supabase.auth.getSession()
    if (!_sess?.session) {
      await supabase.auth.signInAnonymously().catch(() => {})
    }

    // Core columns that exist in all SurvAIve PH Supabase deployments.
    const _corePayload = {
      user_id:             supabaseUserId,
      victim_device_id:    body.victim_id           ?? null,
      name:                body.name                ?? null,
      barangay:            body.barangay            || null,
      municipality:        body.municipality        || null,
      province:            body.province            || null,
      lat:                 body.lat                 ?? null,
      lng:                 body.lng                 ?? null,
      status:              body.status              ?? 'unknown',
      people_count:        Number(body.people_count) || 1,
      victim_age_group:    body.victim_age_group    ?? 'adult',
      special_conditions:  body.special_conditions  ?? '',
      notes:               body.notes               ?? null,
      rescue_status:       'pending',
      is_verified:         isVerified,
      trust_score:         trustScore,
      sos_dedup_id:        body.sos_dedup_id        ?? null,
      service_type:        Array.isArray(body.service_type)
                             ? body.service_type
                             : (body.service_type ? [body.service_type] : null),
    }
    // Extended payload adds AI + admin columns added after initial table creation.
    // PostgREST PGRST204 rejects the entire INSERT if any column is missing from the
    // schema cache, so we fall back to _corePayload if that happens.
    const _extPayload = {
      ..._corePayload,
      ai_priority_score:  score,
      ai_classification:  aiClassification.primary      ?? null,
      ai_confidence:      aiClassification.confidence != null
                            ? Math.round(aiClassification.confidence * 100) : null,
      ai_rules_version:   AI_RULES_VERSION,
      source_channel:     body.source === 'sms' ? 'sms' : 'internet',
      removed_from_view:  false,
    }

    let { error, status } = await supabase.from('sos_reports').insert(_extPayload)
    // If any column is missing from the Supabase schema cache, retry with core-only payload.
    if (error && (
      error.code === 'PGRST204' ||
      String(error.message).includes('schema cache') ||
      String(error.message).includes('Could not find')
    )) {
      console.warn('[SOS INSERT] schema fallback — retrying core-only:', error.message)
      ;({ error, status } = await supabase.from('sos_reports').insert(_corePayload))
    }
    // No .select() — anon victims cannot read back rows via RLS (avoids false RETURNING error).
    if (error) {
      console.error('[SOS INSERT] Supabase error:', error.code, error.message, error.details)
      // Keep the real HTTP status (0 = network failure, 409 = duplicate sos_dedup_id) so
      // drainOfflineQueue can tell "retry later" and "already saved" from a rejected report.
      throwErr(error.message ?? 'Database error', status)
    }
    // Best-effort: retrieve the integer ID for the "Track Response" link.
    // Works for OTP-authenticated victims (Supabase session present); returns null for anon.
    let newId = null
    if (body.sos_dedup_id) {
      try {
        const { data: idRow } = await supabase
          .from('sos_reports')
          .select('id')
          .eq('sos_dedup_id', body.sos_dedup_id)
          .maybeSingle()
        newId = idRow?.id ?? null
      } catch {}
    }
    // Dual-write to PHP/MySQL so admin's MySQL-based queries also see this SOS immediately.
    localFetch('sos', { method: 'POST', body: JSON.stringify({ ...body, ai_priority_score: score, ai_rules_version: AI_RULES_VERSION }) })
      .catch(() => {})
    return { ai_priority_score: score, id: newId }
  }

  // ── Responder creation: create Supabase Auth account + profiles row ──
  if (table === 'responders') {
    const { password, ...respData } = body
    if (!password) throwErr('Password is required to create a responder account.', 400)

    const email = `${respData.contact_number}@survaive.ph`
    const userMeta = {
      role: 'responder',
      name: respData.name,
      contact_number: respData.contact_number,
      province: respData.province,
      municipality: respData.municipality,
      barangay: respData.barangay,
    }

    const { data: authData, error: authError } = await signupClient.auth.signUp({
      email,
      password,
      options: { data: userMeta },
    })

    if (authError) {
      if (authError.message?.toLowerCase().includes('already')) {
        throwErr(`Contact number ${respData.contact_number} already has an account.`, 409)
      }
      throwErr(authError.message || 'Failed to create responder auth account.', 500)
    }

    const uid = authData.user?.id
    if (!uid) throwErr('Auth account created but no user ID returned.', 500)

    const { error: profileErr } = await supabase.from('profiles').upsert({
      id: uid, role: 'responder', name: respData.name,
      contact_number: respData.contact_number,
      province: respData.province, municipality: respData.municipality, barangay: respData.barangay,
      agency_type: respData.agency_type || null,
    })
    if (profileErr) throwErr(profileErr.message, 500)

    // Also persist to local MySQL so offline login works immediately
    localFetch('responders', {
      method: 'POST',
      body: JSON.stringify({ ...respData, password }),
    }).catch(() => {})

    const { data: respRow, error: respErr } = await supabase
      .from('responders').insert(respData).select().single()
    if (respErr) sbThrow(respErr)
    return respRow
  }

  // ── Response Agency creation: create Supabase Auth account + profiles row ──
  if (table === 'response_agencies') {
    const { password, ...agencyData } = body
    if (!password) throwErr('Password is required to create an agency account.', 400)

    const email = `${agencyData.contact_number}@survaive.ph`
    const userMeta = {
      role:           'response_agency',
      name:           agencyData.name,
      contact_number: agencyData.contact_number,
      agency_type:    agencyData.agency_type,
      province:       agencyData.province,
      municipality:   agencyData.municipality,
    }

    const { data: authData, error: authError } = await signupClient.auth.signUp({
      email,
      password,
      options: { data: userMeta },
    })

    if (authError) {
      if (authError.message?.toLowerCase().includes('already')) {
        throwErr(`Contact number ${agencyData.contact_number} already has an account.`, 409)
      }
      throwErr(authError.message || 'Failed to create agency auth account.', 500)
    }

    const uid = authData.user?.id
    if (!uid) throwErr('Auth account created but no user ID returned.', 500)

    const { error: profileErr } = await supabase.from('profiles').upsert({
      id: uid, role: 'response_agency', name: agencyData.name,
      contact_number: agencyData.contact_number,
      agency_type:    agencyData.agency_type,
      province:       agencyData.province,
      municipality:   agencyData.municipality,
    })
    if (profileErr) throwErr(profileErr.message, 500)

    // Also persist to local MySQL so offline login works
    localFetch('agencies', {
      method: 'POST',
      body: JSON.stringify({ ...agencyData, password }),
    }).catch(() => {})

    const { data: agencyRow, error: agencyErr } = await supabase
      .from('response_agencies').insert(agencyData).select().single()
    if (agencyErr) sbThrow(agencyErr)
    return agencyRow
  }

  // ── Admin creation: create Supabase Auth account + profiles row ──
  if (table === 'admins') {
    const { password, ...adminData } = body
    if (!password) throwErr('Password is required to create an admin account.', 400)

    const email = `${adminData.contact_number}@survaive.ph`
    const userMeta = {
      role: 'admin',
      name: adminData.name,
      contact_number: adminData.contact_number,
      province: adminData.province,
      municipality: adminData.municipality,
    }

    const { data: authData, error: authError } = await signupClient.auth.signUp({
      email,
      password,
      options: { data: userMeta },
    })

    if (authError) {
      if (authError.message?.toLowerCase().includes('already')) {
        throwErr(`Contact number ${adminData.contact_number} already has an account.`, 409)
      }
      throwErr(authError.message || 'Failed to create admin auth account.', 500)
    }

    const uid = authData.user?.id
    if (!uid) throwErr('Auth account created but no user ID returned.', 500)

    const { error: profileErr } = await supabase.from('profiles').upsert({
      id: uid, role: 'admin', name: adminData.name,
      contact_number: adminData.contact_number,
      province: adminData.province, municipality: adminData.municipality,
    })
    if (profileErr) throwErr(profileErr.message, 500)

    // Also persist to local MySQL so offline login works immediately
    localFetch('admins', {
      method: 'POST',
      body: JSON.stringify({ ...adminData, password }),
    }).catch(() => {})

    const { data: adminRow, error: adminErr } = await supabase
      .from('admins').insert(adminData).select().single()
    if (adminErr) {
      // Auth user was already created above — log it so the team can remove the orphaned account.
      Promise.resolve(supabase.from('activity_logs').insert({
        actor_role: 'admin',
        action: 'Failed admin creation — orphaned auth account',
        details: JSON.stringify({ email, uid, reason: adminErr.message }),
        created_at: new Date().toISOString(),
      })).catch(() => {})
      throwErr(
        `Account created but profile save failed — please remove the sign-in account for ${email}. Reason: ${adminErr.message}`,
        500,
      )
    }
    return adminRow
  }

  // ── Camp Manager creation: Supabase Auth + profiles + camp_managers table ──
  if (table === 'camp_managers') {
    const { password, center_ids, ...cmData } = body
    if (!password) throwErr('Password is required to create a camp manager account.', 400)

    const email = `${cmData.contact_number}@survaive.ph`
    const userMeta = {
      role: 'camp_manager', name: cmData.name,
      contact_number: cmData.contact_number,
      province: cmData.province ?? null, municipality: cmData.municipality ?? null,
    }

    const { data: authData, error: authError } = await signupClient.auth.signUp({
      email, password, options: { data: userMeta },
    })
    if (authError) {
      if (authError.message?.toLowerCase().includes('already'))
        throwErr(`Contact number ${cmData.contact_number} already has an account.`, 409)
      throwErr(authError.message || 'Failed to create camp manager account.', 500)
    }
    const uid = authData.user?.id
    if (!uid) throwErr('Auth account created but no user ID returned.', 500)

    await supabase.from('profiles').upsert({
      id: uid, role: 'camp_manager', name: cmData.name,
      contact_number: cmData.contact_number,
      province: cmData.province ?? null, municipality: cmData.municipality ?? null,
    })

    const { data: cmRow, error: cmErr } = await supabase
      .from('camp_managers')
      .insert({ id: uid, ...cmData, center_ids: Array.isArray(center_ids) ? center_ids : [] })
      .select().single()
    if (cmErr) throwErr(cmErr.message, 500)

    localFetch('camp_managers', {
      method: 'POST',
      body: JSON.stringify({ ...cmData, password, center_ids }),
    }).catch(() => {})

    return cmRow
  }

  // ── Checkins — Supabase insert + PHP occupancy transaction mirror ──────────
  // PHP handler runs a 3-step transaction (occupancy event + checkin + center
  // occupancy counter update) that the generic Supabase path skips.
  if (resource === 'evacuation_center_checkins') {
    const { password: _pw, ...insertData } = body
    const { data, error } = await supabase.from(table).insert(insertData).select().single()
    if (error) sbThrow(error)
    localFetch('evacuation_center_checkins', { method: 'POST', body: JSON.stringify(body) }).catch(() => {})
    return data
  }

  // ── Checkouts — Supabase insert + PHP occupancy transaction mirror ──────────
  // PHP handler runs a 4-step transaction (occupancy event + checkout + center
  // occupancy decrement + checkin status update) that the generic path skips.
  if (resource === 'evacuation_center_checkouts') {
    const { password: _pw, ...insertData } = body
    const { data, error } = await supabase.from(table).insert(insertData).select().single()
    if (error) sbThrow(error)
    localFetch('evacuation_center_checkouts', { method: 'POST', body: JSON.stringify(body) }).catch(() => {})
    return data
  }

  // ── Evacuee registrations — Supabase insert + PHP mirror ──────────────────
  // PHP handler inserts the row into MySQL (offline store) and also increments
  // evacuation_centers.current_occupancy by household_size; both are skipped
  // by the generic Supabase path.
  if (resource === 'evacuee_registrations') {
    const { password: _pw, ...insertData } = body
    const { data, error } = await supabase.from(table).insert(insertData).select().single()
    if (error) sbThrow(error)
    localFetch('evacuee_registrations', { method: 'POST', body: JSON.stringify(body) }).catch(() => {})
    return data
  }

  // ── Generic table insert (password field removed — Supabase Auth owns it) ──
  const { password: _pw, ...insertData } = body
  const { data, error } = await supabase.from(table).insert(insertData).select().single()
  if (error) sbThrow(error)
  return data
}

// ── PUT ────────────────────────────────────────────────────────────────────────
async function put(path, body = {}) {
  const { resource, id, table } = parsePath(path)

  // PHP-only resources bypass Supabase entirely
  if (PHP_ONLY_RESOURCES.has(resource)) {
    if (!id) throwErr('ID required for update')
    return localFetch(`${resource}/${id}`, { method: 'PUT', body: JSON.stringify(body) })
  }

  // PUT /responders (no ID) = update the currently-logged-in responder's own row
  if (resource === 'responders' && !id) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return {}
    const { data: profile } = await supabase
      .from('profiles').select('contact_number').eq('id', user.id).maybeSingle()
    if (!profile?.contact_number) return {}
    const { data, error } = await supabase
      .from('responders')
      .update(body)
      .eq('contact_number', profile.contact_number)
      .select()
      .maybeSingle()
    if (error) sbThrow(error)
    return data ?? {}
  }

  // ── Constituent update: strip account_active and sync it to profiles.status ──
  if (resource === 'constituents' && id) {
    const { account_active, password: _pw, ...updateData } = body
    const { data, error } = await supabase.from('victims').update(updateData).eq('id', id).select().single()
    if (error) sbThrow(error)
    if (typeof account_active === 'boolean' && data?.contact_number) {
      await supabase.from('profiles')
        .update({ status: account_active ? 'active' : 'inactive' })
        .eq('contact_number', data.contact_number).eq('role', 'victim')
    }
    return data
  }

  // ── SOS UPDATE ────────────────────────────────────────────────────────────────
  // Dual-write: Supabase direct + PHP/MySQL run in parallel. PHP/MySQL must always
  // be written because the victim's mine.php read path queries MySQL, not Supabase
  // (Supabase queries use victim_device_id UUID but auth state carries an integer
  // victim_id — type mismatch means they always fall through to PHP). If both
  // parallel writes fail, Supabase RPC is tried as a last resort.
  if (resource === 'sos' && id) {
    if (!getNetworkOnline()) {
      return await localFetch(`sos/${id}`, { method: 'PUT', body: JSON.stringify(body) })
    }
    const CARE_FIELDS = [
      'care_status', 'care_destination_type', 'care_destination_id',
      'care_destination_name', 'care_departure_at', 'care_arrival_at',
      'care_outcome', 'care_confirmed_by', 'care_confirmed_at', 'care_notes',
    ]
    const updatePayload = {}
    if (body.rescue_status !== undefined)         updatePayload.rescue_status = body.rescue_status
    if (body.confirmed_by_name !== undefined)     updatePayload.confirmed_by_name = body.confirmed_by_name
    if (body.confirmed_at !== undefined)          updatePayload.confirmed_at = body.confirmed_at
    if (body.notes !== undefined)                 updatePayload.notes = body.notes
    if (body.assigned_responder_id !== undefined) updatePayload.assigned_responder_id = body.assigned_responder_id
    if (typeof body.dismissed === 'boolean')           updatePayload.dismissed = body.dismissed
    if (typeof body.flagged === 'boolean')             updatePayload.flagged = body.flagged
    if (typeof body.removed_from_view === 'boolean')   updatePayload.removed_from_view = body.removed_from_view
    if (body.status !== undefined)                     updatePayload.status = body.status
    if (body.confirmed_by_role !== undefined)          updatePayload.confirmed_by_role = body.confirmed_by_role
    CARE_FIELDS.forEach(f => { if (body[f] !== undefined) updatePayload[f] = body[f] === '' ? null : body[f] })
    const supaPayload = { ...updatePayload }
    const [supaResult, phpResult] = await Promise.allSettled([
      supabase.from('sos_reports').update(supaPayload).eq('id', Number(id)).select('id'),
      localFetch(`sos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    ])
    const supaOk = supaResult.status === 'fulfilled' && !supaResult.value?.error
                  && (supaResult.value?.data?.length ?? 0) > 0
    const phpOk  = phpResult.status === 'fulfilled'
    if (supaOk || phpOk) return { id: Number(id) }
    // Both parallel writes failed — Supabase RPC as last resort
    const { data: oldRescueStatus, error: rpcErr } = await supabase.rpc('update_sos_by_id', {
      p_id:                     Number(id),
      p_rescue_status:          body.rescue_status           ?? null,
      p_confirmed_by_name:      body.confirmed_by_name       ?? null,
      p_confirmed_at:           body.confirmed_at            ?? null,
      p_notes:                  body.notes                   ?? null,
      p_assigned_responder_id:  body.assigned_responder_id   ?? null,
      p_dismissed:              typeof body.dismissed === 'boolean'           ? body.dismissed           : null,
      p_status:                 body.status                                   ?? null,
      p_confirmed_by_role:      body.confirmed_by_role                        ?? null,
      p_flagged:                typeof body.flagged === 'boolean'             ? body.flagged             : null,
      p_removed_from_view:      typeof body.removed_from_view === 'boolean'   ? body.removed_from_view   : null,
    })
    if (!rpcErr) return { id: Number(id), _old_rescue_status: oldRescueStatus ?? null }
    console.warn('[api.put] all strategies failed for SOS', id)
    return { id: Number(id), _offline: true }
  }

  if (!id) throwErr('ID required for update')

  // ── Camp Manager update: Supabase + optional Auth password change ──
  if (resource === 'camp_managers' && id) {
    const { password, center_ids, ...cmData } = body
    if (password) {
      await signupClient.auth.admin.updateUserById(id, { password })
        .then(r => { if (r.error) throwErr(r.error.message, 500) })
        .catch(e => throwErr(e.message, 500))
    }
    const updatePayload = { ...cmData, updated_at: new Date().toISOString() }
    if (center_ids !== undefined) updatePayload.center_ids = Array.isArray(center_ids) ? center_ids : []
    const { data, error } = await supabase
      .from('camp_managers').update(updatePayload).eq('id', id).select().single()
    if (error) sbThrow(error)
    return data
  }

  // ── Admin update: dual-write Supabase + PHP/MySQL (password hash lives in MySQL) ──
  if (resource === 'admins') {
    const { password, ...updateData } = body
    const { data, error } = await supabase
      .from('admins').update(updateData).eq('id', id).select().single()
    if (error) sbThrow(error)
    if (password && updateData.contact_number) {
      try { await supabase.rpc('update_staff_password', { p_contact_number: updateData.contact_number, p_password: password }) } catch {}
    }
    localFetch(`admins/${id}`, { method: 'PUT', body: JSON.stringify(body) }).catch(() => {})
    return data
  }

  // ── Agency update: Supabase + password RPC (agencies have no PHP item endpoint) ──
  if (resource === 'agencies') {
    const { password, ...updateData } = body
    const { data, error } = await supabase
      .from('response_agencies').update(updateData).eq('id', id).select().single()
    if (error) sbThrow(error)
    if (password && updateData.contact_number) {
      try { await supabase.rpc('update_staff_password', { p_contact_number: updateData.contact_number, p_password: password }) } catch {}
    }
    localFetch(`agencies/${id}`, { method: 'PUT', body: JSON.stringify(body) }).catch(() => {})
    return data
  }

  // ── Responder update by admin: Supabase + password RPC + PHP/MySQL ──
  if (resource === 'responders' && id) {
    const { password, ...updateData } = body
    const { data, error } = await supabase
      .from('responders').update(updateData).eq('id', id).select().single()
    if (error) sbThrow(error)
    if (password && updateData.contact_number) {
      try { await supabase.rpc('update_staff_password', { p_contact_number: updateData.contact_number, p_password: password }) } catch {}
    }
    // Keep profiles.agency_type in sync so the responder's login scope stays current
    if (updateData.agency_type !== undefined && updateData.contact_number) {
      Promise.resolve(supabase.from('profiles')
        .update({ agency_type: updateData.agency_type || null })
        .eq('contact_number', updateData.contact_number)).catch(() => {})
    }
    localFetch(`responders/${id}`, { method: 'PUT', body: JSON.stringify(body) }).catch(() => {})
    return data
  }

  const { password: _pw, ...updateData } = body
  const { data, error } = await supabase.from(table).update(updateData).eq('id', id).select().single()
  if (error) sbThrow(error)
  return data
}

// ── DELETE ─────────────────────────────────────────────────────────────────────
async function del(path) {
  const { resource, id, table } = parsePath(path)
  if (!id) throwErr('ID required for delete')

  // PHP-only resources bypass Supabase entirely
  if (PHP_ONLY_RESOURCES.has(resource)) {
    await localFetch(`${resource}/${id}`, { method: 'DELETE' })
    return {}
  }

  // Admin delete: dual-write Supabase + PHP/MySQL; also remove profiles row to block login
  if (resource === 'admins') {
    const { data: staffRow } = await supabase
      .from('admins').select('contact_number').eq('id', id).maybeSingle()
    const { error } = await supabase.from('admins').delete().eq('id', id)
    if (error) sbThrow(error)
    if (staffRow?.contact_number) {
      Promise.resolve(supabase.from('profiles').delete()
        .eq('contact_number', staffRow.contact_number)).catch(() => {})
    }
    localFetch(`admins/${id}`, { method: 'DELETE' }).catch(() => {})
    return {}
  }

  // Agency delete: remove from Supabase + profiles row + XAMPP MySQL
  if (resource === 'agencies') {
    const { data: staffRow } = await supabase
      .from('response_agencies').select('contact_number').eq('id', id).maybeSingle()
    const { error } = await supabase.from('response_agencies').delete().eq('id', id)
    if (error) sbThrow(error)
    if (staffRow?.contact_number) {
      Promise.resolve(supabase.from('profiles').delete()
        .eq('contact_number', staffRow.contact_number)).catch(() => {})
    }
    localFetch(`agencies/${id}`, { method: 'DELETE' }).catch(() => {})
    return {}
  }

  // Responder delete: dual-write Supabase + PHP/MySQL; also remove profiles row
  if (resource === 'responders') {
    const { data: staffRow } = await supabase
      .from('responders').select('contact_number').eq('id', id).maybeSingle()
    const { error } = await supabase.from('responders').delete().eq('id', id)
    if (error) sbThrow(error)
    if (staffRow?.contact_number) {
      Promise.resolve(supabase.from('profiles').delete()
        .eq('contact_number', staffRow.contact_number)).catch(() => {})
    }
    localFetch(`responders/${id}`, { method: 'DELETE' }).catch(() => {})
    return {}
  }

  // Constituent delete: remove victims row + profiles row (blocks login; auth user remains)
  if (resource === 'constituents') {
    const { data: victim } = await supabase
      .from('victims').select('contact_number').eq('id', id).maybeSingle()
    const { error } = await supabase.from('victims').delete().eq('id', id)
    if (error) sbThrow(error)
    if (victim?.contact_number) {
      await supabase.from('profiles').delete()
        .eq('contact_number', victim.contact_number).eq('role', 'victim')
    }
    return {}
  }

  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) sbThrow(error)
  return {}
}

// ── Audit logging ─────────────────────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function isUUID(v) { return typeof v === 'string' && UUID_RE.test(v) }

const ACTION_LABELS = {
  POST:   { sos_reports: 'Submitted SOS report', responders: 'Created responder', admins: 'Created admin account', agencies: 'Created agency account', evacuation_centers: 'Created evacuation center', evacuation_center_assessments: 'Added center assessment', evacuation_center_resources: 'Added center resource', evacuation_occupancy_logs: 'Logged occupancy update', evacuation_capacity_forecasts: 'Generated capacity forecast', evacuation_history: 'Recorded evacuation event', constituents: 'Registered constituent', province_reports: 'Submitted province report', escalations: 'Created escalation', erdi_assessment: 'ERDI delay assessment logged', policy_intelligence: 'Policy analysis loaded', ai_anomaly: 'Anomaly alert acknowledged' },
  PUT:    { sos_reports: 'Updated SOS report', responders: 'Updated responder record', admins: 'Updated admin account', agencies: 'Updated agency account', evacuation_centers: 'Updated evacuation center', evacuation_center_assessments: 'Updated center assessment', evacuation_center_resources: 'Updated center resource', evacuation_history: 'Updated evacuation event', constituents: 'Updated constituent', escalations: 'Acknowledged/updated escalation', superadmins: 'Updated superadmin', profiles: 'Updated profile', policy_intelligence: 'Updated policy recommendation status' },
  DELETE: { sos_reports: 'Deleted SOS report', responders: 'Deleted responder', admins: 'Deleted admin account', agencies: 'Deleted agency account', evacuation_centers: 'Deleted evacuation center', evacuation_center_assessments: 'Deleted center assessment', evacuation_center_resources: 'Deleted center resource', evacuation_history: 'Deleted evacuation event', constituents: 'Removed constituent', superadmins: 'Deleted superadmin' },
  LOGIN:  { auth: 'Staff logged in' },
  LOGOUT: { auth: 'Staff logged out' },
  SYNC:   { profiles: 'Synced staff to cloud' },
  GET:    { policy_kb_search: 'Policy KB search performed' },
}

export function logActivity(method, resource, table, id, extra = {}) {
  const { user, role } = _getAuthState()
  if (!user || !role || (role === 'victim' && resource !== 'erdi')) return
  const label = ACTION_LABELS[method]?.[table] ?? `${method} ${resource}`
  supabase.from('activity_logs').insert({
    actor_id:     isUUID(user.id) ? user.id : null,
    actor_role:   role,
    action:       label,
    target_table: table      ?? null,
    target_id:    id != null ? String(id) : null,
    details:      { actor_name: user.name ?? null, municipality: user.municipality ?? null, agency_type: user.agency_type ?? null, ...extra },
  }).then(() => {}).catch(() => {})
}

const api = {
  get,
  async post(path, body = {}) {
    const res = await post(path, body)
    const { resource, table } = parsePath(path)
    logActivity('POST', resource, table, res?.id)
    return res
  },
  async put(path, body = {}) {
    const res = await put(path, body)
    const { resource, id, table } = parsePath(path)
    const extra = {}
    if (resource === 'sos' && body.rescue_status) {
      if (res?._old_rescue_status) extra.old_rescue_status = res._old_rescue_status
      extra.new_rescue_status = body.rescue_status
      if (body.confirmed_by_name) extra.confirmed_by = body.confirmed_by_name
    }
    if (resource === 'sos' && body.dismissed) extra.dismissed = true
    if (resource === 'constituents' && body.account_active !== undefined) extra.account_active = body.account_active
    logActivity('PUT', resource, table, id, extra)
    return res
  },
  async delete(path) {
    const res = await del(path)
    const { resource, id, table } = parsePath(path)
    logActivity('DELETE', resource, table, id)
    return res
  },
}
export default api

// ── MySQL → Supabase staff sync ────────────────────────────────────────────────
// Reads all staff from the local PHP/MySQL backend and creates any that are
// missing from Supabase. Initial password is set to the contact number so the
// user can log in and change it. Already-existing accounts are skipped.
export async function syncLocalStaffToCloud() {
  const localStaff = await localFetch('staff')
  if (!Array.isArray(localStaff) || !localStaff.length) return { synced: 0, skipped: 0, error: null }

  const { data: existing } = await supabase.from('profiles').select('contact_number')
  const existingSet = new Set((existing ?? []).map(r => r.contact_number))

  let synced = 0, skipped = 0
  for (const s of localStaff) {
    if (existingSet.has(s.contact_number)) { skipped++; continue }
    const email    = `${s.contact_number}@survaive.ph`
    const password = s.contact_number
    const { data: authData, error: authErr } = await signupClient.auth.signUp({
      email, password,
      options: { data: { name: s.name, role: s.role, contact_number: s.contact_number } },
    })
    if (authErr || !authData?.user) continue
    await Promise.resolve(supabase.from('profiles').upsert({
      id:             authData.user.id,
      role:           s.role,
      name:           s.name,
      contact_number: s.contact_number,
      province:       s.province   ?? null,
      municipality:   s.municipality ?? null,
    })).catch(() => {})
    synced++
  }
  logActivity('SYNC', 'profiles', 'profiles', null, { synced_count: synced, skipped_count: skipped })
  return { synced, skipped, error: null }
}

// ── Victim Care Status Update ─────────────────────────────────────────────────
// Direct Supabase UPDATE + PHP/MySQL mirror for post-rescue care field changes.
// Care updates don't need the rescue_status transition validation — they operate
// on a separate care_status column.
export async function updateCare(sosId, fields) {
  const payload = {}
  const CARE_FIELDS = [
    'care_status', 'care_destination_type', 'care_destination_id',
    'care_destination_name', 'care_departure_at', 'care_arrival_at',
    'care_outcome', 'care_confirmed_by', 'care_confirmed_at', 'care_notes',
  ]
  CARE_FIELDS.forEach(f => { if (fields[f] !== undefined) payload[f] = fields[f] === '' ? null : fields[f] })
  if (!Object.keys(payload).length) return { id: sosId }

  if (getNetworkOnline()) {
    const { error } = await supabase.from('sos_reports').update(payload).eq('id', sosId)
    if (error) throwErr(error.message ?? 'Care update failed')
  }
  // Mirror to XAMPP (offline / hotspot) — fire-and-forget
  localFetch(`sos/${sosId}`, { method: 'PUT', body: JSON.stringify(payload) }).catch(() => {})
  logActivity('PUT', 'sos', 'sos_reports', sosId, { care_status: payload.care_status })
  return { id: sosId }
}

// ── AI Human Review — blueprint §3.6, §3.8, §6.1 ─────────────────────────────
// Updates the AI review status for an SOS report.
// Online: writes directly to Supabase.
// Offline: queues in IndexedDB via db.queueAIReview(); drainPendingReviews() syncs on reconnect.
export async function reviewAIPriority(reportId, status, note, reviewerName) {
  const payload = {
    ai_review_status: status,
    ai_review_note:   note   ?? null,
    ai_reviewed_by:   reviewerName ?? null,
    ai_reviewed_at:   new Date().toISOString(),
  }
  if (getNetworkOnline()) {
    const { error } = await supabase
      .from('sos_reports')
      .update(payload)
      .eq('id', reportId)
    if (error) throw new Error(error.message)
    logActivity('PUT', 'sos', 'sos_reports', reportId, { ai_review_status: status })
    return { offline: false }
  }
  // Offline path — queue in IndexedDB; drainPendingReviews() in offlineQueue.js syncs on reconnect.
  try {
    await db.queueAIReview(reportId, payload)
  } catch { /* storage unavailable */ }
  return { offline: true }
}
