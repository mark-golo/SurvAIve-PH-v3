import { useState, useEffect, useRef, useMemo } from 'react'
import { getResponderTheme } from '../../lib/victimTheme'
import { useNavigate } from 'react-router-dom'
import { Geolocation } from '@capacitor/geolocation'
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Home, List, Map, Sparkles, Settings } from 'lucide-react'
import { TopBar, MobileNavBar } from '../../components/ui/NavBar'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { LoadingState } from '../../components/ui/LoadingState'
import api from '../../lib/api'
import { useAuthStore } from '../../store/auth'
import { supabase } from '../../lib/supabase'
import { clusterSOS } from '../../lib/kmeans'

const NAV = [
  { icon: Home,     label: 'Home',     path: '/responder'          },
  { icon: List,     label: 'Queue',    path: '/responder/queue'    },
  { icon: Map,      label: 'Map',      path: '/responder/map'      },
  { icon: Sparkles, label: 'AI',       path: '/responder/assistant' },
  { icon: Settings, label: 'Settings', path: '/responder/settings' },
]

const priorityColor = { CRITICAL: '#ef4444', HIGH: '#f97316', MODERATE: '#f59e0b', SAFE: '#22c55e' }

const numberedIcon = (num, color) => L.divIcon({
  className: '',
  html: `<div style="width:28px;height:28px;background:${color};border:2px solid white;border-radius:50%;
         display:flex;align-items:center;justify-content:center;color:white;font-weight:900;font-size:12px;
         box-shadow:0 0 10px ${color}">${num}</div>`,
  iconSize: [28, 28], iconAnchor: [14, 14],
})

const responderIcon = () => L.divIcon({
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

function haversineSimple(lat1, lng1, lat2, lng2) {
  const R = 6_371_000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function FlyTo({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.flyTo(pos, 15, { duration: 1.2 }) }, [pos])
  return null
}


export function FieldMap() {
  const navigate = useNavigate()
  const { scope } = useAuthStore()
  const [isLight] = useState(() => getResponderTheme() === 'light')
  const [centers, setCenters]   = useState([])
  const [assigned, setAssigned] = useState([])
  const [myPos, setMyPos]       = useState(null)
  const [gpsError, setGpsError] = useState(false)
  const [profile, setProfile]   = useState(null)
  const [mapLoading, setMapLoading] = useState(true)

  const activeAssigned = assigned.filter(v => v.rescue_status !== 'rescued' && v.lat != null && v.lng != null)
  const clusters = useMemo(() => clusterSOS(activeAssigned), [activeAssigned])
  const lastPushRef  = useRef(0)
  const lastCoordRef = useRef(null)

  const muni = scope?.municipality

  function loadCenters() {
    api.get(muni ? `/evacuation_centers?municipality=${encodeURIComponent(muni)}` : '/evacuation_centers')
      .then(rows => setCenters(Array.isArray(rows) ? rows : []))
      .catch(() => {})
  }

  useEffect(() => { loadCenters() }, [muni])

  useEffect(() => {
    api.get(muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos')
      .then(rows => setAssigned(rows.map((r, i) => ({
        id: r.id, lat: r.lat, lng: r.lng,
        priority: r.priority ?? 'LOW',
        ai_priority_score: r.ai_priority_score ?? 50,
        label: String(i + 1),
        name: r.name ?? 'Unknown',
        barangay: r.barangay ?? '',
        status: r.status ?? 'unknown',
        rescue_status: r.rescue_status ?? null,
      }))))
      .catch(() => setAssigned([]))
      .finally(() => setMapLoading(false))
  }, [muni])

  useEffect(() => {
    const ch = supabase.channel('fm-sos-status')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sos_reports' },
        () => {
          api.get(muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos')
            .then(rows => setAssigned(rows.map((r, i) => ({
              id: r.id, lat: r.lat, lng: r.lng,
              priority: r.priority ?? 'LOW',
              ai_priority_score: r.ai_priority_score ?? 50,
              label: String(i + 1),
              name: r.name ?? 'Unknown',
              barangay: r.barangay ?? '',
              status: r.status ?? 'unknown',
              rescue_status: r.rescue_status ?? null,
            }))))
            .catch(() => {})
        }
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_reports' },
        payload => {
          const r = payload.new
          setAssigned(prev => prev.map(x =>
            x.id === r.id ? { ...x, rescue_status: r.rescue_status } : x
          ))
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  // Polling fallback — keeps map markers fresh every 30 s
  useEffect(() => {
    const id = setInterval(() => {
      api.get(muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos')
        .then(rows => setAssigned(rows.map((r, i) => ({
          id: r.id, lat: r.lat, lng: r.lng,
          priority: r.priority ?? 'LOW',
          ai_priority_score: r.ai_priority_score ?? 50,
          label: String(i + 1),
          name: r.name ?? 'Unknown',
          barangay: r.barangay ?? '',
          status: r.status ?? 'unknown',
          rescue_status: r.rescue_status ?? null,
        }))))
        .catch(() => {})
    }, 30_000)
    return () => clearInterval(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muni])

  useEffect(() => {
    let watchId = null
    let active = true
    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      if (!active) return
      const contact = authUser?.user_metadata?.contact_number
      if (!contact) return
      supabase.from('responders')
        .select('id,unit_name,assigned_zone')
        .eq('contact_number', contact)
        .single()
        .then(({ data }) => {
          if (!active || !data) return
          setProfile(data)
          Geolocation.watchPosition({ enableHighAccuracy: true }, (pos, err) => {
            if (err) { setGpsError(true); return }
            const lat = pos.coords.latitude
            const lng = pos.coords.longitude
            setMyPos([lat, lng])
            const now = Date.now()
            const prev = lastCoordRef.current
            const dist = prev ? haversineSimple(prev[0], prev[1], lat, lng) : Infinity
            if (now - lastPushRef.current < 10_000 && dist < 10) return
            lastPushRef.current = now
            lastCoordRef.current = [lat, lng]
            supabase.from('responders')
              .update({ lat, lng, last_seen_at: new Date().toISOString() })
              .eq('contact_number', contact)
              .then(() => {}).catch(() => {})
          }).then(id => {
            if (!active) {
              // Cleanup ran before Promise resolved — clear the watch immediately
              Geolocation.clearWatch({ id }).catch(() => {})
            } else {
              watchId = id
            }
          })
        })
    })
    return () => {
      active = false
      if (watchId !== null) Geolocation.clearWatch({ id: watchId })
    }
  }, [])

  return (
    <div className={`min-h-screen bg-mesh flex flex-col pb-nav${isLight ? ' light-theme' : ''}`}>
      <TopBar title="Field Map" subtitle={profile?.assigned_zone ?? 'Field Map'} onBack />

      {gpsError && (
        <div className="mx-3 mt-2 flex items-center gap-2 px-3 py-2 rounded-xl bg-[rgba(245,158,11,0.12)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-xs">
          <span className="font-semibold">GPS unavailable</span>
          <span className="text-[#f59e0b]/70">— your position cannot be tracked. Check location permissions.</span>
        </div>
      )}

      {mapLoading && <LoadingState message="Loading map data…" />}

      {/* Map */}
      <div className="flex-1 mx-3 mt-2 mb-2 rounded-2xl overflow-hidden border border-[rgba(255,255,255,0.08)]" style={{ minHeight: '420px' }}>
        <MapContainer
          center={myPos ?? [9.852, 126.073]}
          zoom={14}
          style={{ height: '100%', minHeight: '420px', background: '#0a1628' }}
          zoomControl={false}
        >
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OSM" />
          {myPos && <FlyTo pos={myPos} />}

          {/* My position */}
          {myPos && (
            <Marker position={myPos} icon={responderIcon()}>
              <Popup>
                <div className="text-xs bg-[#0f172a] text-white p-2 rounded">
                  <strong>You</strong>{profile?.unit_name ? ` — ${profile.unit_name}` : ''}
                </div>
              </Popup>
            </Marker>
          )}

          {/* Assigned victims (rescued victims are excluded) */}
          {activeAssigned.map((v) => (
            <Marker key={v.id} position={[v.lat, v.lng]} icon={numberedIcon(v.label, priorityColor[v.priority])}>
              <Popup>
                <div className="bg-[#0f172a] text-white text-xs p-2 rounded min-w-[140px]">
                  <p className="font-bold">{v.name}</p>
                  <p className="text-slate-400">{v.barangay} · {v.status}</p>
                  <button
                    onClick={() => navigate(`/responder/rescue/${v.id}`)}
                    className="mt-1.5 text-[#00d4ff] text-[10px] hover:underline"
                  >View Details →</button>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Evacuation centers */}
          {centers.filter(c => c.lat != null && c.lng != null).map(c => (
            <Marker key={`ec-${c.id}`} position={[c.lat, c.lng]} icon={shelterIcon(c.status)}>
              <Popup>
                <div className="bg-[#0f172a] text-white text-xs p-3 rounded-xl min-w-[170px]">
                  <p className="font-bold text-[#22c55e] mb-1">⛺ {c.name}</p>
                  <p className="text-slate-400 mb-0.5">Brgy. {c.barangay}</p>
                  {c.capacity && <p className="text-slate-400 mb-0.5">Capacity: {c.capacity}</p>}
                  {c.contact_number && <p className="text-slate-400 mb-0.5">{c.contact_number}</p>}
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    c.status === 'open' ? 'bg-[rgba(34,197,94,0.15)] text-[#22c55e]' :
                    c.status === 'full' ? 'bg-[rgba(245,158,11,0.15)] text-[#f59e0b]' :
                                         'bg-[rgba(107,114,128,0.15)] text-[#9ca3af]'
                  }`}>{c.status.toUpperCase()}</span>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Range indicator */}
          {myPos && <Circle center={myPos} radius={300} pathOptions={{ color: 'rgba(0,212,255,0.3)', fillColor: 'rgba(0,212,255,0.05)', fillOpacity: 1 }} />}

          {/* Hotspot cluster overlays */}
          {clusters.map((cl, idx) => {
            const clusterColor = isLight
              ? { CRITICAL: '#b91c1c', HIGH: '#c2410c', MODERATE: '#92400e', LOW: '#15803d' }[cl.priority]
              : { CRITICAL: '#ef4444', HIGH: '#f97316', MODERATE: '#f59e0b', LOW: '#22c55e' }[cl.priority]
            return (
              <Circle
                key={`cluster-${idx}`}
                center={cl.centroid}
                radius={600}
                pathOptions={{
                  color: clusterColor,
                  fillColor: clusterColor,
                  fillOpacity: 0.08,
                  weight: 1.5,
                  dashArray: '6 4',
                }}
              >
                <Popup>
                  <div style={{ background: isLight ? '#f8fafc' : '#0f172a', color: isLight ? '#1e293b' : 'white' }} className="text-xs p-2 rounded min-w-[140px]">
                    <p className="font-bold" style={{ color: clusterColor }}>Hotspot Cluster {idx + 1}</p>
                    <p style={{ color: isLight ? '#475569' : '#94a3b8' }}>{cl.count} reports · {cl.priority}</p>
                    {cl.barangays.length > 0 && (
                      <p style={{ color: isLight ? '#64748b' : '#64748b' }} className="mt-0.5">{cl.barangays.slice(0, 2).join(', ')}</p>
                    )}
                  </div>
                </Popup>
              </Circle>
            )
          })}
        </MapContainer>
      </div>

      {/* Legend */}
      <div className="px-3 pb-2">
        <div className="glass rounded-xl p-3 flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-full bg-[#00d4ff]" style={{ boxShadow: '0 0 6px #00d4ff' }} />
            <span className="text-[10px] text-slate-400">You</span>
          </div>
          {Object.entries(priorityColor).slice(0, 3).map(([k, c]) => (
            <div key={k} className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full" style={{ background: c, boxShadow: `0 0 6px ${c}` }} />
              <span className="text-[10px] text-slate-400 capitalize">{k.toLowerCase()}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded bg-[#22c55e] flex items-center justify-center text-[9px]">⛺</div>
            <span className="text-[10px] text-slate-400">Evacuation</span>
          </div>
          {clusters.length > 0 && (
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full border-2 border-[#ef4444] opacity-60" style={{ borderStyle: 'dashed' }} />
              <span className="text-[10px] text-slate-400">Hotspot</span>
            </div>
          )}
          {assigned.length !== activeAssigned.length && (
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full bg-[#22c55e]" style={{ boxShadow: '0 0 6px #22c55e' }} />
              <span className="text-[10px] text-slate-400">{assigned.length - activeAssigned.length} Rescued</span>
            </div>
          )}
        </div>
      </div>

      <MobileNavBar items={NAV} />
    </div>
  )
}
