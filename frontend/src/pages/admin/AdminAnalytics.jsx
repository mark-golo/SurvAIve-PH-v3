import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, LineChart, Line, Legend,
} from 'recharts'
import {
  Brain, TrendingUp, AlertTriangle, Users,
  RefreshCw, WifiOff, Zap, Eye, ChevronDown, MapPin, Target,
} from 'lucide-react'

import { NeonButton } from '../../components/ui/NeonButton'
import { GlassCard } from '../../components/ui/GlassCard'
import api from '../../lib/api'
import { getNetworkOnline, probeBackend, invalidateProbeCache, onNetworkChange } from '../../lib/capacitor'
import { db } from '../../lib/db'
import { useAuthStore } from '../../store/auth'
import { analyzeZones, generateInsights } from '../../lib/ai/situationalAnalytics'

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="glass rounded-xl p-3 border border-[rgba(255,255,255,0.1)]">
      <p className="text-xs font-medium text-white mb-1">{label}</p>
      {payload.map(p => (
        <p key={p.name} className="text-xs" style={{ color: p.color }}>{p.name}: {p.value}</p>
      ))}
    </div>
  )
}

function MetricCard({ label, value, color }) {
  return (
    <div className="glass rounded-xl p-3">
      <p className="text-xl font-black" style={{ color }}>{value}</p>
      <p className="text-[10px] text-slate-500 mt-0.5 uppercase tracking-wider">{label}</p>
    </div>
  )
}

function InsightCard({ insight, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay }}
      className="glass rounded-xl p-3.5 border"
      style={{ borderColor: `${insight.color}35` }}
    >
      <div className="flex items-start gap-2.5">
        <span className="text-xl shrink-0 mt-0.5">{insight.icon}</span>
        <div>
          <p className="text-xs font-bold mb-1" style={{ color: insight.color }}>
            {insight.title}
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">{insight.body}</p>
        </div>
      </div>
    </motion.div>
  )
}

function ZoneBar({ zone, rank, isExpanded, onToggle }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, delay: rank * 0.04 }}
    >
      <button type="button" onClick={onToggle} className="w-full text-left group">
        <div className="flex items-center gap-3 py-2.5 px-1 hover:bg-[rgba(255,255,255,0.03)] rounded-xl transition-colors">
          <span className="text-[11px] font-black w-5 text-right shrink-0"
            style={{ color: zone.tagColor }}>{rank}</span>

          <div className="w-36 xl:w-44 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-white truncate">{zone.barangay}</span>
              {zone.isSurging && <Zap size={10} className="text-[#f97316] shrink-0" />}
            </div>
            <span
              className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
              style={{ background: `${zone.tagColor}20`, color: zone.tagColor }}
            >
              {zone.tag}
            </span>
          </div>

          <div className="flex-1 flex items-center gap-2">
            <div className="flex-1 h-2.5 bg-[rgba(255,255,255,0.06)] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${zone.widthPct}%`,
                  background: zone.tagColor,
                  boxShadow: `0 0 8px ${zone.tagColor}50`,
                }}
              />
            </div>
            <span className="text-xs font-black shrink-0"
              style={{ color: zone.tagColor, minWidth: '28px', textAlign: 'right' }}>
              {zone.total}
            </span>
          </div>

          <ChevronDown
            size={13}
            className="text-slate-500 shrink-0 transition-transform"
            style={{ transform: isExpanded ? 'rotate(180deg)' : 'none' }}
          />
        </div>
      </button>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            key="detail"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div
              className="mx-1 mb-2 rounded-xl p-3 border text-xs space-y-2"
              style={{ background: `${zone.tagColor}08`, borderColor: `${zone.tagColor}25` }}
            >
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: 'Total SOS',  value: zone.total,         color: 'var(--neon-blue)' },
                  { label: 'Unrescued',  value: zone.unrescued,     color: zone.tagColor },
                  { label: 'Critical',   value: zone.criticalCount,  color: 'var(--neon-red)' },
                  { label: 'Avg Score',  value: zone.avgScore,       color: 'var(--neon-amber)' },
                ].map(s => (
                  <div key={s.label} className="text-center">
                    <p className="font-black text-base" style={{ color: s.color }}>{s.value}</p>
                    <p className="text-[9px] text-slate-500 leading-tight">{s.label}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {zone.isSurging && (
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-[rgba(249,115,22,0.15)] border border-[rgba(249,115,22,0.3)] text-[#f97316] font-medium">
                    ⚡ Surging — {zone.recentCount} new in 30 min
                  </span>
                )}
                {zone.rescued > 0 && (
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-[rgba(34,197,94,0.15)] border border-[rgba(34,197,94,0.3)] text-[#22c55e] font-medium">
                    ✓ {zone.rescued} rescued
                  </span>
                )}
              </div>

              {zone.reviewCounts && (
                <div className="pt-1 border-t border-[rgba(255,255,255,0.06)]">
                  <p className="text-[9px] text-slate-500 uppercase tracking-wider mb-1 font-semibold">AI Review Status</p>
                  <div className="flex flex-wrap gap-1">
                    {zone.reviewCounts.unreviewed > 0 && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] font-medium">
                        ⏳ {zone.reviewCounts.unreviewed} Unreviewed
                      </span>
                    )}
                    {zone.reviewCounts.confirmed > 0 && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(34,197,94,0.15)] border border-[rgba(34,197,94,0.3)] text-[#22c55e] font-medium">
                        ✓ {zone.reviewCounts.confirmed} Confirmed
                      </span>
                    )}
                    {zone.reviewCounts.corrected > 0 && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(59,130,246,0.15)] border border-[rgba(59,130,246,0.3)] text-[#3b82f6] font-medium">
                        ✏ {zone.reviewCounts.corrected} Corrected
                      </span>
                    )}
                    {zone.reviewCounts.rejected > 0 && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(239,68,68,0.15)] border border-[rgba(239,68,68,0.3)] text-[#ef4444] font-medium">
                        ✗ {zone.reviewCounts.rejected} Rejected
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="pt-1 border-t border-[rgba(255,255,255,0.06)]">
                <p className="text-[9px] text-slate-500 uppercase tracking-wider mb-0.5 font-semibold">
                  🤖 AI Recommendation
                </p>
                <p className="text-[10px] text-slate-200 leading-relaxed">{zone.recommendation}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component — Analytics + AI Situational Awareness merged
// ─────────────────────────────────────────────────────────────────────────────

export function AdminAnalytics() {
  const { scope } = useAuthStore()
  const muni = scope?.municipality

  // Shared SOS data — feeds both Analytics charts and AI zone analysis
  const [reports,      setReports]      = useState([])
  const [loading,      setLoading]      = useState(true)
  const [syncing,      setSyncing]      = useState(false)
  const [offlineMode,  setOfflineMode]  = useState(false)
  const [snapshotAge,  setSnapshotAge]  = useState(null)
  const [expandedZone, setExpandedZone] = useState(null)
  const [lastFetchedAt, setLastFetchedAt] = useState(null)

  const load = async () => {
    setSyncing(true)
    try {
      const res = await api.get(muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos')
      setReports(res)
      setOfflineMode(false)
      setSnapshotAge(null)
      setLastFetchedAt(new Date())
    } catch {
      try {
        const cached = await db.getCachedReports()
        if (cached.length) {
          setReports(cached)
          setOfflineMode(true)
          const ts = Number(localStorage.getItem('cc-snapshot-ts') ?? 0)
          setSnapshotAge(ts || null)
        }
      } catch { /* no cache */ }
    }
    setLoading(false)
    setSyncing(false)
  }

  useEffect(() => { load() }, [])
  useEffect(() => {
    if (muni !== undefined) load()
  }, [muni])
  useEffect(() => {
    const goOnline = async () => {
      const reachable = await probeBackend()
      if (reachable) { invalidateProbeCache(); setOfflineMode(false); load() }
    }
    const goOffline = () => setOfflineMode(true)
    window.addEventListener('online',  goOnline)
    window.addEventListener('offline', goOffline)
    let capacitorHandle = null
    const capSub = onNetworkChange(async connected => {
      if (connected) {
        const reachable = await probeBackend()
        if (reachable) { invalidateProbeCache(); setOfflineMode(false); load() }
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

  // Auto-recover every 30 s while offline
  useEffect(() => {
    if (!offlineMode) return
    const id = setInterval(async () => {
      const reachable = await probeBackend()
      if (reachable) { invalidateProbeCache(); setOfflineMode(false); load() }
    }, 30_000)
    return () => clearInterval(id)
  }, [offlineMode])

  // Bridge: sync immediately when AdminLayout's Realtime fires a new SOS
  useEffect(() => {
    const h = () => load()
    window.addEventListener('sos:new-insert', h)
    return () => window.removeEventListener('sos:new-insert', h)
  }, [])

  // Online polling fallback — refreshes analytics every 30 s
  useEffect(() => {
    if (offlineMode) return
    const id = setInterval(() => load(), 30_000)
    return () => clearInterval(id)
  }, [offlineMode])

  // AI-derived data
  const zones    = useMemo(() => analyzeZones(reports), [reports])
  const insights = useMemo(() => generateInsights(zones), [zones])

  // Analytics chart data (inline derivations from `reports`)
  const statusData = [
    { name: 'Rescued',  value: reports.filter(r => r.rescue_status === 'rescued').length,  color: 'var(--neon-green)' },
    { name: 'En Route', value: reports.filter(r => r.rescue_status === 'en_route').length, color: 'var(--neon-blue)' },
    { name: 'Pending',  value: reports.filter(r => !r.rescue_status || r.rescue_status === 'pending').length, color: 'var(--neon-red)' },
  ]

  const priorityData = [
    { range: 'Critical (80+)', count: reports.filter(r => (r.ai_priority_score ?? 0) >= 80).length, color: 'var(--neon-red)' },
    { range: 'High (60-79)',   count: reports.filter(r => { const s = r.ai_priority_score ?? 0; return s >= 60 && s < 80 }).length, color: 'var(--neon-orange)' },
    { range: 'Moderate (40)', count: reports.filter(r => { const s = r.ai_priority_score ?? 0; return s >= 40 && s < 60 }).length, color: 'var(--neon-amber)' },
    { range: 'Low (<40)',      count: reports.filter(r => (r.ai_priority_score ?? 50) < 40).length, color: 'var(--neon-green)' },
  ]

  const timeData = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i))
    const label   = DAYS[d.getDay()]
    const dateStr = d.toISOString().slice(0, 10)
    const dayRows = reports.filter(r => r.created_at?.slice(0, 10) === dateStr)
    return { day: label, verified: dayRows.filter(r => r.is_verified).length, guest: dayRows.filter(r => !r.is_verified).length }
  })

  const verifiedRate = reports.length ? Math.round(reports.filter(r => r.is_verified).length / reports.length * 100) : 0
  const guestRatio   = reports.length ? Math.round(reports.filter(r => !r.is_verified).length / reports.length * 100) : 0

  // AI display helpers
  const snapshotLabel = snapshotAge
    ? (() => {
        const mins = Math.round((Date.now() - snapshotAge) / 60000)
        return mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : `${Math.round(mins / 60)}h ago`
      })()
    : null

  const clusterCount   = zones.filter(z => z.tag === 'CRITICAL CLUSTER').length
  const surgeCount     = zones.filter(z => z.isSurging).length
  const totalUnrescued = zones.reduce((s, z) => s + z.unrescued, 0)

  if (loading) return (
    <div className="flex items-center justify-center h-64 text-slate-400 text-sm">
      <Brain size={16} className="mr-2 animate-pulse" /> Loading analytics…
    </div>
  )

  return (
    <>

      {/* Offline banner */}
      {offlineMode && (
        <div className="flex items-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-400">
          <WifiOff size={13} className="shrink-0" />
          <span>
            Offline mode — using locally cached SOS data.
            {snapshotLabel && <> Snapshot from <strong>{snapshotLabel}</strong>.</>}
          </span>
          <button onClick={load}
            className="ml-auto flex items-center gap-1 text-amber-300 hover:text-white transition-colors">
            <RefreshCw size={11} /> Retry
          </button>
        </div>
      )}

      <div className="p-4 space-y-4">

        {/* ── SECTION A: Analytics ──────────────────────────────────────────── */}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Victim Status pie */}
          <GlassCard>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Victim Status Distribution</p>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={statusData} cx="50%" cy="50%" innerRadius={55} outerRadius={80}
                  paddingAngle={3} dataKey="value">
                  {statusData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} stroke="rgba(255,255,255,0.1)" />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend formatter={v => <span style={{ color: 'var(--color-muted)', fontSize: '11px' }}>{v}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </GlassCard>

          {/* AI Priority histogram */}
          <GlassCard>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">AI Priority Distribution</p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={priorityData} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
                <XAxis dataKey="range" tick={{ fill: '#64748b', fontSize: 9 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {priorityData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </GlassCard>
        </div>

        {/* Reports Over Time */}
        <GlassCard>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Reports Over Time (Last 7 Days)</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={timeData} margin={{ top: 4, right: 16, bottom: 0, left: -20 }}>
              <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend formatter={v => <span style={{ color: 'var(--color-muted)', fontSize: '11px', textTransform: 'capitalize' }}>{v}</span>} />
              <Line type="monotone" dataKey="verified" stroke="var(--neon-blue)"  strokeWidth={2} dot={{ fill: 'var(--neon-blue)',  r: 3 }} />
              <Line type="monotone" dataKey="guest"    stroke="var(--neon-amber)" strokeWidth={2} dot={{ fill: 'var(--neon-amber)', r: 3 }} strokeDasharray="4 2" />
            </LineChart>
          </ResponsiveContainer>
        </GlassCard>

        {/* Key metrics */}
        <div className="grid grid-cols-2 gap-3">
          <MetricCard label="Verified Rate"  value={`${verifiedRate}%`} color="var(--neon-green)" />
          <MetricCard label="Total Reports"  value={reports.length}     color="var(--neon-blue)" />
        </div>

        {/* Spam indicator */}
        <GlassCard>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Spam / False Report Indicator</p>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-4 rounded-full bg-slate-700 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-[#22c55e] to-[#f59e0b]"
                style={{ width: `${guestRatio}%` }} />
            </div>
            <span className="text-sm font-bold text-[#f59e0b]">{guestRatio}%</span>
            <span className="text-xs text-slate-500">guest reports</span>
          </div>
          <p className="text-xs text-slate-500 mt-2">Ratio below 60% is acceptable. High guest ratio may indicate spam activity.</p>
        </GlassCard>

        {/* ── SECTION B: AI-Assisted Situational Awareness ─────────────────── */}

        <div className="flex items-center gap-3 pt-2">
          <div className="h-px flex-1 bg-[rgba(255,255,255,0.06)]" />
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">AI-Assisted Situational Awareness</span>
          <div className="h-px flex-1 bg-[rgba(255,255,255,0.06)]" />
        </div>

        {/* Brain header + refresh */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Brain size={18} className="text-violet-400" />
              <h2 className="text-sm font-black text-white">AI-Assisted Situational Awareness</h2>
            </div>
            <p className="text-[11px] text-slate-400">
              Aggregating {reports.length} SOS report{reports.length !== 1 ? 's' : ''} across {zones.length} barangay{zones.length !== 1 ? 's' : ''} · {muni ?? 'All municipalities'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            {!offlineMode && lastFetchedAt && (
              <span className="text-[10px] text-slate-500">
                Last refreshed {lastFetchedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <NeonButton size="sm" variant="ghost" onClick={load} loading={syncing}>
              <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
              <span className="ml-1.5">Refresh</span>
            </NeonButton>
          </div>
        </div>

        {/* 4 stat tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Total Zones',       value: zones.length,   icon: MapPin,        color: 'var(--neon-blue)' },
            { label: 'Critical Clusters', value: clusterCount,   icon: AlertTriangle,  color: 'var(--neon-red)' },
            { label: 'Surge Zones',       value: surgeCount,     icon: TrendingUp,     color: 'var(--neon-orange)' },
            { label: 'Awaiting Rescue',   value: totalUnrescued, icon: Users,          color: 'var(--neon-amber)' },
          ].map(s => (
            <div key={s.label}
              className="glass rounded-xl p-3 border border-[rgba(255,255,255,0.06)] flex items-center gap-3">
              <s.icon size={20} style={{ color: s.color }} className="shrink-0" />
              <div>
                <p className="text-lg font-black" style={{ color: s.color }}>{s.value}</p>
                <p className="text-[10px] text-slate-500 leading-tight">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Empty state */}
        {zones.length === 0 && (
          <div className="glass rounded-2xl p-8 text-center border border-[rgba(255,255,255,0.06)]">
            <Eye size={28} className="text-slate-600 mx-auto mb-3" />
            <p className="text-sm text-slate-400 font-medium">No SOS reports received yet</p>
            <p className="text-xs text-slate-600 mt-1">Situational analysis will appear as reports come in</p>
          </div>
        )}

        {zones.length > 0 && (
          <>
            {/* ── SECTION C: Zone Analysis ─────────────────────────────────── */}

            <GlassCard>
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-semibold text-[#00d4ff] uppercase tracking-wider">
                  SOS Cluster Map — By Barangay
                </p>
                <p className="text-[10px] text-slate-500">Tap any zone to expand</p>
              </div>

              <div className="flex items-center gap-3 px-1 mb-2">
                <span className="text-[9px] text-slate-600 uppercase w-5 text-right shrink-0">#</span>
                <span className="text-[9px] text-slate-600 uppercase w-36 xl:w-44 shrink-0">Barangay</span>
                <span className="text-[9px] text-slate-600 uppercase flex-1">SOS Volume</span>
                <span className="text-[9px] text-slate-600 uppercase shrink-0 w-4" />
              </div>

              <div className="divide-y divide-[rgba(255,255,255,0.04)]">
                {zones.map((zone, i) => (
                  <ZoneBar
                    key={zone.barangay}
                    zone={zone}
                    rank={i + 1}
                    isExpanded={expandedZone === zone.barangay}
                    onToggle={() => setExpandedZone(
                      expandedZone === zone.barangay ? null : zone.barangay
                    )}
                  />
                ))}
              </div>
            </GlassCard>

            {/* Legend */}
            <div className="glass rounded-xl px-4 py-3 flex flex-wrap gap-x-5 gap-y-2">
              {[
                { tag: 'CRITICAL CLUSTER', color: 'var(--neon-red)', desc: '8+ SOS or 50%+ Critical' },
                { tag: 'SURGE ZONE',       color: 'var(--neon-orange)', desc: '3+ reports in 30 min' },
                { tag: 'HIGH RISK',        color: 'var(--neon-amber)', desc: '3+ SOS or avg score ≥65' },
                { tag: 'ACTIVE',           color: 'var(--neon-green)', desc: '1–2 SOS, standard response' },
              ].map(l => (
                <div key={l.tag} className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: l.color }} />
                  <span className="text-[10px] font-semibold" style={{ color: l.color }}>{l.tag}</span>
                  <span className="text-[10px] text-slate-500">— {l.desc}</span>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-2 italic px-1">
              Zone classifications are derived from AI-scored SOS reports and may not reflect verified ground conditions. Confirm with field personnel before acting.
            </p>

            {/* ── SECTION D: AI Insights ───────────────────────────────────── */}

            <div className="flex items-center gap-3 pt-2">
              <div className="h-px flex-1 bg-[rgba(255,255,255,0.06)]" />
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">AI Insights</span>
              <div className="h-px flex-1 bg-[rgba(255,255,255,0.06)]" />
            </div>

            {/* AI engine notice */}
            <div className="glass rounded-xl px-4 py-3 border border-[rgba(139,92,246,0.2)] flex items-center gap-3">
              <div>
                <p className="text-xs font-semibold text-violet-300">AI Analysis Engine — Offline</p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Insights are generated locally from aggregated SOS data. No cloud connectivity required.
                  Analysis updates in real-time as new reports arrive.
                </p>
              </div>
            </div>

            {/* Insight cards */}
            <div className="space-y-3">
              {insights.map((insight, i) => (
                <InsightCard key={insight.type} insight={insight} delay={i * 0.07} />
              ))}
            </div>

            {/* Rescue resource allocation */}
            <GlassCard>
              <p className="text-xs font-semibold text-[#00d4ff] uppercase tracking-wider mb-3">
                Recommended Rescue Resource Allocation
              </p>
              <div className="space-y-2">
                {zones.filter(z => z.unrescued > 0).slice(0, 6).map((zone, i) => {
                  const resources =
                    zone.tag === 'CRITICAL CLUSTER' ? 'All available teams + medical unit' :
                    zone.tag === 'SURGE ZONE'       ? '2–3 rescue teams + standby unit' :
                    zone.tag === 'HIGH RISK'        ? '1–2 rescue teams' :
                                                      '1 rescue team'
                  return (
                    <div key={zone.barangay}
                      className="flex items-center gap-3 py-2 border-b border-[rgba(255,255,255,0.04)] last:border-0">
                      <span className="text-xs font-black w-5 text-right shrink-0"
                        style={{ color: zone.tagColor }}>{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{zone.barangay}</p>
                        <p className="text-[10px] text-slate-500">{zone.unrescued} unrescued · {zone.tag}</p>
                      </div>
                      <p className="text-[10px] text-slate-300 text-right shrink-0 max-w-[140px] leading-tight">
                        {resources}
                      </p>
                    </div>
                  )
                })}
              </div>
            </GlassCard>

            {/* Evacuation priorities */}
            <GlassCard>
              <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-3">
                Potential Evacuation Priorities
              </p>
              <div className="space-y-1.5">
                {[...zones]
                  .sort((a, b) => b.evacScore - a.evacScore)
                  .filter(z => z.unrescued > 0)
                  .slice(0, 5)
                  .map((zone, i) => (
                    <div key={zone.barangay} className="flex items-center gap-3">
                      <span className="text-xs font-black w-5 text-right shrink-0 text-violet-400">{i + 1}</span>
                      <div className="flex-1 h-2 bg-[rgba(255,255,255,0.05)] rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-[#00d4ff]"
                          style={{ width: `${Math.round((zone.evacScore / zones[0].evacScore) * 100)}%` }} />
                      </div>
                      <div className="min-w-[100px] text-right">
                        <p className="text-xs font-semibold text-white">{zone.barangay}</p>
                        <p className="text-[10px] text-slate-500">{zone.unrescued} people</p>
                      </div>
                    </div>
                  ))}
              </div>
            </GlassCard>
          </>
        )}

      </div>
    </>
  )
}
