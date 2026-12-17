import { useState, useEffect, useRef } from 'react'
import { Radio, MapPin, ChevronDown, Navigation2, Activity } from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import { StatusBadge } from '../../components/ui/StatusBadge'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import api from '../../lib/api'
import { useAuthStore } from '../../store/auth'
import { supabase } from '../../lib/supabase'
import { trackingFreshness, formatLastSeen, fetchETA } from '../../lib/tracking'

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

function buildAdminTimeline(r, evts) {
  const statusAt = (target) => evts.find(e => e.new_status === target || e.event_type === `care_${target}`)?.created_at ?? null
  const stages = [
    { label: 'SOS Submitted',      done: true,  ts: r?.created_at },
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
  const timeline   = buildAdminTimeline(r, td.events)
  const displayEvts = showAllEvents ? td.events : td.events.slice(0, 8)

  return (
    <div className="mt-2 rounded-xl border border-[rgba(0,212,255,0.2)] bg-[rgba(0,0,0,0.25)] overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[rgba(255,255,255,0.06)]">
        <div className="flex items-center gap-2">
          <Activity size={11} className="text-[#00d4ff]" />
          <span className="text-[11px] font-semibold text-[#00d4ff]">
            Live Tracking — #{r.id}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${freshChip.cls}`}>
            {freshChip.label}
          </span>
          {td.responder?.last_seen_at && (
            <span className="text-[9px] text-slate-500">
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
              key={`admin-track-${r.id}`}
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
              <MapPin size={20} className="text-slate-600" />
              <p className="text-xs text-slate-500">Location not available</p>
              {td.responder?.last_seen_at && (
                <p className="text-[10px] text-slate-600">Last seen {formatLastSeen(td.responder.last_seen_at)}</p>
              )}
              {!r.assigned_responder_id && (
                <p className="text-[10px] text-slate-600">No responder assigned yet</p>
              )}
            </div>
          )}
        </div>

        {/* Stage progress + event log */}
        <div
          className="lg:w-56 xl:w-64 border-t lg:border-t-0 lg:border-l border-[rgba(255,255,255,0.06)] overflow-y-auto"
          style={{ maxHeight: '280px' }}
        >
          {/* Timeline */}
          <div className="px-3 pt-3 pb-2">
            <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Progress</p>
            <div className="space-y-1.5">
              {timeline.map((s, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${s.done ? 'bg-[#22c55e]' : 'bg-slate-700'}`} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-[10px] font-medium leading-tight ${s.done ? 'text-white' : 'text-slate-600'}`}>{s.label}</p>
                    {s.ts && <p className="text-[9px] text-slate-600">{fmtEvtTime(s.ts)}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Event log */}
          {td.events.length > 0 && (
            <div className="px-3 pb-3 pt-2 border-t border-[rgba(255,255,255,0.05)]">
              <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Activity Log</p>
              <div className="space-y-1.5">
                {displayEvts.map(ev => (
                  <div key={ev.id} className="flex items-start gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-slate-700 mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] text-slate-300 leading-tight">{EVT_LABEL[ev.event_type] ?? ev.message ?? ev.event_type}</p>
                      <p className="text-[9px] text-slate-600">{ev.actor_name_snapshot ?? ev.actor_role ?? '—'} · {fmtEvtTime(ev.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
              {td.events.length > 8 && (
                <button
                  onClick={() => setShowAllEvents(v => !v)}
                  className="mt-1.5 text-[10px] text-slate-500 hover:text-[#00d4ff] transition-colors"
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

export function RespondersView() {
  const { scope } = useAuthStore()
  const muni = scope?.municipality

  const [responders,    setResponders]   = useState([])
  const [loading,       setLoading]      = useState(true)
  const [selected,      setSelected]     = useState(null)

  const [sosReports,    setSosReports]   = useState([])
  const [sosLoading,    setSosLoading]   = useState(true)
  const [statusFilter,  setStatusFilter] = useState('all')
  const [assigning,     setAssigning]    = useState(new Set())
  const [openDropdown,  setOpenDropdown] = useState(null)

  // Tracking panel state
  const [expandedId,    setExpandedId]   = useState(null)
  const [tracking,      setTracking]     = useState({})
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

  // Fetch responders
  useEffect(() => {
    const q = muni ? `/responders?municipality=${encodeURIComponent(muni)}` : '/responders'
    api.get(q).then(setResponders).catch(() => setResponders([])).finally(() => setLoading(false))
  }, [])

  // Fetch SOS reports
  useEffect(() => {
    const q = muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos'
    api.get(q).then(setSosReports).catch(() => setSosReports([])).finally(() => setSosLoading(false))
  }, [])

  // Realtime: SOS report updates
  useEffect(() => {
    const ch = supabase.channel('rv-sos-status')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sos_reports' }, payload => {
        const r = payload.new
        if (muni && r.municipality !== null && r.municipality !== muni) return
        const q = muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos'
        api.get(q).then(setSosReports).catch(() => {})
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sos_reports' }, payload => {
        const r = payload.new
        if (muni && r.municipality !== muni) return
        const derivedStatus = (r.rescue_status === 'pending' && r.confirmed_by_name && !r.confirmed_at)
          ? 'acknowledged' : r.rescue_status
        setSosReports(prev => prev.map(x =>
          x.id === r.id
            ? { ...x, rescue_status: derivedStatus, notes: r.notes, assigned_responder_id: r.assigned_responder_id, confirmed_by_name: r.confirmed_by_name, confirmed_at: r.confirmed_at, care_status: r.care_status ?? null, care_destination_name: r.care_destination_name ?? null }
            : x
        ))
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  // Bridge: sync immediately when AdminLayout fires sos:new-insert
  useEffect(() => {
    const q = muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos'
    const h = () => api.get(q).then(setSosReports).catch(() => {})
    window.addEventListener('sos:new-insert', h)
    return () => window.removeEventListener('sos:new-insert', h)
  }, [])

  // Close custom dropdown when clicking outside
  useEffect(() => {
    if (!openDropdown) return
    const handler = () => setOpenDropdown(null)
    document.addEventListener('click', handler)
    return () => document.removeEventListener('click', handler)
  }, [openDropdown])

  // Online polling — keeps list fresh
  useEffect(() => {
    const q = muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos'
    const id = setInterval(() => api.get(q).then(setSosReports).catch(() => {}), 30_000)
    return () => clearInterval(id)
  }, [])

  // Cleanup tracking subscriptions on unmount
  useEffect(() => {
    return () => { Object.values(trackingSubRef.current).forEach(ch => supabase.removeChannel(ch)) }
  }, [])

  // Open / close tracking panel
  const openTracking = async (r) => {
    const id = r.id
    if (expandedId === id) { setExpandedId(null); return }
    setExpandedId(id)
    if (tracking[id]?.responder !== undefined) return  // already loaded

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
      const ch = supabase.channel(`track-${id}`)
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

  const sortedReports = sosReports.slice().sort((a, b) => (a.minutes_ago ?? 0) - (b.minutes_ago ?? 0))

  const filteredReports = sortedReports.filter(r => {
    const dateStr = (r.created_at ?? '').slice(0, 10)
    if (dateStr < fromDate || dateStr > toDate) return false
    if (statusFilter === 'in_care') {
      return r.rescue_status === 'rescued' && r.care_status && !['safe', 'transferred_to_care'].includes(r.care_status)
    }
    if (statusFilter !== 'all' && (r.rescue_status ?? 'pending') !== statusFilter) return false
    return true
  })

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-56px)]">

      {/* LEFT — Rescue Status Feed */}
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

        {sosLoading && <LoadingState message="Loading reports…" />}
        {!sosLoading && filteredReports.length === 0 && <EmptyState title="No SOS reports found" />}

        {filteredReports.map(r => {
          const rs = RESCUE_STATUS[r.rescue_status ?? 'pending'] ?? RESCUE_STATUS.pending
          return (
            <div
              key={r.id}
              style={{ position: 'relative', zIndex: openDropdown === r.id ? 10 : 'auto' }}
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

              {/* Assignment dropdown */}
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[10px] text-slate-500 shrink-0">Assign:</span>
                <div className="relative flex-1">
                  <button
                    disabled={assigning.has(r.id)}
                    onClick={(e) => { e.stopPropagation(); setOpenDropdown(openDropdown === r.id ? null : r.id) }}
                    className="w-full flex items-center justify-between gap-1 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none focus:border-[rgba(0,212,255,0.4)] disabled:opacity-40"
                  >
                    <span className="truncate">
                      {r.assigned_responder_id
                        ? (responders.find(rr => rr.id === r.assigned_responder_id)?.name ?? '…')
                        : '— Unassigned —'}
                    </span>
                    <ChevronDown size={10} className="shrink-0 text-slate-400" />
                  </button>
                  {openDropdown === r.id && (
                    <div
                      onClick={e => e.stopPropagation()}
                      className="absolute top-full left-0 right-0 mt-1 z-50 rounded-lg border border-[rgba(255,255,255,0.15)] bg-[#1a2035] shadow-xl overflow-hidden"
                    >
                      {[{ id: null, label: '— Unassigned —' }, ...responders.map(rr => ({ id: rr.id, label: rr.name + (rr.unit_name ? ` · ${rr.unit_name}` : '') }))].map(opt => {
                        const isSel = opt.id === null ? !r.assigned_responder_id : opt.id === r.assigned_responder_id
                        return (
                          <button
                            key={opt.id ?? 'unassigned'}
                            onClick={async () => {
                              setOpenDropdown(null)
                              const newId = opt.id ?? null
                              const oldId = r.assigned_responder_id
                              setSosReports(prev => prev.map(x => x.id === r.id ? { ...x, assigned_responder_id: newId } : x))
                              setAssigning(prev => new Set([...prev, r.id]))
                              try {
                                await api.put(`/sos/${r.id}`, { assigned_responder_id: newId })
                              } catch {
                                setSosReports(prev => prev.map(x => x.id === r.id ? { ...x, assigned_responder_id: oldId } : x))
                              } finally {
                                setAssigning(prev => { const s = new Set(prev); s.delete(r.id); return s })
                              }
                            }}
                            className={`w-full text-left px-3 py-2 text-[10px] transition-colors ${isSel ? 'bg-[rgba(0,212,255,0.15)] text-[#00d4ff]' : 'text-white hover:bg-[rgba(255,255,255,0.08)]'}`}
                          >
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

      {/* RIGHT — Rescue Teams */}
      <aside className="w-full lg:w-72 glass border-t lg:border-t-0 lg:border-l border-[rgba(255,255,255,0.08)] p-4 space-y-3 overflow-y-auto">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Rescue Teams</p>

        {loading && <LoadingState message="Loading responders…" />}
        {!loading && responders.length === 0 && <EmptyState title="No responders found" icon={Radio} />}

        {responders.map(r => (
          <div
            key={r.id}
            onClick={() => setSelected(selected === r.id ? null : r.id)}
            className={`glass rounded-xl p-3 cursor-pointer transition-all border ${
              selected === r.id ? 'border-[rgba(0,212,255,0.4)]' : 'border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)]'
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              <div className={`w-2.5 h-2.5 rounded-full ${r.duty_status === 'on_duty' ? 'bg-[#22c55e] animate-pulse' : 'bg-slate-500'}`} />
              <p className="text-sm font-semibold text-white">{r.name}</p>
              <StatusBadge status={r.duty_status === 'on_duty' ? 'ACTIVE' : 'STANDBY'} className="ml-auto" />
            </div>
            <div className="text-xs text-slate-500 space-y-1">
              <p className="flex items-center gap-1"><MapPin size={10} /> {r.assigned_zone ?? '—'}</p>
            </div>
            {selected === r.id && (
              <div className="mt-3 pt-3 border-t border-[rgba(255,255,255,0.06)]">
                <p className="text-[10px] text-slate-500 mb-2">Assign to zone:</p>
                <div className="flex gap-2 flex-wrap">
                  {['Zone 1', 'Zone 2', 'Zone 3'].map(z => (
                    <button key={z} onClick={e => {
                      e.stopPropagation()
                      setResponders(d => d.map(rr => rr.id === r.id ? { ...rr, assigned_zone: z } : rr))
                      api.put('/responders/' + r.id, { assigned_zone: z }).catch(() => {})
                    }}
                      className={`text-[10px] px-2 py-1 rounded-full border transition-all ${
                        r.assigned_zone === z
                          ? 'bg-[rgba(0,212,255,0.15)] border-[rgba(0,212,255,0.4)] text-[#00d4ff]'
                          : 'border-[rgba(255,255,255,0.1)] text-slate-500'
                      }`}>{z}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}

        {!loading && responders.length > 0 && (
          <div className="glass rounded-xl p-3 border border-[rgba(0,212,255,0.15)]">
            <p className="text-[11px] text-[#00d4ff] font-semibold mb-1">Duty Coverage</p>
            <p className="text-xs text-slate-400">
              {responders.filter(r => r.duty_status === 'on_duty').length} responder(s) currently on duty
            </p>
          </div>
        )}
      </aside>
    </div>
  )
}
