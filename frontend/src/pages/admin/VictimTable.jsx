import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Filter, MapPin, UserCheck, Flag, RefreshCw, ChevronUp, ChevronDown, Trash2, XCircle } from 'lucide-react'

import { StatusBadge } from '../../components/ui/StatusBadge'
import { NeonButton } from '../../components/ui/NeonButton'
import { GlassInput, GlassSelect } from '../../components/ui/GlassInput'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import api from '../../lib/api'
import { useAuthStore } from '../../store/auth'
import { supabase } from '../../lib/supabase'
import { getBarangays } from '../../lib/philippineLocations'

const RESCUE_LABEL = { pending: 'Pending', acknowledged: 'Acknowledged', en_route: 'En Route', on_scene: 'On Scene', rescued: 'Rescued', cannot_reach: 'Cannot Reach' }
const CARE_LABEL = {
  transport_to_hospital:     'To Hospital',
  transport_to_evacuation:   'To Evac. Center',
  on_site_assistance:        'On-Site',
  other_assistance:          'Other',
  transport_in_progress:     'In Transit',
  arrived_at_destination:    'Arrived',
  assessment_in_progress:    'Assessment',
  assistance_in_progress:    'In Progress',
  awaiting_safety_confirmation: 'Awaiting Conf.',
  safe:                      'Safe',
  transferred_to_care:       'Transferred',
}

export function VictimTable() {
  const navigate = useNavigate()
  const { scope, user, role } = useAuthStore()
  const [data, setData] = useState([])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [barangayFilter, setBarangayFilter] = useState('all')
  const [sortBy, setSortBy] = useState('time')
  const [loading, setLoading] = useState(true)
  const [confirmRemoveId, setConfirmRemoveId] = useState(null)  // UI-only remove confirmation
  const [rescueError, setRescueError] = useState(null)
  const [actioning,   setActioning]   = useState(null)
  const [page, setPage] = useState(0)
  const PAGE_SIZE = 25

  const muni = scope?.municipality

  // Shared fetch — called on mount, and when a new SOS INSERT arrives via realtime
  const load = useCallback(() => {
    api.get(muni ? `/sos?municipality=${encodeURIComponent(muni)}` : '/sos')
      .then(rows => setData(rows.map(r => ({
        id:             r.id,
        name:           r.name ?? 'Guest',
        status:         r.status,
        barangay:       r.barangay,
        timestamp:      r.time_ago,
        score: (() => {
          const raw = r.ai_priority_score ?? 50
          return r.flagged ? Math.max(0, raw - 20) : raw
        })(),
        priority: (() => {
          const raw = r.ai_priority_score ?? 50
          const adj = r.flagged ? Math.max(0, raw - 20) : raw
          return adj >= 80 ? 'CRITICAL' : adj >= 60 ? 'HIGH' : adj >= 40 ? 'MODERATE' : 'LOW'
        })(),
        ai_priority_score: r.ai_priority_score ?? 50,
        verified:       !!r.is_verified,
        rescue:         r.rescue_status,
        care:           r.care_status ?? null,
        lat:            r.lat ?? null,
        lng:            r.lng ?? null,
        flagged:           r.flagged           ?? false,
        dismissed:         r.dismissed         ?? false,
        removed_from_view: r.removed_from_view ?? false,
        minutes_ago:       r.minutes_ago ?? 0,
        confirmed_by_name: r.confirmed_by_name ?? null,
        confirmed_at:      r.confirmed_at ?? null,
        confirmed_by_role: r.confirmed_by_role ?? null,
        source_channel:    r.source_channel ?? 'internet',
        smsSenderNumber:   r.sms_sender_number ?? null,
      }))))
      .catch(err => console.warn('[VictimTable] load failed:', err?.message))
      .finally(() => setLoading(false))
  }, [muni])

  // Realtime: patch rescue_status on UPDATE; re-fetch full list on INSERT
  useEffect(() => {
    const ch = supabase.channel('vt-sos-status')
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_reports' },
        payload => {
          const r = payload.new
          if (muni && r.municipality !== null && r.municipality !== muni) return
          setData(d => d.map(x => x.id === r.id
            ? { ...x, rescue: r.rescue_status ?? x.rescue, care: r.care_status ?? x.care,
                ai_priority_score: r.ai_priority_score ?? x.ai_priority_score,
                score: (() => {
                  const raw = r.ai_priority_score ?? x.ai_priority_score
                  if (raw == null) return x.score
                  const isFlagged = r.flagged ?? x.flagged ?? false
                  return isFlagged ? Math.max(0, raw - 20) : raw
                })(),
                priority: (() => {
                  const raw = r.ai_priority_score ?? x.ai_priority_score
                  if (raw == null) return x.priority
                  const isFlagged = r.flagged ?? x.flagged ?? false
                  const s = isFlagged ? Math.max(0, raw - 20) : raw
                  return s >= 80 ? 'CRITICAL' : s >= 60 ? 'HIGH' : s >= 40 ? 'MODERATE' : 'LOW'
                })(),
                status:             r.status            ?? x.status,
                flagged:           r.flagged            ?? x.flagged,
                dismissed:          r.dismissed         ?? x.dismissed,
                removed_from_view:  r.removed_from_view ?? x.removed_from_view,
                verified:           !!(r.is_verified    ?? x.verified),
                confirmed_by_name: r.confirmed_by_name  ?? x.confirmed_by_name,
                confirmed_at:      r.confirmed_at       ?? x.confirmed_at,
                confirmed_by_role: r.confirmed_by_role  ?? x.confirmed_by_role,
                source_channel:    r.source_channel     ?? x.source_channel,
                smsSenderNumber:   r.sms_sender_number  ?? x.smsSenderNumber }
            : x
          ))
        }
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sos_reports' },
        payload => {
          const r = payload.new
          if (muni && r.municipality !== null && r.municipality !== muni) return
          load() // re-fetch to get RPC-computed name, priority, minutes_ago, is_verified
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [muni, load])

  // Bridge: sync immediately when AdminLayout's Realtime INSERT fires
  useEffect(() => {
    const h = () => load()
    window.addEventListener('sos:new-insert', h)
    return () => window.removeEventListener('sos:new-insert', h)
  }, [load])

  // Polling fallback — ensures list stays fresh even if Realtime missed an event
  useEffect(() => {
    const id = setInterval(() => load(), 30_000)
    return () => clearInterval(id)
  }, [load])

  // Initial load — and re-load if municipality changes
  useEffect(() => { load() }, [load])

  // Reset to page 0 when filters change
  useEffect(() => { setPage(0) }, [filter, barangayFilter, search, sortBy])

  const PRIORITY_RANK = { CRITICAL: 4, HIGH: 3, MODERATE: 2, LOW: 1 }

  const COLUMNS = [
    { label: 'Name',     sortKey: null },
    { label: 'Status',   sortKey: 'priority' },
    { label: 'Barangay', sortKey: 'barangay' },
    ...(filter === 'sms' ? [{ label: 'Sender #', sortKey: null }] : []),
    { label: 'Time',     sortKey: 'time' },
    { label: 'AI Score', sortKey: 'score' },
    { label: 'Verified', sortKey: null },
    { label: 'Rescue',       sortKey: null },
    { label: 'Care',         sortKey: null },
    { label: 'Confirmed By', sortKey: null },
    { label: 'Actions',      sortKey: null },
  ]

  const allFiltered = data
    .filter(r => {
      if (barangayFilter !== 'all' && r.barangay !== barangayFilter) return false
      const passFilter = (() => {
        if (filter === 'dismissed') return r.dismissed && !r.removed_from_view
        if (filter === 'critical')  return !r.dismissed && !r.removed_from_view && r.priority === 'CRITICAL'
        if (filter === 'verified')  return !r.dismissed && !r.removed_from_view && r.verified
        if (filter === 'guest')     return !r.dismissed && !r.removed_from_view && !r.verified
        if (filter === 'sms')       return !r.removed_from_view && r.source_channel === 'sms'
        return !r.dismissed && !r.removed_from_view
      })()
      return search
        ? passFilter && (r.name.toLowerCase().includes(search.toLowerCase()) || (r.barangay ?? '').toLowerCase().includes(search.toLowerCase()))
        : passFilter
    })
    .sort((a, b) => {
      if (sortBy === 'score')    return b.score - a.score
      if (sortBy === 'priority') return (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0)
      if (sortBy === 'barangay') return (a.barangay ?? '').localeCompare(b.barangay ?? '')
      return a.minutes_ago - b.minutes_ago   // 'time' default — latest first
    })

  const totalPages = Math.ceil(allFiltered.length / PAGE_SIZE)
  const displayed  = allFiltered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const markRescued = async (id) => {
    const confirmedAt   = new Date().toISOString()
    const confirmedName = user?.name ?? null
    const confirmedRole = role ?? null
    setRescueError(null)
    setActioning(id)
    try {
      await api.put(`/sos/${id}`, {
        rescue_status:      'rescued',
        confirmed_by_name:  confirmedName,
        confirmed_at:       confirmedAt,
        confirmed_by_role:  confirmedRole,
      })
      setData(d => d.map(r => r.id === id
        ? { ...r, rescue: 'rescued', confirmed_by_name: confirmedName, confirmed_at: confirmedAt, confirmed_by_role: confirmedRole }
        : r
      ))
    } catch (err) {
      console.error('[markRescued]', err)
      setRescueError(err?.message ?? 'Failed to save rescue status. Check your connection.')
    } finally {
      setActioning(null)
    }
  }

  const flagSuspicious = (id) => {
    setRescueError(null)
    const original = data.find(r => r.id === id)
    setData(d => d.map(r => {
      if (r.id !== id) return r
      const newScore    = r.flagged ? r.score : Math.max(0, r.score - 20)
      const newPriority = newScore >= 80 ? 'CRITICAL' : newScore >= 60 ? 'HIGH' : newScore >= 40 ? 'MODERATE' : 'LOW'
      return { ...r, flagged: true, score: newScore, priority: newPriority }
    }))
    api.put(`/sos/${id}`, { flagged: true }).catch(err => {
      console.error('[VictimTable] flagSuspicious failed:', err?.message)
      if (original) setData(d => d.map(r => r.id === id ? original : r))
      setRescueError('Failed to flag report. Check your connection.')
    })
  }

  const dismissSOS = (id) => {
    setRescueError(null)
    const original = data.find(r => r.id === id)
    setData(d => d.map(r => r.id === id ? { ...r, dismissed: true } : r))
    api.put(`/sos/${id}`, { dismissed: true }).catch(err => {
      console.error('[VictimTable] dismissSOS failed:', err?.message)
      if (original) setData(d => d.map(r => r.id === id ? original : r))
      setRescueError('Failed to dismiss. Check your connection.')
    })
  }

  const removeFromUI = (id) => {
    setRescueError(null)
    const removed = data.find(r => r.id === id)
    setData(d => d.filter(r => r.id !== id))
    setConfirmRemoveId(null)
    api.put(`/sos/${id}`, { removed_from_view: true }).catch(err => {
      console.error('[VictimTable] removeFromUI failed:', err?.message)
      if (removed) setData(d => [...d, removed])
      setRescueError('Failed to remove. Check your connection.')
    })
  }

  // Navigate to Command Center and fly to this victim's pin
  const viewOnMap = (r) => {
    if (!r.lat || !r.lng) return
    sessionStorage.setItem('cc-focus-sos', JSON.stringify({ lat: r.lat, lng: r.lng, id: r.id }))
    navigate(role === 'response_agency' ? '/agency' : '/admin')
  }

  if (loading) return <LoadingState message="Loading reports…" />

  return (
    <>
      {rescueError && (
        <div className="mx-4 mt-2 p-2 rounded-lg bg-[rgba(239,68,68,0.15)] border border-[rgba(239,68,68,0.3)] text-[#ef4444] text-xs">
          {rescueError}
        </div>
      )}
    <div className="p-4 space-y-4">
        <PageHeader title="Victim Status" description="Real-time safety status across all registered constituents." />

        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex-1 min-w-[200px]">
            <GlassInput
              placeholder="Search name or barangay…"
              icon={Search}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <GlassSelect value={barangayFilter} onChange={e => setBarangayFilter(e.target.value)} className="w-44">
            <option value="all">All Barangays</option>
            {getBarangays(muni).map(b => <option key={b} value={b}>{b}</option>)}
          </GlassSelect>
          <div className="flex gap-2 flex-wrap">
            {['all', 'critical', 'verified', 'guest', 'dismissed'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all capitalize ${
                  filter === f
                    ? 'bg-[rgba(0,212,255,0.15)] border-[rgba(0,212,255,0.5)] text-[#00d4ff]'
                    : 'glass border-[rgba(255,255,255,0.08)] text-slate-400'
                }`}>{f}</button>
            ))}
            <button onClick={() => setFilter('sms')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                filter === 'sms'
                  ? 'bg-[rgba(245,158,11,0.15)] border-[rgba(245,158,11,0.5)] text-[#f59e0b]'
                  : 'glass border-[rgba(255,255,255,0.08)] text-slate-400'
              }`}>📱 SMS</button>
          </div>
        </div>

        {/* Table */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[rgba(255,255,255,0.06)]">
                  {COLUMNS.map(({ label, sortKey }) => (
                    <th key={label}
                      onClick={() => sortKey && setSortBy(sortKey)}
                      className={`px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap select-none
                        ${sortKey ? 'cursor-pointer hover:text-[#00d4ff] transition-colors' : ''}
                        ${sortBy === sortKey ? 'text-[#00d4ff]' : 'text-slate-500'}`}>
                      <span className="inline-flex items-center gap-1">
                        {label}
                        {sortKey && sortBy === sortKey && (
                          label === 'Barangay'
                            ? <ChevronUp size={10} />
                            : <ChevronDown size={10} />
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayed.length === 0 && (
                  <tr><td colSpan={COLUMNS.length} className="px-4 py-6"><EmptyState title="No victims found" description="No matching records for the current filters." /></td></tr>
                )}
                {displayed.map((r, i) => (
                  <tr key={r.id}
                    className={`border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.02)] transition-colors ${
                      r.flagged ? 'opacity-50' : ''
                    }`}>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-white">{r.name}</p>
                      {r.flagged && <span className="text-[10px] text-[#ef4444] block">⚑ Flagged</span>}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={r.priority} /></td>
                    <td className="px-4 py-3 text-xs text-slate-400">{r.barangay}</td>
                    {filter === 'sms' && (
                      <td className="px-4 py-3 text-xs text-slate-400 font-mono whitespace-nowrap">
                        {r.smsSenderNumber ?? '—'}
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs text-slate-400">{r.timestamp}</td>
                    <td className="px-4 py-3">
                      <span className={`text-sm font-black ${
                        r.score >= 80 ? 'text-[#ef4444]' : r.score >= 60 ? 'text-[#f97316]' : r.score >= 40 ? 'text-[#f59e0b]' : 'text-[#22c55e]'
                      }`}>{r.score}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        {r.verified
                          ? <span className="text-[11px] text-[#00d4ff] font-medium">Verified</span>
                          : <span className="text-[11px] text-[#f59e0b] font-medium">Guest</span>
                        }
                        {r.source_channel === 'sms' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full font-semibold w-fit"
                            style={{ background: 'rgba(245,158,11,0.15)', color: 'var(--neon-amber)' }}>
                            📱 SMS
                          </span>
                        )}
                        {r.source_channel === 'sms' && r.smsSenderNumber && (
                          <span className="text-[9px] text-slate-400 font-mono">{r.smsSenderNumber}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${
                        r.rescue === 'rescued'      ? 'bg-[rgba(34,197,94,0.1)] border-[rgba(34,197,94,0.3)] text-[#22c55e]' :
                        r.rescue === 'en_route'     ? 'bg-[rgba(0,212,255,0.1)] border-[rgba(0,212,255,0.3)] text-[#00d4ff]' :
                        r.rescue === 'acknowledged' ? 'bg-[rgba(245,158,11,0.1)] border-[rgba(245,158,11,0.3)] text-[#f59e0b]' :
                        'bg-[rgba(107,114,128,0.1)] border-[rgba(107,114,128,0.3)] text-[#9ca3af]'
                      }`}>{RESCUE_LABEL[r.rescue] ?? '—'}</span>
                    </td>
                    <td className="px-4 py-3">
                      {r.care ? (
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${
                          r.care === 'safe'               ? 'bg-[rgba(34,197,94,0.1)] border-[rgba(34,197,94,0.3)] text-[#22c55e]' :
                          r.care === 'transferred_to_care'? 'bg-[rgba(139,92,246,0.1)] border-[rgba(139,92,246,0.3)] text-[#a78bfa]' :
                          r.care === 'awaiting_safety_confirmation' ? 'bg-[rgba(249,115,22,0.1)] border-[rgba(249,115,22,0.3)] text-[#f97316]' :
                          'bg-[rgba(0,212,255,0.1)] border-[rgba(0,212,255,0.3)] text-[#00d4ff]'
                        }`}>{CARE_LABEL[r.care] ?? r.care}</span>
                      ) : <span className="text-xs text-slate-600">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      {r.confirmed_by_name
                        ? <div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-medium text-[#22c55e]">{r.confirmed_by_name}</p>
                              {r.confirmed_by_role && (
                                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${
                                  r.confirmed_by_role === 'response_agency'
                                    ? 'bg-[rgba(245,158,11,0.15)] text-[#fbbf24]'
                                    : 'bg-[rgba(59,130,246,0.15)] text-[#60a5fa]'
                                }`}>
                                  {r.confirmed_by_role === 'response_agency' ? 'Agency' : 'Admin'}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500">
                              {r.confirmed_at ? new Date(r.confirmed_at).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                            </p>
                          </div>
                        : <span className="text-xs text-slate-600">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => markRescued(r.id)} title="Mark Rescued"
                          disabled={actioning === r.id}
                          className="p-1.5 rounded-lg hover:bg-[rgba(34,197,94,0.2)] text-slate-500 hover:text-[#22c55e] transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                          <UserCheck size={13} />
                        </button>
                        <button onClick={() => flagSuspicious(r.id)} title="Flag Suspicious"
                          disabled={actioning === r.id}
                          className="p-1.5 rounded-lg hover:bg-[rgba(239,68,68,0.2)] text-slate-500 hover:text-[#ef4444] transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                          <Flag size={13} />
                        </button>
                        <button
                          onClick={() => viewOnMap(r)}
                          title={r.lat && r.lng ? 'View on Map' : 'No GPS coordinates'}
                          disabled={!r.lat || !r.lng}
                          className={`p-1.5 rounded-lg transition-all ${
                            r.lat && r.lng
                              ? 'hover:bg-[rgba(0,212,255,0.2)] text-slate-500 hover:text-[#00d4ff] cursor-pointer'
                              : 'text-slate-700 cursor-not-allowed opacity-40'
                          }`}>
                          <MapPin size={13} />
                        </button>
                        <button
                          onClick={() => dismissSOS(r.id)}
                          title="Dismiss"
                          disabled={actioning === r.id}
                          className="p-1.5 rounded-lg hover:bg-[rgba(239,68,68,0.15)] text-slate-500 hover:text-[#ef4444] transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                          <Trash2 size={13} />
                        </button>
                        {/* Remove from UI — only visible in the Dismissed tab */}
                        {filter === 'dismissed' && (
                          <button
                            onClick={() => setConfirmRemoveId(r.id)}
                            title="Remove from view"
                            className="p-1.5 rounded-lg hover:bg-[rgba(239,68,68,0.15)] text-[#ef4444] hover:text-white transition-all">
                            <XCircle size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <p className="text-xs text-slate-500">
              Page {page + 1} of {totalPages} · {allFiltered.length} records
            </p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(p => Math.max(0, p - 1))}
                disabled={page === 0}
                aria-label="Previous page"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[rgba(255,255,255,0.08)] text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                ← Prev
              </button>
              <button
                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                aria-label="Next page"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[rgba(255,255,255,0.08)] text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Next →
              </button>
            </div>
          </div>
        )}
        {totalPages <= 1 && (
          <p className="text-xs text-slate-600 text-right">{displayed.length} records</p>
        )}
      </div>

      {/* ── Remove-from-UI confirmation modal ─────────────────────────────── */}
      {confirmRemoveId && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="glass rounded-2xl border border-[rgba(239,68,68,0.3)] p-6 w-80 shadow-2xl">
            <p className="text-sm font-bold text-white mb-1">Remove from view?</p>
            <p className="text-xs text-slate-400 mb-5">
              This will only hide the record from the interface. The SOS data remains in the database for reporting purposes.
            </p>
            <div className="flex gap-2">
              <NeonButton className="flex-1" variant="red" size="sm" onClick={() => removeFromUI(confirmRemoveId)}>
                Yes, Remove
              </NeonButton>
              <NeonButton className="flex-1" variant="ghost" size="sm" onClick={() => setConfirmRemoveId(null)}>
                Cancel
              </NeonButton>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
