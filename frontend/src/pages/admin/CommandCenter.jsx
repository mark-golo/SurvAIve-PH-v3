import { useState, useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Users, AlertTriangle, CheckCircle, Radio, RefreshCw, Shield, X, WifiOff, CalendarDays, ChevronDown, Clock, MapPin } from 'lucide-react'
import { assessDelay, tierColor, tierLabel } from '../../lib/ai/erdiEngine'
import { clusterSOS } from '../../lib/kmeans'

import { StatusBadge } from '../../components/ui/StatusBadge'
import { StatCard } from '../../components/ui/StatCard'
import { NeonButton } from '../../components/ui/NeonButton'
import api, { localFetch } from '../../lib/api'
import { getNetworkOnline, probeBackend, invalidateProbeCache, onNetworkChange } from '../../lib/capacitor'
import { db } from '../../lib/db'
import { useAuthStore } from '../../store/auth'
import { supabase } from '../../lib/supabase'
import { fetchWeather, getWeatherLabel } from '../../lib/weatherService'
import { predictDepletion } from '../../lib/resourcePredictor'

const COLORS     = { CRITICAL: 'var(--neon-red)', HIGH: 'var(--neon-orange)', MODERATE: 'var(--neon-amber)', SAFE: 'var(--neon-green)' }
const MAP_COLORS = { CRITICAL: '#ef4444',         HIGH: '#f97316',          MODERATE: '#f59e0b',          SAFE: '#22c55e' }

// ── Daily stats history — persisted in localStorage, survives refreshes ────────
const DAILY_HISTORY_KEY = 'cc-daily-stats-history'
const todayStr = () => new Date().toISOString().slice(0, 10)           // YYYY-MM-DD
const isToday  = (ts) => {
  try { return Boolean(ts) && new Date(ts).toISOString().slice(0, 10) === todayStr() }
  catch { return false }
}
const loadDailyHistory = () => {
  try { return JSON.parse(localStorage.getItem(DAILY_HISTORY_KEY) ?? '[]') } catch { return [] }
}
const saveDailyHistory = (arr) => {
  try { localStorage.setItem(DAILY_HISTORY_KEY, JSON.stringify(arr.slice(0, 90))) } catch {}
}

const MUNICIPALITY_CENTERS = {
  // ── Surigao del Norte — Siargao Island (PSGC-coded) ─────────────────────
  'Del Carmen':        [9.842, 126.076, 13],
  'Dapa':              [9.758, 126.057, 13],
  'General Luna':      [9.798, 126.165, 13],
  'Santa Monica':      [9.905, 126.083, 13],
  'Pilar':             [9.880, 125.970, 13],
  'San Isidro':        [10.050, 126.170, 13],
  // ── Surigao del Norte — Bucas Grande / island area ───────────────────────
  'Socorro':           [9.920, 125.950, 13],
  'San Francisco':     [9.440, 125.980, 13],
  // ── Surigao del Norte — mainland ─────────────────────────────────────────
  'City of Surigao':   [9.783, 125.497, 13],
  'Tagana-An':         [9.820, 125.480, 13],
  'Tubod':             [9.760, 125.490, 13],
  'Alegria':           [9.720, 125.480, 13],
  'Placer':            [9.640, 125.600, 13],
  'Bacuag':            [9.650, 125.640, 13],
  'Gigaquit':          [9.570, 125.680, 13],
  'Claver':            [9.570, 125.720, 12],
  'Sison':             [9.510, 125.610, 13],
  'Mainit':            [9.530, 125.550, 13],
  'Burgos':            [9.530, 125.530, 13],
  'Malimono':          [9.430, 125.470, 13],
  'San Benito':        [9.390, 125.550, 13],
  // ── Other CARAGA — Agusan del Norte ──────────────────────────────────────
  'Butuan City':       [8.950, 125.543, 13],
  'Cabadbaran City':   [9.123, 125.534, 13],
  'Buenavista':        [8.967, 125.450, 13],
  'Carmen':            [8.817, 125.717, 13],
  'Jabonga':           [9.000, 125.517, 13],
  'Kitcharao':         [9.167, 125.583, 13],
  'Las Nieves':        [8.717, 125.617, 13],
  'Magallanes':        [9.050, 125.500, 13],
  'Nasipit':           [8.967, 125.333, 13],
  'Remedios T. Romualdez': [9.267, 125.633, 13],
  'Santiago':          [9.017, 125.567, 13],
  'Tubay':             [9.167, 125.500, 13],
  // ── Other CARAGA — Agusan del Sur ────────────────────────────────────────
  'Bayugan City':      [8.950, 125.733, 13],
  'Prosperidad':       [8.600, 126.000, 13],
  // ── Other CARAGA — Surigao del Sur ───────────────────────────────────────
  'Tandag City':       [9.078, 126.197, 13],
  'Bislig City':       [8.217, 126.317, 13],
  // ── Other CARAGA — Dinagat Islands ───────────────────────────────────────
  'San Jose':          [10.033, 125.950, 13],
  'Basilisa':          [10.117, 125.600, 13],
}

const pinIcon = (color, verified) => L.divIcon({
  className: '',
  html: `<div style="width:${verified ? 14 : 12}px;height:${verified ? 14 : 12}px;background:${color};
         border:${verified ? '2px solid white' : '2px dashed rgba(255,255,255,0.5)'};border-radius:50%;
         box-shadow:0 0 10px ${color}"></div>`,
  iconSize: [14, 14], iconAnchor: [7, 7],
})

const responderMarkerIcon = () => L.divIcon({
  className: '',
  html: `<div style="width:20px;height:20px;background:#00d4ff;border:3px solid white;border-radius:50%;
         box-shadow:0 0 12px #00d4ff"></div>`,
  iconSize: [20, 20], iconAnchor: [10, 10],
})

const shelterIcon = (status) => {
  const color = status === 'open' ? '#22c55e' : status === 'full' ? '#f59e0b' : '#9ca3af'
  return L.divIcon({
    className: '',
    html: `<div style="width:20px;height:20px;background:${color};border:2px solid white;border-radius:5px;
           display:flex;align-items:center;justify-content:center;box-shadow:0 0 8px ${color};font-size:11px">⛺</div>`,
    iconSize: [20, 20], iconAnchor: [10, 10],
  })
}

function FlyTo({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.flyTo(pos, 16, { duration: 1.2 }) }, [pos])
  return null
}

export function CommandCenter() {
  const { scope } = useAuthStore()
  const [stats, setStats] = useState({ total: 0, critical: 0, rescued: 0, nodes: 0 })
  const [syncing, setSyncing] = useState(false)
  const [reports, setReports] = useState([])
  const [centers, setCenters] = useState([])
  const [activeResponders, setActiveResponders] = useState([])
  const [selectedSOS, setSelectedSOS] = useState(null)
  const [weather, setWeather] = useState(null)
  const [weatherError, setWeatherError] = useState(false)
  const [offlineMode, setOfflineMode] = useState(false)
  const [snapshotAge, setSnapshotAge] = useState(null)
  const [showHistory,  setShowHistory]  = useState(false)
  const [dailyHistory, setDailyHistory] = useState(() => loadDailyHistory())

  const muni = scope?.municipality
  const muniGeo   = muni ? (MUNICIPALITY_CENTERS[muni] ?? null) : null
  const mapCenter = muniGeo ? [muniGeo[0], muniGeo[1]] : [9.852, 126.073]
  const mapZoom   = muniGeo ? muniGeo[2] : 12

  useEffect(() => {
    if (muniGeo) {
      fetchWeather(muniGeo[0], muniGeo[1])
        .then(setWeather)
        .catch(() => setWeatherError(true))
    }
  }, [])

  const weatherBonus = weather?.scoreBonus ?? 0
  const adjustedReports = useMemo(() => {
    if (weatherBonus === 0) return reports
    return reports.map(r => {
      const mins      = Number(r.minutes_ago) || 0
      const timeBonus = mins >= 240 ? 20 : mins >= 120 ? 15 : mins >= 60 ? 10 : mins >= 30 ? 5 : 0
      const display   = Math.min((r.ai_priority_score ?? 50) + timeBonus + weatherBonus, 99)
      return {
        ...r,
        priority: display >= 80 ? 'CRITICAL' : display >= 60 ? 'HIGH' : display >= 40 ? 'MODERATE' : 'LOW',
      }
    })
  }, [reports, weatherBonus])

  const sosClusters = useMemo(
    () => clusterSOS(adjustedReports.filter(r => r.lat && r.lng && r.rescue_status !== 'rescued')),
    [adjustedReports],
  )

  const criticalCount = adjustedReports.filter(r => r.priority === 'CRITICAL' && r.rescue_status !== 'rescued').length
  const rescuedCount  = reports.filter(r => r.rescue_status === 'rescued').length

  // Today-only reports for the stat cards (resets at midnight)
  const todayReports = useMemo(() => reports.filter(r => isToday(r.timestamp)), [reports])

  const dismissReport = (e, id) => {
    e.stopPropagation()
    setReports(prev => prev.map(x => x.id === id ? { ...x, dismissed: true } : x))
    api.put(`/sos/${id}`, { dismissed: true }).catch(() => {})
  }

  const resourceForecast = useMemo(
    () => predictDepletion(adjustedReports, activeResponders),
    [adjustedReports, activeResponders]
  )

  const agencyCtx = useMemo(() => ({
    onDutyCount: activeResponders.length,
    activeLoad: adjustedReports.filter(
      r => !['rescued', 'cannot_reach'].includes(r.rescue_status)
    ).length,
  }), [activeResponders, adjustedReports])

  useEffect(() => {
    api.get(muni ? `/evacuation_centers?municipality=${encodeURIComponent(muni)}` : '/evacuation_centers')
      .then(rows => {
        setCenters(rows)
        // Mirror evacuation centers to MySQL so shelter pins show on the offline map
        localFetch('sync?action=evacuation_centers', {
          method: 'POST',
          body: JSON.stringify({ records: rows }),
        }).catch(() => {})
      })
      .catch(() => setCenters([]))
  }, [])

  useEffect(() => {
    // Offline: read on-duty responders from local MySQL (bypasses Supabase)
    if (!getNetworkOnline()) {
      localFetch(muni
        ? `responders?duty_status=on_duty&municipality=${encodeURIComponent(muni)}`
        : 'responders?duty_status=on_duty'
      ).then(rows => setActiveResponders(Array.isArray(rows) ? rows : []))
        .catch(() => {})
      return // no realtime channel needed offline
    }

    let q = supabase.from('responders')
      .select('id,name,unit_name,assigned_zone,lat,lng,last_seen_at,duty_status,municipality')
      .eq('duty_status', 'on_duty')
    if (muni) q = q.eq('municipality', muni)
    q.then(({ data }) => {
      setActiveResponders(data ?? [])
      // Mirror on-duty responder data to MySQL (incl. duty_status, unit_name, assigned_zone)
      localFetch('sync?action=responders', {
        method: 'POST',
        body: JSON.stringify({ records: data ?? [] }),
      }).catch(() => {})
    })

    const channel = supabase.channel('cc-responder-locations')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'responders' },
        payload => {
          const r = payload.new
          if (muni && r.municipality !== muni) return
          if (r.duty_status === 'on_duty') {
            setActiveResponders(prev => {
              const idx = prev.findIndex(x => x.id === r.id)
              if (idx === -1) return [...prev, r]
              const next = [...prev]
              next[idx] = { ...next[idx], lat: r.lat, lng: r.lng, last_seen_at: r.last_seen_at, duty_status: r.duty_status }
              return next
            })
          } else {
            setActiveResponders(prev => prev.filter(x => x.id !== r.id))
          }
        })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  useEffect(() => {
    const sosSub = supabase.channel('cc-sos-status')
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_reports' },
        payload => {
          const r = payload.new
          if (muni && r.municipality !== muni) return
          setReports(prev => prev.map(x =>
            x.id === r.id ? { ...x, rescue_status: r.rescue_status, notes: r.notes } : x
          ))
        }
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sos_reports' },
        payload => {
          // New SOS submitted — re-sync to get RPC-computed fields (priority, name, minutes_ago)
          const r = payload.new
          if (muni && r.municipality !== null && r.municipality !== muni) return
          sync()
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(sosSub) }
  }, [])

  useEffect(() => { sync() }, [])

  // If navigated here from Victim Table "View on Map", fly to that victim's pin
  useEffect(() => {
    const pending = sessionStorage.getItem('cc-focus-sos')
    if (!pending) return
    try {
      const { lat, lng } = JSON.parse(pending)
      if (lat && lng) setSelectedSOS([lat, lng])
    } catch { /* ignore malformed value */ }
    sessionStorage.removeItem('cc-focus-sos')
  }, [])

  // Track online/offline transitions and auto-sync when connectivity returns
  useEffect(() => {
    const goOnline = async () => {
      const reachable = await probeBackend()
      if (reachable) { invalidateProbeCache(); setOfflineMode(false); sync() }
    }
    const goOffline = () => setOfflineMode(true)
    window.addEventListener('online',  goOnline)
    window.addEventListener('offline', goOffline)
    let capacitorHandle = null
    const capSub = onNetworkChange(async connected => {
      if (connected) {
        const reachable = await probeBackend()
        if (reachable) { invalidateProbeCache(); setOfflineMode(false); sync() }
      } else {
        setOfflineMode(true)
      }
    })
    capSub.then(h => { capacitorHandle = h })
    return () => {
      window.removeEventListener('online',  goOnline)
      window.removeEventListener('offline', goOffline)
      capacitorHandle?.remove()
    }
  }, [])

  // Bridge: AdminLayout dispatches 'sos:new-insert' when its Realtime fires — sync immediately
  useEffect(() => {
    const h = () => sync()
    window.addEventListener('sos:new-insert', h)
    return () => window.removeEventListener('sos:new-insert', h)
  }, [])

  // Online polling fallback — catches any INSERT missed by Realtime subscription
  useEffect(() => {
    if (offlineMode) return
    const id = setInterval(() => sync(), 30_000)
    return () => clearInterval(id)
  }, [offlineMode])

  // Auto-recover every 30 s while offline
  useEffect(() => {
    if (!offlineMode) return
    const id = setInterval(async () => {
      const reachable = await probeBackend()
      if (reachable) { invalidateProbeCache(); setOfflineMode(false); sync() }
    }, 30_000)
    return () => clearInterval(id)
  }, [offlineMode])

  const sync = async () => {
    setSyncing(true)
    try {
      const res = await api.get(muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos')
      setReports(res)
      setStats(prev => ({
        total: res.length,
        critical: res.filter(r => r.priority === 'CRITICAL').length,
        rescued: res.filter(r => r.rescue_status === 'rescued').length,
        nodes: prev.nodes,
      }))
      // Cache to IndexedDB for offline use; persist timestamp
      await db.cacheReports(res)
      localStorage.setItem('cc-snapshot-ts', String(Date.now()))
      // ── Snapshot today's stats for daily history ──────────────────────────
      const todayOnly = res.filter(r => isToday(r.timestamp))
      const snap = {
        date:      todayStr(),
        label:     new Date().toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' }),
        total:     todayOnly.length,
        critical:  todayOnly.filter(r => r.priority === 'CRITICAL').length,
        rescued:   todayOnly.filter(r => r.rescue_status === 'rescued').length,
        savedAt:   Date.now(),
      }
      const hist = loadDailyHistory()
      const next = [snap, ...hist.filter(h => h.date !== snap.date)]
      saveDailyHistory(next)
      setDailyHistory(next)
      // Silently mirror SOS records into local MySQL so the offline dashboard
      // shows real Supabase data when there is no internet connection.
      localFetch('sync?action=sos', {
        method: 'POST',
        body: JSON.stringify({ records: res }),
      }).catch(() => {}) // fire-and-forget — XAMPP may not be running
      setOfflineMode(false)
      setSnapshotAge(null)
    } catch (err) {
      console.error('[CommandCenter] SOS fetch failed — loading offline cache:', err)
      // Fall back to IndexedDB snapshot
      try {
        const cached = await db.getCachedReports()
        if (cached.length) {
          setReports(cached)
          setStats(prev => ({
            total: cached.length,
            critical: cached.filter(r => r.priority === 'CRITICAL').length,
            rescued: cached.filter(r => r.rescue_status === 'rescued').length,
            nodes: prev.nodes,
          }))
          const ts = Number(localStorage.getItem('cc-snapshot-ts') ?? 0)
          setSnapshotAge(ts || null)
          setOfflineMode(true)
        }
      } catch { /* no cache available */ }
    }
    setSyncing(false)
  }

  const snapshotLabel = snapshotAge
    ? (() => {
        const mins = Math.round((Date.now() - snapshotAge) / 60000)
        return mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : `${Math.round(mins / 60)}h ago`
      })()
    : null

  const activeCount      = adjustedReports.filter(r => !r.dismissed && r.rescue_status !== 'rescued').length
  const unassignedCount  = adjustedReports.filter(r => r.rescue_status === 'pending' && !r.dismissed).length
  const centersAttention = centers.filter(c => c.status === 'full' || c.status === 'closed').length

  return (
    <>
      {/* Offline / local-server banner */}
      {offlineMode && (
        <div className="flex items-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-400">
          <WifiOff size={13} className="shrink-0" />
          <span>
            Offline mode — showing locally cached data.
            {snapshotLabel && <> Snapshot from <strong>{snapshotLabel}</strong>.</>}
          </span>
          <button
            onClick={sync}
            className="ml-auto flex items-center gap-1 text-amber-300 hover:text-white transition-colors"
          >
            <RefreshCw size={11} /> Retry
          </button>
        </div>
      )}
      <div className="flex flex-col h-[calc(100vh-56px)]">

        {/* ── Top operational summary ──────────────────────────────────────── */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[rgba(255,255,255,0.08)] shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 flex-1 min-w-0">
            {[
              { label: 'Active',      value: activeCount,             icon: AlertTriangle, color: 'var(--neon-blue)'   },
              { label: 'Critical',    value: criticalCount,           icon: Shield,        color: 'var(--neon-red)'    },
              { label: 'Unassigned',  value: unassignedCount,         icon: Clock,         color: 'var(--neon-amber)'  },
              { label: 'Rescued',     value: rescuedCount,            icon: CheckCircle,   color: 'var(--neon-green)'  },
              { label: 'Responders',  value: activeResponders.length, icon: Radio,         color: 'var(--neon-violet)' },
              { label: 'Evac. Attn.', value: centersAttention,        icon: MapPin,        color: 'var(--neon-orange)' },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="glass rounded-xl px-3 py-2 flex items-center gap-2.5">
                <Icon size={15} style={{ color }} className="shrink-0 opacity-80" />
                <div>
                  <p className="text-base font-black leading-none" style={{ color }}>{value}</p>
                  <p className="text-[9px] text-slate-500 uppercase tracking-wider mt-0.5">{label}</p>
                </div>
              </div>
            ))}
          </div>
          {/* LIVE STATS control card */}
          <div className="glass rounded-xl px-3 py-2 shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider leading-none">Live Stats</p>
                <p className="text-[9px] text-slate-600 mt-0.5">
                  Today · {new Date().toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setShowHistory(v => !v)}
                  title="Daily report history"
                  className={`p-1 rounded-lg transition-all ${
                    showHistory
                      ? 'bg-[rgba(0,212,255,0.15)] text-[#00d4ff]'
                      : 'text-slate-500 hover:text-[#00d4ff] hover:bg-[rgba(0,212,255,0.08)]'
                  }`}
                >
                  <CalendarDays size={11} />
                </button>
                <button
                  onClick={sync}
                  disabled={syncing}
                  title="Refresh data"
                  className="p-1 rounded-lg text-slate-500 hover:text-[#00d4ff] hover:bg-[rgba(0,212,255,0.08)] transition-all disabled:opacity-40"
                >
                  <RefreshCw size={11} className={syncing ? 'animate-spin' : ''} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Map + Sidebar ─────────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Map — main content */}
        <div className="flex-1 min-h-[400px]">
          <MapContainer
            center={mapCenter}
            zoom={mapZoom}
            style={{ height: '100%' }}
            zoomControl={true}
          >
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OSM" />
            {selectedSOS && <FlyTo pos={selectedSOS} />}
            {adjustedReports.filter(r => r.lat && r.lng && r.rescue_status !== 'rescued').map(r => (
              <Marker key={r.id} position={[r.lat, r.lng]} icon={pinIcon(MAP_COLORS[r.priority], r.is_verified ?? r.verified)}>
                <Popup>
                  <div className="bg-[#0f172a] text-white text-xs p-3 rounded-xl min-w-[160px]">
                    <div className="flex items-center gap-2 mb-1">
                      <StatusBadge status={r.priority} />
                      {(r.is_verified ?? r.verified)
                        ? <span className="text-[10px] text-[#00d4ff]">✓ Verified</span>
                        : <span className="text-[10px] text-[#f59e0b]">Guest</span>
                      }
                    </div>
                    <p className="font-semibold">{r.name ?? 'Anonymous'}</p>
                    <p className="text-slate-400">{r.barangay}</p>
                  </div>
                </Popup>
              </Marker>
            ))}
            {/* Heatmap approximation via circles */}
            {adjustedReports.filter(r => r.lat && r.lng && ['CRITICAL', 'HIGH'].includes(r.priority) && r.rescue_status !== 'rescued').map(r => (
              <Circle key={`circle-${r.id}`} center={[r.lat, r.lng]} radius={150}
                pathOptions={{ color: `${MAP_COLORS[r.priority]}40`, fillColor: `${MAP_COLORS[r.priority]}15`, fillOpacity: 1, weight: 1 }} />
            ))}
            {/* Geographic clusters — K-means centroids (§4.5) */}
            {sosClusters.filter(cl => cl.count >= 2).map((cl, i) => (
              <Circle key={`cluster-${i}`}
                center={[cl.centroid[0], cl.centroid[1]]}
                radius={Math.min(2000, 300 * cl.count)}
                pathOptions={{
                  color: COLORS[cl.priority] ?? 'var(--neon-blue)',
                  fillColor: COLORS[cl.priority] ?? 'var(--neon-blue)',
                  fillOpacity: 0.07,
                  weight: 1.5,
                  dashArray: '6 4',
                }}
              >
                <Popup>
                  <div className="bg-[#0f172a] text-white text-xs p-3 rounded-xl min-w-[160px]">
                    <p className="font-bold mb-1" style={{ color: COLORS[cl.priority] ?? 'var(--neon-blue)' }}>
                      Geographic Cluster
                    </p>
                    <p>{cl.count} SOS · Priority: {cl.priority}</p>
                    {cl.barangays.length > 0 && (
                      <p className="text-slate-400 mt-1 text-[10px]">{cl.barangays.join(', ')}</p>
                    )}
                  </div>
                </Popup>
              </Circle>
            ))}
            {/* Evacuation centers */}
            {centers.filter(c => c.lat != null && c.lng != null).map(c => (
              <Marker key={`ec-${c.id}`} position={[c.lat, c.lng]} icon={shelterIcon(c.status)}>
                <Popup>
                  <div className="bg-[#0f172a] text-white text-xs p-3 rounded-xl min-w-[170px]">
                    <p className="font-bold text-[#22c55e] mb-1">⛺ {c.name}</p>
                    <p className="text-slate-400 mb-0.5">Brgy. {c.barangay}</p>
                    {c.capacity && <p className="text-slate-400 mb-0.5">Capacity: {c.capacity}</p>}
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                      c.status === 'open' ? 'bg-[rgba(34,197,94,0.15)] text-[#22c55e]' :
                      c.status === 'full' ? 'bg-[rgba(245,158,11,0.15)] text-[#f59e0b]' :
                                           'bg-[rgba(107,114,128,0.15)] text-[#9ca3af]'
                    }`}>{c.status?.toUpperCase() ?? 'UNKNOWN'}</span>
                  </div>
                </Popup>
              </Marker>
            ))}
            {/* Active responders */}
            {activeResponders.filter(r => r.lat && r.lng).map(r => (
              <Marker key={`resp-${r.id}`} position={[r.lat, r.lng]} icon={responderMarkerIcon()}>
                <Popup>
                  <div className="bg-[#0f172a] text-white text-xs p-2 rounded min-w-[140px]">
                    <p className="font-bold text-[#00d4ff]">{r.name}</p>
                    <p className="text-slate-400">{r.unit_name ?? '—'} · {r.assigned_zone ?? '—'}</p>
                    {r.last_seen_at && (
                      <p className="text-slate-500 text-[10px] mt-1">
                        Last seen: {new Date(r.last_seen_at).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

        {/* Sidebar stats */}
        <aside className="w-full lg:w-72 xl:w-80 glass border-t lg:border-t-0 lg:border-l border-[rgba(255,255,255,0.08)] flex flex-col overflow-hidden">

          {/* 1 — Live Stats (today only — resets at midnight, history saved) */}
          <div className="p-3 border-b border-[rgba(255,255,255,0.08)]">
            {/* Header row */}
            <div className="flex items-center justify-between mb-1">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Live Stats</p>
                <p className="text-[10px] text-slate-600">
                  Today · {new Date().toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setShowHistory(v => !v)}
                  title="Daily report history"
                  className={`p-1.5 rounded-lg transition-all ${
                    showHistory
                      ? 'bg-[rgba(0,212,255,0.15)] text-[#00d4ff]'
                      : 'text-slate-500 hover:text-[#00d4ff] hover:bg-[rgba(0,212,255,0.08)]'
                  }`}
                >
                  <CalendarDays size={12} />
                </button>
                <NeonButton size="sm" variant="ghost" onClick={sync} loading={syncing}>
                  <RefreshCw size={11} className={syncing ? 'animate-spin' : ''} />
                </NeonButton>
              </div>
            </div>

            {/* Today's stat cards */}
            <div className="grid grid-cols-2 gap-1.5 mb-2">
              <StatCard label="SOS Today"  value={todayReports.length}
                icon={Users}         color="var(--neon-blue)" className="!p-2.5 !gap-0.5 !rounded-xl" />
              <StatCard label="Critical"   value={todayReports.filter(r => r.priority === 'CRITICAL').length}
                icon={AlertTriangle} color="var(--neon-red)" className="!p-2.5 !gap-0.5 !rounded-xl" />
              <StatCard label="Rescued"    value={todayReports.filter(r => r.rescue_status === 'rescued').length}
                icon={CheckCircle}   color="var(--neon-green)" className="!p-2.5 !gap-0.5 !rounded-xl" />
              <StatCard label="Responders" value={activeResponders.length}
                icon={Radio}         color="var(--neon-violet)" className="!p-2.5 !gap-0.5 !rounded-xl" />
            </div>

            {/* Daily history panel — collapsible */}
            {showHistory && (
              <div className="border-t border-[rgba(255,255,255,0.06)] pt-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  📅 Daily Report History
                </p>
                {dailyHistory.length === 0 ? (
                  <p className="text-[10px] text-slate-600 py-1">
                    No history yet — data saves automatically on each sync.
                  </p>
                ) : (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
                    {dailyHistory.map(h => {
                      const isCurrentDay = h.date === todayStr()
                      return (
                        <div key={h.date}
                          className={`rounded-lg px-2.5 py-2 flex items-center justify-between border ${
                            isCurrentDay
                              ? 'bg-[rgba(0,212,255,0.06)] border-[rgba(0,212,255,0.2)]'
                              : 'glass border-[rgba(255,255,255,0.05)]'
                          }`}>
                          <div className="min-w-0">
                            <p className="text-[10px] font-semibold text-slate-200 truncate">
                              {h.label ?? h.date}
                            </p>
                            <p className="text-[9px] text-slate-500">
                              {isCurrentDay ? 'Today — live' : h.date}
                            </p>
                          </div>
                          <div className="flex gap-3 shrink-0 ml-2">
                            <div className="text-center">
                              <p className="text-xs font-black text-[#00d4ff]">{h.total}</p>
                              <p className="text-[9px] text-slate-600">SOS</p>
                            </div>
                            <div className="text-center">
                              <p className="text-xs font-black text-[#ef4444]">{h.critical}</p>
                              <p className="text-[9px] text-slate-600">Crit</p>
                            </div>
                            <div className="text-center">
                              <p className="text-xs font-black text-[#22c55e]">{h.rescued}</p>
                              <p className="text-[9px] text-slate-600">Res.</p>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2 — Weather Risk Widget */}
          {(weather || weatherError) && (
            <div className="px-3 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
              {weather && (
                <div className={`glass rounded-xl p-3 border ${
                  weather.riskLevel === 'EXTREME'  ? 'border-[rgba(239,68,68,0.4)]'  :
                  weather.riskLevel === 'HIGH'     ? 'border-[rgba(249,115,22,0.4)]' :
                  weather.riskLevel === 'MODERATE' ? 'border-[rgba(245,158,11,0.3)]' :
                                                     'border-[rgba(255,255,255,0.08)]'
                }`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider font-medium">
                      Weather Risk · {muni ?? 'Area'}
                    </p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      weather.riskLevel === 'EXTREME'  ? 'bg-[rgba(239,68,68,0.2)] text-[#ef4444]'  :
                      weather.riskLevel === 'HIGH'     ? 'bg-[rgba(249,115,22,0.2)] text-[#f97316]' :
                      weather.riskLevel === 'MODERATE' ? 'bg-[rgba(245,158,11,0.2)] text-[#f59e0b]' :
                                                         'bg-[rgba(34,197,94,0.2)] text-[#22c55e]'
                    }`}>{weather.riskLevel}</span>
                  </div>
                  <p className="text-xs text-white font-medium">{getWeatherLabel(weather.weatherCode)}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {weather.rainfall.toFixed(1)} mm/h · {weather.windSpeed.toFixed(0)} km/h wind
                  </p>
                  {weather.scoreBonus > 0 && (
                    <p className="text-[10px] text-[#f59e0b] mt-1 font-medium">
                      ⚠ Scores elevated +{weather.scoreBonus}
                    </p>
                  )}
                </div>
              )}
              {weatherError && (
                <div className="glass rounded-xl p-2.5 border border-[rgba(255,255,255,0.05)]">
                  <p className="text-[10px] text-slate-600">Weather data unavailable</p>
                </div>
              )}
            </div>
          )}

          {/* 3 — Resource Forecast Widget */}
          <div className="px-3 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
            {(() => {
              const f = resourceForecast
              const colorHex =
                f.alertLevel === 'OVERWHELMED' ? '#ef4444' :
                f.alertLevel === 'AT_RISK'     ? '#f97316' :
                f.alertLevel === 'ELEVATED'    ? '#f59e0b' : '#22c55e'
              const color =
                f.alertLevel === 'OVERWHELMED' ? 'var(--neon-red)' :
                f.alertLevel === 'AT_RISK'     ? 'var(--neon-orange)' :
                f.alertLevel === 'ELEVATED'    ? 'var(--neon-amber)' : 'var(--neon-green)'
              const pct = Math.min(f.loadRatio * 100, 100)
              return (
                <div className="glass rounded-xl p-3 border" style={{ borderColor: `${colorHex}40` }}>
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider font-medium">Resource Forecast</p>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: `${colorHex}20`, color }}>
                      {f.alertLevel}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mb-1.5">
                    <div className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, background: colorHex, boxShadow: `0 0 6px ${colorHex}60` }} />
                  </div>
                  <p className="text-[10px] text-slate-400 mb-1">
                    {f.activeLoad} active / {f.capacity} capacity · {f.onDutyCount} on duty
                  </p>
                  {f.alertLevel === 'OVERWHELMED' && (
                    <p className="text-[10px] font-bold text-[#ef4444]">At capacity — request reinforcements</p>
                  )}
                  {f.alertLevel === 'AT_RISK' && (
                    <p className="text-[10px] font-bold text-[#f97316]">
                      {f.minutesToOverwhelm != null ? `Overwhelmed in ~${f.minutesToOverwhelm} min` : 'Threshold approaching'}
                      {f.surging ? ' — surge' : ''}
                    </p>
                  )}
                  {f.alertLevel === 'ELEVATED' && (
                    <p className="text-[10px] text-[#f59e0b]">Load elevated — monitor rate</p>
                  )}
                  {f.alertLevel === 'NORMAL' && (
                    <p className="text-[10px] text-[#22c55e]">Capacity sufficient</p>
                  )}
                </div>
              )
            })()}
          </div>

          {/* 3b — Delay Alerts (ERDI) — collapsed accordion */}
          {(() => {
            const criticalDelays = adjustedReports
              .filter(r => !['rescued','cannot_reach'].includes(r.rescue_status))
              .map(r => ({ r, a: assessDelay(r, [], null, weather, agencyCtx) }))
              .filter(({ a }) => a.tier === 'CRITICAL_DELAY' || a.tier === 'DELAYED')
              .slice(0, 5)
            if (!criticalDelays.length) return null
            return (
              <div className="px-3 pb-2.5 border-b border-[rgba(255,255,255,0.08)]">
                <div className="rounded-xl p-2.5 border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)]">
                  <div className="flex items-center gap-1.5 mb-2">
                    <Clock size={11} className="text-[#f97316]" />
                    <p className="text-[10px] font-bold text-[#f97316] uppercase tracking-wider">Delay Alerts — {criticalDelays.length} incident{criticalDelays.length > 1 ? 's' : ''}</p>
                  </div>
                  <div className="space-y-1.5">
                    {criticalDelays.map(({ r, a }) => (
                      <div key={r.id} className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: tierColor(a.tier) }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] text-white truncate">{r.name ?? 'Unknown'} · {r.barangay}</p>
                        </div>
                        <span className="text-[9px] font-bold shrink-0" style={{ color: tierColor(a.tier) }}>
                          {tierLabel(a.tier)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )
          })()}

          {/* 4 — Recent Reports */}
          <div className="flex-1 overflow-y-auto p-3 min-h-0">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Recent Reports</p>
            <div className="space-y-1.5">
              {adjustedReports.filter(r => !r.dismissed).map(r => {
                const isSelected = selectedSOS && r.lat === selectedSOS[0] && r.lng === selectedSOS[1]
                const isRescued  = r.rescue_status === 'rescued'
                const dotColor   = isRescued ? 'var(--neon-green)' : COLORS[r.priority]
                const erdi       = isRescued ? null : assessDelay(r, [], null, weather, agencyCtx)
                return (
                  <div
                    key={r.id}
                    onClick={() => r.lat && r.lng && setSelectedSOS([r.lat, r.lng])}
                    className={`rounded-xl p-2 flex items-center gap-2 transition-all ${
                      r.lat && r.lng ? 'cursor-pointer hover:bg-[rgba(255,255,255,0.05)]' : ''
                    } ${isSelected
                      ? 'bg-[rgba(0,212,255,0.12)] border border-[rgba(0,212,255,0.3)]'
                      : 'glass'
                    }`}
                  >
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ background: dotColor, boxShadow: `0 0 6px ${dotColor}` }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-white truncate">{r.name ?? 'Anonymous'}</p>
                      <p className="text-[10px] text-slate-500">{r.barangay}</p>
                    </div>
                    {isRescued
                      ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(34,197,94,0.15)] border border-[rgba(34,197,94,0.3)] text-[#22c55e] font-semibold">Rescued</span>
                          <button
                            onClick={(e) => dismissReport(e, r.id)}
                            className="w-4 h-4 rounded flex items-center justify-center text-slate-500 hover:text-[#ef4444] hover:bg-[rgba(239,68,68,0.1)] transition-colors"
                            title="Remove"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      )
                      : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {erdi && (erdi.tier === 'CRITICAL_DELAY' || erdi.tier === 'DELAYED') && (
                            <Clock size={9} style={{ color: tierColor(erdi.tier) }} title={tierLabel(erdi.tier)} />
                          )}
                          <StatusBadge status={r.priority} className="text-[9px] !py-0.5 !px-1.5" />
                        </div>
                      )
                    }
                  </div>
                )
              })}
            </div>
          </div>

          {/* 5 — Map Legend */}
          <div className="p-3 border-t border-[rgba(255,255,255,0.08)]">
            <div className="flex flex-wrap gap-2.5">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full border-2 border-white/50" style={{ background: '#ef4444' }} />
                <span className="text-[10px] text-slate-400">Verified</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full border-2 border-dashed border-white/50" style={{ background: '#f97316' }} />
                <span className="text-[10px] text-slate-400">Guest</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 rounded bg-[#22c55e] flex items-center justify-center text-[9px]">⛺</div>
                <span className="text-[10px] text-slate-400">Evacuation</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full border-2 border-white bg-[#00d4ff]" style={{ boxShadow: '0 0 6px #00d4ff' }} />
                <span className="text-[10px] text-slate-400">Responder</span>
              </div>
            </div>
          </div>
        </aside>
        </div>{/* end map+sidebar row */}
      </div>
    </>
  )
}
