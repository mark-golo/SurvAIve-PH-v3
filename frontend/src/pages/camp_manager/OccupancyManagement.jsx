import { useState, useEffect, useCallback } from 'react'
import { Layers, LogIn, LogOut, TrendingUp } from 'lucide-react'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import api from '../../lib/api'

function Tab({ active, onClick, children }) {
  return (
    <button onClick={onClick}
      className={`px-4 py-2 text-sm font-semibold rounded-xl transition-all ${active ? 'bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b]' : 'text-slate-400 hover:text-white'}`}>
      {children}
    </button>
  )
}

export default function OccupancyManagement() {
  const { activeCenterId, centers } = useCamp()
  const [tab, setTab]           = useState('overview')
  const [records, setRecords]   = useState([])
  const [loading, setLoading]   = useState(true)
  const center = centers.find(c => c.id === activeCenterId)

  const load = useCallback(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    api.get(`/evacuee_registrations?center_id=${activeCenterId}`)
      .then(d => setRecords(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false))
  }, [activeCenterId])

  useEffect(() => { load() }, [load])

  if (!activeCenterId) return (
    <div className="p-4 sm:p-6"><EmptyState icon={Layers} title="No center selected" /></div>
  )

  const capacity   = center?.capacity ?? 0
  const present    = records.filter(r => !r.departure_at)
  const departed   = records.filter(r => !!r.departure_at)
  const today      = new Date().toDateString()
  const arrivals   = records.filter(r => r.created_at && new Date(r.created_at).toDateString() === today)
  const departures = departed.filter(r => r.departure_at && new Date(r.departure_at).toDateString() === today)
  const pct        = capacity > 0 ? Math.min(100, Math.round((present.length / capacity) * 100)) : 0

  const listFor = tab === 'arrivals' ? arrivals : tab === 'departures' ? departures : null

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-3xl mx-auto">
      {/* Capacity bar */}
      <div className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl p-5">
        <div className="flex justify-between items-end mb-2">
          <span className="text-xs text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><TrendingUp size={12} />Current Occupancy</span>
          <span className="text-2xl font-black text-white">{present.length}<span className="text-sm font-normal text-slate-500">/{capacity}</span></span>
        </div>
        <div className="h-3 bg-[rgba(255,255,255,0.08)] rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${pct > 85 ? 'bg-red-500' : pct > 60 ? 'bg-amber-500' : 'bg-green-500'}`}
            style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-slate-500 mt-1">{pct}% full</p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { icon: LogIn,  label: 'Today Arrivals',   value: arrivals.length,   color: 'blue' },
          { icon: LogOut, label: 'Today Departures', value: departures.length, color: 'green' },
          { icon: Layers, label: 'Currently Present', value: present.length,  color: 'amber' },
          { icon: Layers, label: 'Total Registered', value: records.length,   color: 'slate' },
        ].map(({ icon: Icon, label, value, color }) => {
          const c = { blue:'text-[#38bdf8] bg-[rgba(56,189,248,0.08)]', green:'text-[#4ade80] bg-[rgba(74,222,128,0.08)]', amber:'text-[#f59e0b] bg-[rgba(245,158,11,0.08)]', slate:'text-slate-400 bg-[rgba(255,255,255,0.05)]' }[color]
          return (
            <div key={label} className={`glass rounded-xl border border-[rgba(255,255,255,0.08)] p-4 ${c}`}>
              <Icon size={15} className="mb-2" />
              <p className="text-xl font-black text-white">{value}</p>
              <p className="text-xs opacity-60">{label}</p>
            </div>
          )
        })}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 flex-wrap">
        <Tab active={tab==='overview'}    onClick={() => setTab('overview')}>Overview</Tab>
        <Tab active={tab==='arrivals'}    onClick={() => setTab('arrivals')}>Today Arrivals</Tab>
        <Tab active={tab==='departures'}  onClick={() => setTab('departures')}>Today Departures</Tab>
      </div>

      {loading ? <LoadingState /> : tab === 'overview' ? (
        <div className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.08)] text-xs text-slate-500 uppercase">
                <th className="text-left px-4 py-3">Name</th>
                <th className="text-left px-4 py-3 hidden sm:table-cell">Arrived</th>
                <th className="text-left px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {present.slice(0, 50).map(r => (
                <tr key={r.id} className="border-b border-[rgba(255,255,255,0.05)]">
                  <td className="px-4 py-3 text-white">{r.full_name}</td>
                  <td className="px-4 py-3 text-slate-400 hidden sm:table-cell">{r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-3"><span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full">Present</span></td>
                </tr>
              ))}
              {present.length > 50 && <tr><td colSpan={3} className="px-4 py-3 text-xs text-slate-500">+{present.length - 50} more…</td></tr>}
            </tbody>
          </table>
        </div>
      ) : listFor?.length === 0 ? (
        <EmptyState icon={tab === 'arrivals' ? LogIn : LogOut} title={`No ${tab} today`} />
      ) : (
        <div className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.08)] text-xs text-slate-500 uppercase">
                <th className="text-left px-4 py-3">Name</th>
                <th className="text-left px-4 py-3">{tab === 'arrivals' ? 'Arrived At' : 'Departed At'}</th>
              </tr>
            </thead>
            <tbody>
              {listFor?.map(r => (
                <tr key={r.id} className="border-b border-[rgba(255,255,255,0.05)]">
                  <td className="px-4 py-3 text-white">{r.full_name}</td>
                  <td className="px-4 py-3 text-slate-400">
                    {tab === 'arrivals'
                      ? (r.created_at ? new Date(r.created_at).toLocaleTimeString() : '—')
                      : (r.departure_at ? new Date(r.departure_at).toLocaleTimeString() : '—')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
