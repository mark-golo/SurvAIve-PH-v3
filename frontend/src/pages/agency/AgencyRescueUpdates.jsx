import { useState, useEffect, useRef } from 'react'
import { Radio, MapPin, Navigation2, Activity, ChevronDown } from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuthStore } from '../../store/auth'
import { supabase } from '../../lib/supabase'
import { trackingFreshness, formatLastSeen, fetchETA } from '../../lib/tracking'
import api from '../../lib/api'

// ── Status maps ───────────────────────────────────────────────────────────────

const RESCUE_STATUS = {
  pending:      { label: 'Pending',      color: '#6b7280',          bg: 'rgba(107,114,128,0.12)' },
  acknowledged: { label: 'Acknowledged', color: 'var(--neon-amber)', bg: 'rgba(245,158,11,0.15)'  },
  en_route:     { label: 'En Route',     color: 'var(--neon-blue)',  bg: 'rgba(0,212,255,0.15)'   },
  on_scene:     { label: 'On Scene',     color: 'var(--neon-amber)', bg: 'rgba(245,158,11,0.15)'  },
  rescued:      { label: 'Rescued',      color: 'var(--neon-green)', bg: 'rgba(34,197,94,0.15)'   },
  cannot_reach: { label: 'Cannot Reach', color: 'var(--neon-red)',   bg: 'rgba(239,68,68,0.15)'   },
}

const CARE_LABEL = {
  transport_to_hospital:        'Transport → Hospital',
  transport_to_evacuation:      'Transport → Evac. Center',
  on_site_assistance:           'On-Site Assistance',
  other_assistance:             'Other Assistance',
  transport_in_progress:        'In Transit',
  arrived_at_destination:       'Arrived at Destination',
  assessment_in_progress:       'Assessment in Progress',
  assistance_in_progress:       'Assistance in Progress',
  awaiting_safety_confirmation: 'Awaiting Safety Conf.',
  safe:                         'Victim Declared Safe',
  transferred_to_care:          'Transferred to Care',
}

const FRESHNESS_CHIP = {
  live:         { label: 'LIVE',        cls: 'text-[#22c55e] bg-[rgba(34,197,94,0.15)]  border-[rgba(34,197,94,0.3)]'  },
  reconnecting: { label: 'UPDATING',    cls: 'text-[#f59e0b] bg-[rgba(245,158,11,0.12)] border-[rgba(245,158,11,0.3)]' },
  stale:        { label: 'STALE',       cls: 'text-[#ef4444] bg-[rgba(239,68,68,0.1)]   border-[rgba(239,68,68,0.3)]'  },
  unknown:      { label: 'UNAVAILABLE', cls: 'text-slate-500 bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)]' },
}

const EVT_LABEL = {
  status_pending:                    'SOS Submitted',
  status_acknowledged:               'Agency Acknowledged',
  status_en_route:                   'Responder En Route',
  status_on_scene:                   'Responder On Scene',
  status_rescued:                    'Rescue Completed',
  status_cannot_reach:               'Cannot Reach',
  care_transport_to_hospital:        'Care: Transport to Hospital',
  care_transport_to_evacuation:      'Care: Transfer to Evac. Center',
  care_on_site_assistance:           'Care: On-Site Assistance',
  care_other_assistance:             'Care: Other Assistance',
  care_transport_in_progress:        'Care: In Transit',
  care_arrived_at_destination:       'Care: Arrived at Destination',
  care_assessment_in_progress:       'Care: Assessment in Progress',
  care_assistance_in_progress:       'Care: Assistance in Progress',
  care_awaiting_safety_confirmation: 'Care: Awaiting Safety Conf.',
  care_safe:                         'Care: Victim Declared Safe',
  care_transferred_to_care:          'Care: Transferred to Care',
}

// ── Map helpers ───────────────────────────────────────────────────────────────

const responderPin = () => L.divIcon({
  className: '',
  html: `<div style="width:16px;height:16px;background:#00d4ff;border:3px solid white;border-radius:50%;box-shadow:0 0 8px #00d4ff"></div>`,
  iconSize: [16, 16], iconAnchor: [8, 8],
})
const victimPin = () => L.divIcon({
  className: '',
  html: `<div style="width:16px;height:16px;background:#ef4444;border:3px solid white;border-radius:50%;box-shadow:0 0 8px #ef4444"></div>`,
  iconSize: [16, 16], iconAnchor: [8, 8],
})

function FitBounds({ respLat, respLng, vicLat, vicLng }) {
  const map = useMap()
  useEffect(() => {
    const pts = [[respLat, respLng], [vicLat, vicLng]].filter(([a, b]) => a != null && b != null)
    if (pts.length === 2) map.fitBounds(pts, { padding: [30, 30] })
    else if (pts.length === 1) map.setView(pts[0], 14)
  }, [respLat, respLng, vicLat, vicLng])
  return null
}

// ── Timeline builder ──────────────────────────────────────────────────────────

function buildTimeline(r, evts) {
  const statusAt = (target) => evts.find(e => e.new_status === target || e.event_type === `care_${target}`)?.created_at ?? null
  const stages = [
    { label: 'SOS Submitted',       done: true,  ts: r?.created_at },
    { label: 'Agency Acknowledged', done: (r?.rescue_status ?? 'pending') !== 'pending' || evts.some(e => e.event_type?.includes('acknowledge')), ts: statusAt('acknowledged') },
    { label: 'Responder Assigned',  done: !!r?.assigned_responder_id, ts: null },
    { label: 'En Route',            done: ['en_route','on_scene','rescued','cannot_reach'].includes(r?.rescue_status), ts: statusAt('en_route') },
    { label: 'On Scene',            done: ['on_scene','rescued','cannot_reach'].includes(r?.rescue_status), ts: statusAt('on_scene') },
    { label: 'Rescue Completed',    done: r?.rescue_status === 'rescued', ts: r?.confirmed_at ?? statusAt('rescued') },
  ]
  if (r?.care_status) {
    const isTransport = ['hospital','evacuation_center'].includes(r.care_destination_type)
    const pathLabel = { hospital: 'Transport to Hospital', evacuation_center: 'Transfer to Evac. Center', on_site: 'On-Site Assistance', other: 'Other Assistance' }[r.care_destination_type] ?? 'Post-Rescue Care'
    stages.push({ label: pathLabel, done: true, ts: null })
    if (isTransport) {
      stages.push({ label: 'In Transit', done: ['transport_in_progress','arrived_at_destination','assessment_in_progress','assistance_in_progress','awaiting_safety_confirmation','safe','transferred_to_care'].includes(r.care_status), ts: statusAt('transport_in_progress') })
      stages.push({ label: `Arrived${r.care_destination_name ? ` at ${r.care_destination_name}` : ' at Destination'}`, done: ['arrived_at_destination','assessment_in_progress','assistance_in_progress','awaiting_safety_confirmation','safe','transferred_to_care'].includes(r.care_status), ts: r.care_arrival_at ?? statusAt('arrived_at_destination') })
    }
    stages.push({ label: 'Assessment / Assistance', done: ['assessment_in_progress','assistance_in_progress','awaiting_safety_confirmation','safe','transferred_to_care'].includes(r.care_status), ts: statusAt('assessment_in_progress') ?? statusAt('assistance_in_progress') })
    stages.push({ label: 'Awaiting Final Confirmation', done: ['awaiting_safety_confirmation','safe','transferred_to_care'].includes(r.care_status), ts: statusAt('awaiting_safety_confirmation') })
    stages.push({ label: r.care_outcome === 'transferred_to_care' ? 'Transferred to Continuing Care' : 'Victim Declared Safe', done: ['safe','transferred_to_care'].includes(r.care_status), ts: r.care_confirmed_at ?? statusAt('safe') ?? statusAt('transferred_to_care') })
  }
  return stages
}

function fmtEvtTime(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// ── TrackingPanel ─────────────────────────────────────────────────────────────

function TrackingPanel({ r, td }) {
  const [showAllEvents, setShowAllEvents] = useState(false)

  if (!td || td.loading) return (
    <div className="mt-2 rounded-xl border border-[rgba(255,255,255,0.08)] p-4">
      <LoadingState message="Loading tracking data…" />
    </div>
  )

  const freshness  = trackingFreshness(td.responder?.last_seen_at)
  const freshChip  = FRESHNESS_CHIP[freshness]
  const hasLocation = td.responder?.lat != null && td.responder?.lng != null
  const timeline   = buildTimeline(r, td.events)
  const displayEvts = showAllEvents ? td.events : td.events.slice(0, 8)

  return (
    <div className="mt-2 rounded-xl border border-gray-200 bg-white overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <Activity size={11} className="text-[#0ea5e9]" />
          <span className="text-[11px] font-semibold text-[#0ea5e9]">
            Live Tracking — #{r.id}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${freshChip.cls}`}>
            {freshChip.label}
          </span>
          {td.responder?.last_seen_at && (
            <span className="text-[9px] text-gray-500">
              Updated {formatLastSeen(td.responder.last_seen_at)}
            </span>
          )}
        </div>
      </div>

      {/* Body: map left, panel right */}
      <div className="flex flex-col lg:flex-row">

        {/* Map */}
        <div className="lg:flex-1" style={{ minHeight: '220px' }}>
          {hasLocation ? (
            <MapContainer
              key={`agency-track-${r.id}`}
              center={[td.responder.lat, td.responder.lng]}
              zoom={13}
              style={{ height: '100%', minHeight: '220px', background: '#0a1628' }}
              zoomControl
              scrollWheelZoom={false}
            >
              <FitBounds
                respLat={td.responder.lat} respLng={td.responder.lng}
                vicLat={r.lat} vicLng={r.lng}
              />
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OSM" />
              <Marker position={[td.responder.lat, td.responder.lng]} icon={responderPin()}>
                <Popup>
                  <div style={{ fontSize: '11px', fontWeight: 600 }}>{td.responder.unit_name ?? td.responder.name ?? 'Responder'}</div>
                  <div style={{ fontSize: '10px', color: '#94a3b8' }}>Last seen {formatLastSeen(td.responder.last_seen_at)}</div>
                </Popup>
              </Marker>
              {r.lat != null && r.lng != null && (
                <Marker position={[r.lat, r.lng]} icon={victimPin()}>
                  <Popup><div style={{ fontSize: '11px' }}>Incident Location</div></Popup>
                </Marker>
              )}
              {td.routeCoords?.length > 1 && (
                <Polyline
                  positions={td.routeCoords}
                  pathOptions={{ color: '#00d4ff', weight: 3, dashArray: '6 4', opacity: 0.7 }}
                />
              )}
            </MapContainer>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 text-center px-4" style={{ minHeight: '160px' }}>
              <MapPin size={20} className="text-gray-400" />
              <p className="text-xs text-gray-500">Location not available</p>
              {td.responder?.last_seen_at && (
                <p className="text-[10px] text-gray-400">Last seen {formatLastSeen(td.responder.last_seen_at)}</p>
              )}
              {!r.assigned_responder_id && (
                <p className="text-[10px] text-gray-400">No responder assigned yet</p>
              )}
            </div>
          )}
        </div>

        {/* Stage progress + event log */}
        <div
          className="lg:w-56 xl:w-64 border-t lg:border-t-0 lg:border-l border-gray-200 overflow-y-auto"
          style={{ maxHeight: '280px' }}
        >
          {/* Timeline */}
          <div className="px-3 pt-3 pb-2">
            <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider mb-2">Progress</p>
            <div className="space-y-1.5">
              {timeline.map((s, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${s.done ? 'bg-[#22c55e]' : 'bg-gray-300'}`} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-[10px] font-medium leading-tight ${s.done ? 'text-gray-800' : 'text-gray-400'}`}>{s.label}</p>
                    {s.ts && <p className="text-[9px] text-gray-400">{fmtEvtTime(s.ts)}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Event log */}
          {td.events.length > 0 && (
            <div className="px-3 pb-3 pt-2 border-t border-gray-100">
              <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider mb-2">Activity Log</p>
              <div className="space-y-1.5">
                {displayEvts.map(ev => (
                  <div key={ev.id} className="flex items-start gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-gray-300 mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] text-gray-700 leading-tight">{EVT_LABEL[ev.event_type] ?? ev.message ?? ev.event_type}</p>
                      <p className="text-[9px] text-gray-400">{ev.actor_name_snapshot ?? ev.actor_role ?? '—'} · {fmtEvtTime(ev.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
              {td.events.length > 8 && (
                <button
                  onClick={() => setShowAllEvents(v => !v)}
                  className="mt-1.5 text-[10px] text-gray-400 hover:text-[#0ea5e9] transition-colors"
                >
                  {showAllEvents ? 'Show less' : `+${td.events.length - 8} more events`}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main view ─────────────────────────────────────────────────────────────────

export function AgencyRescueUpdates() {
  const { scope, user } = useAuthStore()
  const agencyType = scope?.agency_type
  const muni = scope?.municipality

  const [sosReports,   setSosReports]   = useState([])
  const [loading,      setLoading]      = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')

  // Responder assignment state
  const [responders,   setResponders]   = useState([])
  const [openDropdown, setOpenDropdown] = useState(null)
  const [assigning,    setAssigning]    = useState(new Set())
  const [selected,     setSelected]     = useState(null)

  // Derive agency_type from response_agencies if not in scope (pre-existing accounts)
  const [derivedAgencyType, setDerivedAgencyType] = useState(null)
  const effectiveAgencyType = agencyType ?? derivedAgencyType

  // Tracking panel state
  const [expandedId,   setExpandedId]   = useState(null)
  const [tracking,     setTracking]     = useState({})
  const trackingSubRef = useRef({})

  // Date helpers
  const todayStr = () => new Date().toISOString().slice(0, 10)
  const daysAgo  = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10) }

  const [preset,   setPreset]   = useState('today')
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [toDate,   setToDate]   = useState(() => new Date().toISOString().slice(0, 10))

  const applyPreset = (p) => {
    setPreset(p)
    if (p === 'today') { setFromDate(todayStr()); setToDate(todayStr()) }
    if (p === '7d')    { setFromDate(daysAgo(6));  setToDate(todayStr()) }
    if (p === '30d')   { setFromDate(daysAgo(29)); setToDate(todayStr()) }
  }

  const fetchReports = async () => {
    if (!effectiveAgencyType) { setLoading(false); return }
    try {
      let q = supabase
        .from('sos_reports')
        .select('id,name,barangay,municipality,rescue_status,service_type,created_at,assigned_responder_id,notes,lat,lng,care_status,care_destination_type,care_destination_name,care_arrival_at,care_confirmed_at,care_outcome,confirmed_at')
        .contains('service_type', [effectiveAgencyType])
        .eq('removed_from_view', false)
        .order('created_at', { ascending: false })
      if (muni) q = q.eq('municipality', muni)
      const { data } = await q
      setSosReports(data ?? [])
    } catch {
      setSosReports([])
    } finally {
      setLoading(false)
    }
  }

  // Initial fetch
  useEffect(() => { fetchReports() }, [effectiveAgencyType, muni])

  // Realtime: re-fetch on INSERT; patch state on UPDATE
  useEffect(() => {
    if (!effectiveAgencyType) return
    const ch = supabase.channel('agency-ru-sos')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sos_reports' }, payload => {
        const r = payload.new
        if (muni && r.municipality !== null && r.municipality !== muni) return
        const types = Array.isArray(r.service_type) ? r.service_type : []
        if (!types.includes(effectiveAgencyType)) return
        fetchReports()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sos_reports' }, payload => {
        const r = payload.new
        if (muni && r.municipality !== muni) return
        const types = Array.isArray(r.service_type) ? r.service_type : []
        if (!types.includes(effectiveAgencyType)) return
        const derivedStatus = (r.rescue_status === 'pending' && r.confirmed_by_name && !r.confirmed_at)
          ? 'acknowledged' : r.rescue_status
        setSosReports(prev => prev.map(x =>
          x.id === r.id
            ? { ...x, rescue_status: derivedStatus, notes: r.notes, assigned_responder_id: r.assigned_responder_id, care_status: r.care_status ?? null, care_destination_name: r.care_destination_name ?? null }
            : x
        ))
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [effectiveAgencyType, muni])

  // Polling
  useEffect(() => {
    if (!effectiveAgencyType) return
    const id = setInterval(fetchReports, 30_000)
    return () => clearInterval(id)
  }, [effectiveAgencyType, muni])

  // Derive agency_type for pre-existing accounts lacking app_metadata.role in JWT.
  // Primary: JWT user_metadata (set at sign-up, no RLS check required).
  // Fallback: response_agencies table (works after RLS migration is applied).
  useEffect(() => {
    if (agencyType) return
    supabase.auth.getUser()
      .then(({ data: { user: authUser } }) => {
        const at = authUser?.user_metadata?.agency_type
        if (at) { setDerivedAgencyType(at); return }
        if (!user?.contact_number) return
        supabase.from('response_agencies')
          .select('agency_type')
          .eq('contact_number', user.contact_number)
          .maybeSingle()
          .then(({ data }) => { if (data?.agency_type) setDerivedAgencyType(data.agency_type) })
          .catch(() => {})
      })
      .catch(() => {})
  }, [agencyType, user?.contact_number])

  // Load agency-scoped responders for assignment dropdown and sidebar
  useEffect(() => {
    if (!effectiveAgencyType) return
    supabase.from('responders')
      .select('id,name,unit_name,assigned_zone,duty_status')
      .eq('agency_type', effectiveAgencyType)
      .then(({ data, error }) => {
        if (error) { console.warn('[RescueTeams] responders query failed:', error.message); return }
        setResponders(data ?? [])
      })
      .catch(err => console.warn('[RescueTeams] responders fetch error:', err))
  }, [effectiveAgencyType])

  // Realtime: push newly created responders into sidebar without a full page refresh
  useEffect(() => {
    if (!effectiveAgencyType) return
    const ch = supabase.channel('agency-ru-responders')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'responders' }, payload => {
        const r = payload.new
        if (r.agency_type !== effectiveAgencyType) return
        setResponders(prev => {
          if (prev.some(x => x.id === r.id)) return prev
          return [...prev, { id: r.id, name: r.name, unit_name: r.unit_name, assigned_zone: r.assigned_zone, duty_status: r.duty_status }]
        })
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [effectiveAgencyType])

  // Close assignment dropdown on outside click
  useEffect(() => {
    if (!openDropdown) return
    const h = () => setOpenDropdown(null)
    document.addEventListener('click', h)
    return () => document.removeEventListener('click', h)
  }, [openDropdown])

  // Cleanup tracking subscriptions on unmount
  useEffect(() => {
    return () => { Object.values(trackingSubRef.current).forEach(ch => supabase.removeChannel(ch)) }
  }, [])

  // Open / close tracking panel
  const openTracking = async (r) => {
    const id = r.id
    if (expandedId === id) { setExpandedId(null); return }
    setExpandedId(id)
    if (tracking[id]?.responder !== undefined) return

    setTracking(prev => ({ ...prev, [id]: { loading: true, responder: null, events: [], routeCoords: [] } }))

    // 1. Responder location
    let responder = null
    if (r.assigned_responder_id) {
      const { data } = await supabase
        .from('responders')
        .select('id,name,unit_name,lat,lng,last_seen_at')
        .eq('id', r.assigned_responder_id)
        .single()
      responder = data ?? null
    }

    // 2. Event history
    const { data: eventsData } = await supabase
      .from('sos_status_events')
      .select('id,event_type,old_status,new_status,actor_role,actor_name_snapshot,message,created_at')
      .eq('sos_id', id)
      .order('created_at', { ascending: false })

    // 3. OSRM route (responder → incident)
    let routeCoords = []
    if (responder?.lat && responder?.lng && r.lat && r.lng) {
      const result = await fetchETA(responder.lat, responder.lng, r.lat, r.lng)
      routeCoords = result?.routeCoords ?? []
    }

    setTracking(prev => ({ ...prev, [id]: { loading: false, responder, events: eventsData ?? [], routeCoords } }))

    // 4. Realtime subscription (responder GPS + new events)
    if (!trackingSubRef.current[id]) {
      const ch = supabase.channel(`agency-track-${id}`)
      if (r.assigned_responder_id) {
        ch.on('postgres_changes', {
          event: 'UPDATE', schema: 'public', table: 'responders',
          filter: `id=eq.${r.assigned_responder_id}`,
        }, payload => {
          const rr = payload.new
          setTracking(prev => {
            const entry = prev[id]
            if (!entry) return prev
            return { ...prev, [id]: { ...entry, responder: { ...entry.responder, lat: rr.lat, lng: rr.lng, last_seen_at: rr.last_seen_at } } }
          })
        })
      }
      ch.on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'sos_status_events',
        filter: `sos_id=eq.${id}`,
      }, payload => {
        setTracking(prev => {
          const entry = prev[id]
          if (!entry) return prev
          return { ...prev, [id]: { ...entry, events: [payload.new, ...entry.events] } }
        })
      })
      ch.subscribe()
      trackingSubRef.current[id] = ch
    }
  }

  const sortedReports = sosReports.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  const filteredReports = sortedReports.filter(r => {
    const dateStr = (r.created_at ?? '').slice(0, 10)
    if (dateStr < fromDate || dateStr > toDate) return false
    if (statusFilter === 'in_care') {
      return r.rescue_status === 'rescued' && r.care_status && !['safe', 'transferred_to_care'].includes(r.care_status)
    }
    if (statusFilter !== 'all' && (r.rescue_status ?? 'pending') !== statusFilter) return false
    return true
  })

  if (!effectiveAgencyType) {
    return (
      <div className="p-6">
        <EmptyState title="Agency type not configured" description="Your account does not have an agency type assigned. Contact your administrator." icon={Radio} />
      </div>
    )
  }

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-56px)]">
    <div className="flex-1 overflow-y-auto p-4 border-b lg:border-b-0 lg:border-r border-[rgba(255,255,255,0.08)]">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Rescue Status Feed</p>

      {/* Period preset buttons */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex gap-1">
          {[['today','Today'],['7d','Last 7 Days'],['30d','Last 30 Days'],['custom','Custom']].map(([p, lbl]) => (
            <button key={p} onClick={() => applyPreset(p)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                preset === p
                  ? 'bg-[rgba(239,68,68,0.2)] text-[#ef4444] border border-[rgba(239,68,68,0.3)]'
                  : 'text-slate-400 border border-[rgba(255,255,255,0.08)] hover:text-white'
              }`}>{lbl}</button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex items-center gap-2 mt-1">
            <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)}
              className="bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-[rgba(239,68,68,0.4)]" />
            <span className="text-slate-500 text-xs">to</span>
            <input type="date" value={toDate} onChange={e => setToDate(e.target.value)}
              className="bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-[rgba(239,68,68,0.4)]" />
          </div>
        )}
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        {[
          { key: 'all',          label: 'All' },
          { key: 'en_route',     label: 'En Route' },
          { key: 'on_scene',     label: 'On Scene' },
          { key: 'rescued',      label: 'Rescued' },
          { key: 'in_care',      label: 'In Care' },
          { key: 'cannot_reach', label: 'Cannot Reach' },
        ].map(({ key, label }) => (
          <button key={key} onClick={() => setStatusFilter(key)}
            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all ${
              statusFilter === key
                ? 'bg-[rgba(0,212,255,0.15)] border-[rgba(0,212,255,0.5)] text-[#00d4ff]'
                : 'glass border-[rgba(255,255,255,0.08)] text-slate-400'
            }`}>{label}</button>
        ))}
      </div>

      {loading && <LoadingState message="Loading reports…" />}
      {!loading && filteredReports.length === 0 && (
        <EmptyState title="No rescue updates found" description="No SOS reports match the current filter for your agency." icon={Radio} />
      )}

      {filteredReports.map(r => {
        const rs = RESCUE_STATUS[r.rescue_status ?? 'pending'] ?? RESCUE_STATUS.pending
        return (
          <div
            key={r.id}
            className="glass rounded-xl p-3 mb-2 border border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.12)] transition-colors"
          >
            {/* Card header */}
            <div className="flex items-center justify-between mb-1">
              <p className="text-sm font-semibold text-white truncate pr-2">{r.name ?? 'Anonymous'}</p>
              <div className="flex flex-col items-end gap-0.5 shrink-0">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ color: rs.color, background: rs.bg }}>
                  {rs.label}
                </span>
                {r.care_status && (
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                    ['safe','transferred_to_care'].includes(r.care_status)
                      ? 'text-[#22c55e] bg-[rgba(34,197,94,0.15)]'
                      : 'text-[#f59e0b] bg-[rgba(245,158,11,0.12)]'
                  }`}>
                    {CARE_LABEL[r.care_status] ?? r.care_status}
                  </span>
                )}
                {r.care_destination_name && r.care_status && !['safe','transferred_to_care'].includes(r.care_status) && (
                  <span className="text-[9px] text-slate-500">→ {r.care_destination_name}</span>
                )}
              </div>
            </div>

            <p className="text-[10px] text-slate-500">{r.barangay}{r.municipality ? ` · ${r.municipality}` : ''}</p>

            {/* Assign responder */}
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[10px] text-slate-500 shrink-0">Assign:</span>
              <div className="relative flex-1">
                <button disabled={assigning.has(r.id)}
                  onClick={(e) => { e.stopPropagation(); setOpenDropdown(openDropdown === r.id ? null : r.id) }}
                  className="w-full flex items-center justify-between gap-1 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none focus:border-[rgba(0,212,255,0.4)] disabled:opacity-40">
                  <span className="truncate">
                    {r.assigned_responder_id
                      ? (responders.find(rr => rr.id === r.assigned_responder_id)?.name ?? '…')
                      : '— Unassigned —'}
                  </span>
                  <ChevronDown size={10} className="shrink-0 text-slate-400" />
                </button>
                {openDropdown === r.id && (
                  <div onClick={e => e.stopPropagation()}
                    className="absolute top-full left-0 right-0 mt-1 z-50 rounded-lg border border-[rgba(255,255,255,0.15)] bg-[#1a2035] shadow-xl overflow-hidden">
                    {[{ id: null, label: '— Unassigned —' }, ...responders.map(rr => ({ id: rr.id, label: rr.name + (rr.unit_name ? ` · ${rr.unit_name}` : '') }))].map(opt => {
                      const isSel = opt.id === null ? !r.assigned_responder_id : opt.id === r.assigned_responder_id
                      return (
                        <button key={opt.id ?? 'u'} onClick={async () => {
                          setOpenDropdown(null)
                          const newId = opt.id ?? null; const oldId = r.assigned_responder_id
                          setSosReports(prev => prev.map(x => x.id === r.id ? { ...x, assigned_responder_id: newId } : x))
                          setAssigning(prev => new Set([...prev, r.id]))
                          try { await api.put(`/sos/${r.id}`, { assigned_responder_id: newId }) }
                          catch { setSosReports(prev => prev.map(x => x.id === r.id ? { ...x, assigned_responder_id: oldId } : x)) }
                          finally { setAssigning(prev => { const s = new Set(prev); s.delete(r.id); return s }) }
                        }}
                          className={`w-full text-left px-3 py-2 text-[10px] transition-colors ${isSel ? 'bg-[rgba(0,212,255,0.15)] text-[#00d4ff]' : 'text-white hover:bg-[rgba(255,255,255,0.08)]'}`}>
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
              {assigning.has(r.id) && <span className="text-[9px] text-slate-500 shrink-0">Saving…</span>}
            </div>

            {r.notes && (
              <p className="text-[10px] text-slate-400 mt-1.5 italic border-t border-[rgba(255,255,255,0.05)] pt-1.5">
                "{r.notes}"
              </p>
            )}

            {/* Expand Tracking button */}
            <button
              onClick={() => openTracking(r)}
              className={`mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                expandedId === r.id
                  ? 'border-[rgba(0,212,255,0.5)] bg-[rgba(0,212,255,0.08)] text-[#00d4ff]'
                  : 'border-[rgba(255,255,255,0.1)] text-slate-400 hover:text-[#00d4ff] hover:border-[rgba(0,212,255,0.3)]'
              }`}
            >
              <Navigation2 size={11} />
              {expandedId === r.id ? 'Collapse Tracking' : 'Expand Tracking'}
            </button>

            {/* Inline tracking panel */}
            {expandedId === r.id && <TrackingPanel r={r} td={tracking[r.id]} />}
          </div>
        )
      })}
    </div>

    {/* Rescue Teams sidebar */}
    <aside className="w-full lg:w-72 glass border-t lg:border-t-0 lg:border-l border-[rgba(255,255,255,0.08)] p-4 space-y-3 overflow-y-auto">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Rescue Teams</p>

      {responders.length === 0 && (
        <EmptyState title="No responders assigned to this agency" icon={Radio} />
      )}

      {responders.map(resp => (
        <div key={resp.id}
          onClick={() => setSelected(selected === resp.id ? null : resp.id)}
          className={`glass rounded-xl p-3 cursor-pointer transition-all border ${
            selected === resp.id ? 'border-[rgba(0,212,255,0.4)]' : 'border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)]'
          }`}>
          <div className="flex items-center gap-2 mb-2">
            <div className={`w-2.5 h-2.5 rounded-full ${resp.duty_status === 'on_duty' ? 'bg-[#22c55e] animate-pulse' : 'bg-slate-500'}`} />
            <p className="text-sm font-semibold text-white truncate flex-1">{resp.name}</p>
            <StatusBadge status={resp.duty_status === 'on_duty' ? 'ACTIVE' : 'STANDBY'} className="ml-auto" />
          </div>
          <div className="text-xs text-slate-500">
            <p className="flex items-center gap-1"><MapPin size={10} /> {resp.assigned_zone ?? '—'}</p>
          </div>
        </div>
      ))}

      {responders.length > 0 && (
        <div className="glass rounded-xl p-3 border border-[rgba(0,212,255,0.15)]">
          <p className="text-[11px] text-[#00d4ff] font-semibold mb-1">Duty Coverage</p>
          <p className="text-xs text-slate-400">
            {responders.filter(resp => resp.duty_status === 'on_duty').length} responder(s) currently on duty
          </p>
        </div>
      )}
    </aside>
    </div>
  )
}
