import { useState, useEffect, useCallback } from 'react'
import { Heart, Search, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import api from '../../lib/api'

const NEED_KEYS = [
  ['needs_food','Food'], ['needs_water','Water'], ['needs_medical','Medical'],
  ['needs_psychosocial','Psychosocial'], ['needs_clothing','Clothing'],
  ['needs_bedding','Bedding'], ['needs_hygiene','Hygiene'],
]

function NeedsBadge({ label }) {
  return <span className="text-[10px] bg-[rgba(245,158,11,0.15)] text-[#f59e0b] border border-[rgba(245,158,11,0.2)] px-2 py-0.5 rounded-full">{label}</span>
}

export default function WelfareAssistance() {
  const { activeCenterId } = useCamp()
  const [records, setRecords]   = useState([])
  const [loading, setLoading]   = useState(true)
  const [search, setSearch]     = useState('')
  const [filter, setFilter]     = useState('all')
  const [expanded, setExpanded] = useState(null)

  const load = useCallback(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    api.get(`/evacuee_registrations?center_id=${activeCenterId}`)
      .then(d => setRecords(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false))
  }, [activeCenterId])

  useEffect(() => { load() }, [load])

  const withNeeds = records.filter(r => NEED_KEYS.some(([k]) => r[k]))

  const filtered = withNeeds.filter(r => {
    const nameOk = !search || r.full_name?.toLowerCase().includes(search.toLowerCase())
    const filterOk = filter === 'all' || r[filter]
    return nameOk && filterOk
  })

  if (!activeCenterId) return (
    <div className="p-4 sm:p-6"><EmptyState icon={Heart} title="No center selected" /></div>
  )

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {NEED_KEYS.slice(0, 4).map(([k, l]) => {
          const count = records.filter(r => r[k]).length
          return (
            <button key={k} onClick={() => setFilter(filter === k ? 'all' : k)}
              className={`glass rounded-xl border p-3 text-left transition-all ${filter === k ? 'border-[rgba(245,158,11,0.4)] bg-[rgba(245,158,11,0.08)]' : 'border-[rgba(255,255,255,0.08)]'}`}>
              <p className="text-xl font-black text-white">{count}</p>
              <p className="text-xs text-slate-500">{l}</p>
            </button>
          )
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search evacuees with needs…"
          className="w-full pl-9 pr-4 py-2.5 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none" />
      </div>

      {loading ? <LoadingState /> : filtered.length === 0 ? (
        <EmptyState icon={Heart} title="No welfare records" message="Evacuees with flagged needs appear here." />
      ) : (
        <div className="space-y-2">
          {filtered.map(r => {
            const needs = NEED_KEYS.filter(([k]) => r[k]).map(([, l]) => l)
            const isOpen = expanded === r.id
            return (
              <div key={r.id} className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl overflow-hidden">
                <button onClick={() => setExpanded(isOpen ? null : r.id)}
                  className="w-full flex items-center gap-4 px-5 py-3.5 hover:bg-[rgba(255,255,255,0.03)] text-left transition-all">
                  <div className="w-8 h-8 rounded-xl bg-[rgba(245,158,11,0.1)] flex items-center justify-center shrink-0">
                    <Heart size={14} className="text-[#f59e0b]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-white text-sm">{r.full_name}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {needs.map(n => <NeedsBadge key={n} label={n} />)}
                    </div>
                  </div>
                  {r.needs_medical && <AlertTriangle size={13} className="text-red-400 shrink-0" />}
                  {isOpen ? <ChevronUp size={14} className="text-slate-500 shrink-0" /> : <ChevronDown size={14} className="text-slate-500 shrink-0" />}
                </button>

                {isOpen && (
                  <div className="border-t border-[rgba(255,255,255,0.08)] px-5 py-4 space-y-2 text-sm">
                    {r.medical_conditions && <p className="text-slate-400"><span className="text-white font-medium">Medical: </span>{r.medical_conditions}</p>}
                    {r.allergies && <p className="text-slate-400"><span className="text-white font-medium">Allergies: </span>{r.allergies}</p>}
                    {r.medications && <p className="text-slate-400"><span className="text-white font-medium">Medications: </span>{r.medications}</p>}
                    {r.mobility_needs && <p className="text-slate-400"><span className="text-white font-medium">Mobility: </span>{r.mobility_needs}</p>}
                    {r.injury_notes && <p className="text-slate-400"><span className="text-white font-medium">Injury: </span>{r.injury_notes}</p>}
                    {r.needs_other && <p className="text-slate-400"><span className="text-white font-medium">Other: </span>{r.needs_other}</p>}
                    {r.is_pregnant && <p className="text-pink-400 text-xs">⚠ Pregnant</p>}
                    {r.has_infants && <p className="text-blue-400 text-xs">⚠ Has infants</p>}
                    {r.is_older_adult && <p className="text-purple-400 text-xs">⚠ Older adult (60+)</p>}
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
