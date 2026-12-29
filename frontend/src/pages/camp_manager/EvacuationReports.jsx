import { useState, useEffect, useCallback } from 'react'
import { FileText, Users, Heart, Package, TrendingUp, Printer } from 'lucide-react'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import api from '../../lib/api'

const TABS = ['Census', 'Daily Activity', 'Needs Summary']

export default function EvacuationReports() {
  const { activeCenterId, centers } = useCamp()
  const [tab, setTab]           = useState(0)
  const [records, setRecords]   = useState([])
  const [resources, setResources] = useState([])
  const [loading, setLoading]   = useState(true)
  const center = centers.find(c => c.id === activeCenterId)

  const load = useCallback(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    Promise.all([
      api.get(`/evacuee_registrations?center_id=${activeCenterId}`),
      api.get(`/evacuation_center_resources?center_id=${activeCenterId}`),
    ]).then(([r, res]) => {
      setRecords(Array.isArray(r) ? r : [])
      setResources(Array.isArray(res) ? res : [])
    }).finally(() => setLoading(false))
  }, [activeCenterId])

  useEffect(() => { load() }, [load])

  if (!activeCenterId) return (
    <div className="p-4 sm:p-6"><EmptyState icon={FileText} title="No center selected" /></div>
  )

  if (loading) return <LoadingState />

  const today = new Date().toDateString()
  const present = records.filter(r => !r.departure_at)
  const departed = records.filter(r => !!r.departure_at)
  const arrivals = records.filter(r => r.created_at && new Date(r.created_at).toDateString() === today)
  const departures = departed.filter(r => r.departure_at && new Date(r.departure_at).toDateString() === today)

  const needCounts = {
    Food: records.filter(r => r.needs_food).length,
    Water: records.filter(r => r.needs_water).length,
    Medical: records.filter(r => r.needs_medical).length,
    Psychosocial: records.filter(r => r.needs_psychosocial).length,
    Clothing: records.filter(r => r.needs_clothing).length,
    Bedding: records.filter(r => r.needs_bedding).length,
    Hygiene: records.filter(r => r.needs_hygiene).length,
  }

  const special = {
    Pregnant: records.filter(r => r.is_pregnant).length,
    'Has Infants': records.filter(r => r.has_infants).length,
    'Older Adults': records.filter(r => r.is_older_adult).length,
    'Has Pets': records.filter(r => r.has_pets).length,
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      {/* header */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div>
          <h2 className="font-bold text-white">{center?.name ?? 'Evacuation Center'}</h2>
          <p className="text-xs text-slate-500">Report generated {new Date().toLocaleString()}</p>
        </div>
        <button onClick={() => window.print()} className="flex items-center gap-2 text-sm text-slate-400 hover:text-white px-3 py-2 rounded-xl border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] transition-all">
          <Printer size={13} />Print
        </button>
      </div>

      {/* tabs */}
      <div className="flex gap-2 flex-wrap">
        {TABS.map((t, i) => (
          <button key={t} onClick={() => setTab(i)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${tab === i ? 'bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b]' : 'text-slate-400 hover:text-white border border-transparent'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 0 && (
        <div className="space-y-4">
          <Section title="Population" icon={Users}>
            <Grid rows={[
              ['Total Registered', records.length],
              ['Currently Present', present.length],
              ['Departed', departed.length],
              ['Center Capacity', center?.capacity ?? '—'],
              ['Occupancy %', center?.capacity ? `${Math.round((present.length / center.capacity) * 100)}%` : '—'],
            ]} />
          </Section>
          <Section title="Vulnerability Groups" icon={Heart}>
            <Grid rows={Object.entries(special)} />
          </Section>
        </div>
      )}

      {tab === 1 && (
        <Section title={`Daily Activity — ${new Date().toLocaleDateString()}`} icon={TrendingUp}>
          <Grid rows={[
            ['Arrivals Today', arrivals.length],
            ['Departures Today', departures.length],
          ]} />
          {arrivals.length > 0 && (
            <div className="mt-4">
              <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Today's Arrivals</p>
              {arrivals.map(r => (
                <div key={r.id} className="flex justify-between py-1.5 border-b border-[rgba(255,255,255,0.05)] text-sm">
                  <span className="text-white">{r.full_name}</span>
                  <span className="text-slate-500">{r.created_at ? new Date(r.created_at).toLocaleTimeString() : '—'}</span>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      {tab === 2 && (
        <div className="space-y-4">
          <Section title="Needs Summary" icon={Heart}>
            <Grid rows={Object.entries(needCounts)} />
          </Section>
          <Section title="Relief Inventory" icon={Package}>
            {resources.length === 0 ? (
              <p className="text-xs text-slate-500">No inventory data.</p>
            ) : (
              <div className="space-y-1">
                {resources.map(r => (
                  <div key={r.id} className="flex justify-between py-1.5 border-b border-[rgba(255,255,255,0.05)] text-sm">
                    <span className="text-white capitalize">{r.resource_name}</span>
                    <span className={r.min_threshold && Number(r.quantity) <= Number(r.min_threshold) ? 'text-red-400' : 'text-slate-400'}>
                      {r.quantity} {r.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}
    </div>
  )
}

function Section({ title, icon: Icon, children }) {
  return (
    <div className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl p-5">
      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
        <Icon size={12} />{title}
      </h3>
      {children}
    </div>
  )
}

function Grid({ rows }) {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-1">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between py-1.5 border-b border-[rgba(255,255,255,0.05)] text-sm col-span-1">
          <span className="text-slate-500">{label}</span>
          <span className="text-white font-semibold">{value}</span>
        </div>
      ))}
    </div>
  )
}
