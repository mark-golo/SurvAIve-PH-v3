import { useState, useEffect, useCallback } from 'react'
import { Home, Users, AlertTriangle, Search } from 'lucide-react'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import api from '../../lib/api'

export default function HouseholdRecords() {
  const { activeCenterId } = useCamp()
  const [records, setRecords]   = useState([])
  const [loading, setLoading]   = useState(true)
  const [search, setSearch]     = useState('')
  const [expanded, setExpanded] = useState(null)

  const load = useCallback(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    api.get(`/evacuee_registrations?center_id=${activeCenterId}`)
      .then(d => setRecords(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false))
  }, [activeCenterId])

  useEffect(() => { load() }, [load])

  // Group by household_head_name
  const groups = {}
  for (const r of records) {
    const head = r.household_head_name || r.full_name
    if (!groups[head]) groups[head] = []
    groups[head].push(r)
  }

  const filtered = Object.entries(groups).filter(([head]) =>
    !search || head.toLowerCase().includes(search.toLowerCase())
  )

  if (!activeCenterId) return (
    <div className="p-4 sm:p-6"><EmptyState icon={Home} title="No center selected" description="Select a center to view household records." /></div>
  )

  return (
    <div className="p-4 sm:p-6">
      <div className="relative mb-6">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by household head…"
          className="w-full pl-9 pr-4 py-2.5 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none" />
      </div>

      {loading ? <LoadingState /> : filtered.length === 0 ? (
        <EmptyState icon={Home} title="No households found" />
      ) : (
        <div className="space-y-3">
          {filtered.map(([head, members]) => {
            const missing = members.flatMap(m => {
              const rawMm = m.missing_members
              if (Array.isArray(rawMm)) return rawMm
              if (typeof rawMm === 'string' && rawMm) { try { return JSON.parse(rawMm) } catch { return [] } }
              return []
            })
            const isExpanded = expanded === head
            return (
              <div key={head} className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl overflow-hidden">
                <button onClick={() => setExpanded(isExpanded ? null : head)}
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[rgba(255,255,255,0.03)] text-left transition-all">
                  <div className="w-9 h-9 rounded-xl bg-[rgba(245,158,11,0.1)] flex items-center justify-center">
                    <Home size={16} className="text-[#f59e0b]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-white text-sm truncate">{head}</p>
                    <p className="text-xs text-slate-500">{members.length} registered member{members.length !== 1 ? 's' : ''}</p>
                  </div>
                  {missing.length > 0 && (
                    <div className="flex items-center gap-1.5 text-xs text-red-400 bg-red-500/10 px-2 py-1 rounded-lg">
                      <AlertTriangle size={11} />{missing.length} missing
                    </div>
                  )}
                  <Users size={14} className="text-slate-500 shrink-0" />
                </button>

                {isExpanded && (
                  <div className="border-t border-[rgba(255,255,255,0.08)] px-5 py-4 space-y-3">
                    {members.map(m => (
                      <div key={m.id} className="flex items-start gap-3 p-3 rounded-xl bg-[rgba(255,255,255,0.03)]">
                        <div className="flex-1">
                          <p className="text-sm font-medium text-white">{m.full_name}</p>
                          <p className="text-xs text-slate-500">{m.age ? `Age ${m.age}` : ''}  {m.sex ? `· ${m.sex}` : ''}</p>
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${m.record_status === 'registered' ? 'bg-green-500/20 text-green-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                          {m.record_status}
                        </span>
                      </div>
                    ))}
                    {missing.length > 0 && (
                      <div className="mt-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                        <p className="text-xs font-bold text-red-400 mb-2 uppercase tracking-wide">Missing Members</p>
                        {missing.map((mm, i) => (
                          <p key={i} className="text-xs text-red-300">{mm.name ?? mm} — {mm.last_known_location ?? 'Unknown location'}</p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
