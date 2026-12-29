import { useState, useEffect } from 'react'
import { Users, Home, LogIn, LogOut, AlertTriangle, Package, TrendingUp } from 'lucide-react'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import api from '../../lib/api'

function StatCard({ icon: Icon, label, value, sub, color = 'amber' }) {
  const colors = {
    amber: 'text-[#f59e0b] bg-[rgba(245,158,11,0.1)] border-[rgba(245,158,11,0.2)]',
    blue:  'text-[#38bdf8] bg-[rgba(56,189,248,0.1)] border-[rgba(56,189,248,0.2)]',
    green: 'text-[#4ade80] bg-[rgba(74,222,128,0.1)] border-[rgba(74,222,128,0.2)]',
    red:   'text-[#f87171] bg-[rgba(248,113,113,0.1)] border-[rgba(248,113,113,0.2)]',
  }
  return (
    <div className={`glass rounded-2xl border p-5 ${colors[color]}`}>
      <div className="flex items-center gap-3 mb-2">
        <Icon size={18} />
        <span className="text-xs font-semibold uppercase tracking-wide opacity-70">{label}</span>
      </div>
      <p className="text-3xl font-black">{value ?? '—'}</p>
      {sub && <p className="text-xs opacity-60 mt-1">{sub}</p>}
    </div>
  )
}

export default function CampDashboard() {
  const { activeCenterId, centers } = useCamp()
  const [summary, setSummary]   = useState(null)
  const [loading, setLoading]   = useState(true)
  const [center, setCenter]     = useState(null)

  useEffect(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    const found = centers.find(c => c.id === activeCenterId)
    setCenter(found ?? null)

    api.get(`/evacuee_registrations?center_id=${activeCenterId}&summary=1`)
      .then(d => setSummary(d))
      .catch(() => setSummary(null))
      .finally(() => setLoading(false))
  }, [activeCenterId, centers])

  if (!activeCenterId) return (
    <div className="p-6">
      <EmptyState icon={Home} title="No center selected" message="Assign a center from the Admin panel to see dashboard data." />
    </div>
  )

  if (loading) return <LoadingState />

  const capacity    = center?.capacity ?? 0
  const occupancy   = summary?.total_registered ?? 0
  const pct         = capacity > 0 ? Math.min(100, Math.round((occupancy / capacity) * 100)) : 0
  const arrivals    = summary?.arrivals_today ?? 0
  const departures  = summary?.departures_today ?? 0
  const withNeeds   = summary?.needs_medical ?? 0

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      {center && (
        <div className="glass border border-[rgba(245,158,11,0.2)] rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[rgba(245,158,11,0.15)] flex items-center justify-center">
              <Home size={18} className="text-[#f59e0b]" />
            </div>
            <div>
              <p className="font-bold text-white text-sm">{center.name}</p>
              <p className="text-xs text-slate-400">{center.municipality}, {center.province}</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-2xl font-black text-[#f59e0b]">{pct}%</p>
              <p className="text-xs text-slate-500">{occupancy}/{capacity} occupancy</p>
            </div>
          </div>
          <div className="mt-3 h-2 bg-[rgba(255,255,255,0.08)] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${pct > 85 ? 'bg-red-500' : pct > 60 ? 'bg-amber-500' : 'bg-green-500'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users}        label="Total Evacuees"    value={occupancy}  sub="registered"       color="amber" />
        <StatCard icon={LogIn}        label="Arrivals Today"    value={arrivals}   sub="new registrations" color="blue" />
        <StatCard icon={LogOut}       label="Departures Today"  value={departures} sub="checked out"       color="green" />
        <StatCard icon={AlertTriangle} label="Medical Needs"    value={withNeeds}  sub="flagged evacuees"  color="red" />
      </div>

      {summary && (
        <div className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl p-5">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
            <TrendingUp size={13} />Needs Overview
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Food',         summary.needs_food],
              ['Water',        summary.needs_water],
              ['Medical',      summary.needs_medical],
              ['Psychosocial', summary.needs_psychosocial],
              ['Clothing',     summary.needs_clothing],
              ['Bedding',      summary.needs_bedding],
              ['Hygiene',      summary.needs_hygiene],
              ['Other',        summary.needs_other_count],
            ].map(([lbl, v]) => (
              <div key={lbl} className="text-center p-3 rounded-xl bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)]">
                <p className="text-xl font-black text-white">{v ?? 0}</p>
                <p className="text-xs text-slate-500">{lbl}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
