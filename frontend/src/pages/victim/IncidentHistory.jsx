import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Clock, ChevronRight, Map, Sparkles, Settings, Home, MessageSquare, RefreshCw } from 'lucide-react'
import { MobileNavBar, TopBar } from '../../components/ui/NavBar'
import { useAuthStore } from '../../store/auth'
import { getVictimTheme } from '../../lib/victimTheme'
import { getNetworkOnline, onNetworkChange } from '../../lib/capacitor'
import api from '../../lib/api'
import { supabase } from '../../lib/supabase'
import { db } from '../../lib/db'
import { fmtSosId } from '../../lib/format'

const NAV = [
  { icon: Home,          label: 'Home',    path: '/home'     },
  { icon: MessageSquare, label: 'SOS',     path: '/sos'      },
  { icon: Map,           label: 'Map',     path: '/map'      },
  { icon: Sparkles,      label: 'AI',      path: '/assistant' },
  { icon: Settings,      label: 'Settings',path: '/settings' },
]

const RESCUE_STATUS_LABELS = {
  pending:       { label: 'Awaiting Acknowledgment', color: 'text-slate-400',  bg: 'bg-slate-700'    },
  acknowledged:  { label: 'Acknowledged',            color: 'text-amber-400',  bg: 'bg-amber-900/40' },
  en_route:      { label: 'In Progress',             color: 'text-blue-400',   bg: 'bg-blue-900/40'  },
  on_scene:      { label: 'In Progress',             color: 'text-violet-400', bg: 'bg-violet-900/40'},
  cannot_reach:  { label: 'In Progress',             color: 'text-amber-400',  bg: 'bg-amber-900/40' },
  rescued:       { label: 'Completed',               color: 'text-green-400',  bg: 'bg-green-900/40' },
}

const PRIORITY_LABELS = {
  CRITICAL: 'bg-red-900/40 text-red-400',
  HIGH:     'bg-orange-900/40 text-orange-400',
  MODERATE: 'bg-amber-900/40 text-amber-400',
  LOW:      'bg-slate-700 text-slate-400',
}

function priorityLabel(score) {
  if (score >= 80) return 'CRITICAL'
  if (score >= 60) return 'HIGH'
  if (score >= 40) return 'MODERATE'
  return 'LOW'
}

function fmtDate(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

const EMERGENCY_LABELS = {
  injured: 'Injured', trapped: 'Trapped', safe: 'Safe', missing: 'Missing', unknown: 'Unknown',
}

const AI_CATEGORY_LABELS = {
  mdrrmo: 'Disaster (MDRRMO)', hospital: 'Medical', bfp: 'Fire (BFP)',
  pnp: 'Crime / Security (PNP)', pcg: 'Maritime (PCG)',
}

export function IncidentHistory() {
  const navigate  = useNavigate()
  const location  = useLocation()
  const pageTitle    = location.state?.overrideTitle ?? 'Incident History'
  const isPostRescue = pageTitle === 'Post-Rescue Feedback'
  const [reviewedIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('survAIve-reviewed-sos') || '[]')) }
    catch { return new Set() }
  })
  const { user }  = useAuthStore()
  const [isLight] = useState(() => getVictimTheme() === 'light')
  const [isOnline, setIsOnline] = useState(getNetworkOnline())
  useEffect(() => {
    const h = onNetworkChange(connected => setIsOnline(connected))
    return () => { h.then(handle => handle.remove()).catch(() => {}) }
  }, [])
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState(location.state?.overrideTab ?? 'all')
  const [reloadKey, setReloadKey] = useState(0)

  async function load() {
    setLoading(true)
    try {
      let rows = []

      // Stage A — authenticated victim path
      try {
        const data = await api.get('/sos/mine')
        rows = Array.isArray(data) ? data : []
      } catch {}

      // Stage B — guest victim: query Supabase by mesh_packet_id from IndexedDB
      if (rows.length === 0 && isOnline) {
        try {
          const local = await db.getAllSOS()
          const meshIds = local.map(r => r.mesh_packet_id ?? r.meshPacketId).filter(Boolean)
          if (meshIds.length > 0) {
            const { data } = await supabase
              .from('sos_reports')
              .select('*')
              .in('mesh_packet_id', meshIds)
              .order('created_at', { ascending: false })
            if (Array.isArray(data) && data.length > 0) {
              rows = data.map(r => ({
                ...r,
                rescue_status: (r.rescue_status === 'pending' && r.confirmed_by_name && !r.confirmed_at)
                  ? 'acknowledged' : r.rescue_status,
              }))
            }
          }
          // Stage C — unsynced local records only
          if (rows.length === 0 && local.length > 0) {
            rows = local.map(r => ({
              ...r,
              rescue_status: r.rescue_status ?? 'pending',
              created_at: r.timestamp
                ? new Date(r.timestamp).toISOString()
                : new Date(r.createdAt ?? Date.now()).toISOString(),
            }))
          }
        } catch {}
      }

      // Also include unsynced local records not yet on the server
      // (authenticated users may have offline SOS alongside confirmed server records)
      if (isOnline) {
        try {
          const allLocal = await db.getAllSOS()
          const serverIds     = new Set(rows.map(r => r.id).filter(Boolean))
          const serverPackets = new Set(rows.map(r => r.mesh_packet_id).filter(Boolean))
          const localOnly = allLocal
            .filter(p =>
              !serverIds.has(p.id) &&
              !serverPackets.has(p.mesh_packet_id ?? p.meshPacketId)
            )
            .map(p => ({
              ...p,
              rescue_status: p.rescue_status ?? 'pending',
              created_at: p.timestamp
                ? new Date(p.timestamp).toISOString()
                : new Date(p.createdAt ?? Date.now()).toISOString(),
            }))
          rows = [...rows, ...localOnly]
        } catch {}
      }
      setReports(rows)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [reloadKey, isOnline])

  // Auto-refresh so completed rescues appear without manual navigation
  useEffect(() => {
    if (!isOnline) return
    const poll = setInterval(() => setReloadKey(k => k + 1), 15_000)
    return () => clearInterval(poll)
  }, [isOnline])

  const filtered = useMemo(() => {
    if (isPostRescue) return reports.filter(r => r.rescue_status === 'rescued')
    switch (tab) {
      case 'active':    return reports.filter(r => r.rescue_status !== 'rescued' && !r.dismissed)
      case 'completed': return reports.filter(r => r.rescue_status === 'rescued' || r.dismissed)
      case 'awaiting':  return reports.filter(r => ['pending','acknowledged'].includes(r.rescue_status))
      default:          return reports
    }
  }, [reports, tab, isPostRescue])

  const tabs = [
    { key: 'all',       label: 'All' },
    { key: 'active',    label: 'Active' },
    { key: 'awaiting',  label: 'Acknowledged' },
    { key: 'completed', label: 'Completed' },
  ]

  return (
    <div className={`h-screen flex flex-col bg-mesh overflow-hidden${isLight ? ' light-theme' : ''}`}>
      <TopBar title={pageTitle} onBack />

      {!isPostRescue && (
        <div className="flex gap-1 px-4 pt-3 pb-1 overflow-x-auto shrink-0">
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                tab === t.key
                  ? 'bg-[rgba(0,212,255,0.15)] text-[#00d4ff] border border-[rgba(0,212,255,0.3)]'
                  : 'text-slate-400 border border-transparent hover:text-white'
              }`}>
              {t.label}
            </button>
          ))}
          <button onClick={load} className="ml-auto text-slate-500 hover:text-[#00d4ff] transition-colors">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      )}
      {isPostRescue && (
        <div className="flex justify-end px-4 pt-3 pb-1 shrink-0">
          <button onClick={load} className="text-slate-500 hover:text-[#00d4ff] transition-colors">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-4 pb-nav space-y-2 pt-2">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 rounded-full border-2 border-[#00d4ff] border-t-transparent animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 mt-12 text-slate-500">
            <Clock size={28} />
            <p className="text-sm text-center">
              {tab === 'all' ? 'No SOS reports found.' : `No ${tab} incidents.`}
            </p>
          </div>
        ) : (
          filtered.map(r => {
            const st    = RESCUE_STATUS_LABELS[r.rescue_status] ?? { label: r.rescue_status, color: 'text-slate-400', bg: 'bg-slate-700' }
            const pLbl  = priorityLabel(r.ai_priority_score ?? 50)
            const feedbackEligible = isPostRescue && r.rescue_status === 'rescued'
            return (
              <button key={r.id} onClick={() => navigate(`/sos/${r.id}`, { state: { fromSection: pageTitle } })}
                className="w-full glass rounded-2xl p-4 border border-[rgba(255,255,255,0.06)]
                           hover:bg-[rgba(255,255,255,0.04)] active:scale-[0.99] transition-all text-left">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-xs font-mono text-slate-500">{fmtSosId(r.id)}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${PRIORITY_LABELS[pLbl]}`}>{pLbl}</span>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-semibold text-white">
                    {EMERGENCY_LABELS[r.status] ?? r.status}
                  </span>
                  {r.barangay && <span className="text-xs text-slate-500">· {r.barangay}</span>}
                </div>
                {(r.ai_classification || r.ai_review_status) && (
                  <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                    {r.ai_classification && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(0,212,255,0.08)] border border-[rgba(0,212,255,0.2)] text-[#00d4ff]">
                        {AI_CATEGORY_LABELS[r.ai_classification] ?? r.ai_classification}
                      </span>
                    )}
                    {r.ai_review_status && (
                      <span className={`text-[9px] ${
                        r.ai_review_status === 'confirmed' ? 'text-green-400' :
                        r.ai_review_status === 'corrected' ? 'text-blue-400' :
                        r.ai_review_status === 'rejected'  ? 'text-red-400'  : 'text-slate-400'
                      }`}>
                        {r.ai_review_status === 'unreviewed' ? 'Pending Review' : r.ai_review_status}
                      </span>
                    )}
                  </div>
                )}
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${st.bg} ${st.color}`}>
                      {st.label}
                    </span>
                    {feedbackEligible && (
                      reviewedIds.has(Number(r.id))
                        ? <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-900/30 text-green-400 font-semibold">Reviewed</span>
                        : <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-900/30 text-amber-400 font-semibold">Rate Response</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-slate-500">
                    <Clock size={11} />
                    {fmtDate(r.created_at)}
                    <ChevronRight size={13} className="text-slate-600 ml-1" />
                  </div>
                </div>
              </button>
            )
          })
        )}
      </main>

      <MobileNavBar items={NAV} />
    </div>
  )
}
