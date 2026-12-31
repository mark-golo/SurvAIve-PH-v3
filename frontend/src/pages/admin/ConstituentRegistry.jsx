import { useState, useEffect, useCallback } from 'react'
import { Search, Download, Plus, UserCheck, Pencil, Trash2 } from 'lucide-react'

import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { NeonButton } from '../../components/ui/NeonButton'
import { GlassInput, GlassSelect } from '../../components/ui/GlassInput'
import { GlassCard } from '../../components/ui/GlassCard'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import api, { localFetch } from '../../lib/api'
import { generateVictimId } from '../../lib/deviceAuth'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/auth'
import { getBarangays } from '../../lib/philippineLocations'

const STATUS_COLORS = {
  safe:    { bg: 'bg-[rgba(34,197,94,0.1)]',  text: 'text-[#22c55e]',  label: 'Safe'    },
  unsafe:  { bg: 'bg-[rgba(239,68,68,0.1)]',  text: 'text-[#ef4444]',  label: 'Unsafe'  },
  unknown: { bg: 'bg-[rgba(107,114,128,0.1)]',text: 'text-[#9ca3af]',  label: 'Unknown' },
}
const WELFARE_STATUSES = new Set(['safe', 'unsafe', 'unknown'])

export function ConstituentRegistry() {
  const { scope } = useAuthStore()
  const PAGE_SIZE = 25
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [barangayFilter, setBarangayFilter] = useState('all')
  const [page, setPage] = useState(0)
  const [showAdd, setShowAdd] = useState(false)
  const [editId, setEditId] = useState(null)
  const [editForm, setEditForm] = useState({})
  const [addForm, setAddForm] = useState({ name: '', contact_number: '', barangay: '', household_count: 1 })
  const [saving, setSaving]       = useState(false)
  const [lastAdded, setLastAdded] = useState(null)  // { name, victim_id }
  const [confirmDialog, setConfirmDialog] = useState(null)

  const muni = scope?.municipality

  const load = useCallback(() => {
    api.get(muni ? `/constituents?municipality=${encodeURIComponent(muni)}` : '/constituents')
      .then(rows => {
        setData(rows.map(r => ({
          id:             r.id,
          name:           r.name,
          contact:        r.contact_number,
          barangay:       r.barangay,
          household:      r.household_count,
          welfare_status: WELFARE_STATUSES.has(r.welfare_status) ? r.welfare_status : 'unknown',
          verified:       !!r.is_verified,
          vulnerabilities: r.vulnerabilities ?? [],
          account_status: r.account_status,
          victim_id:      r.victim_id ?? null,
          admin_entry:    r.trust_score === 'ADMIN_ENTRY',
        })))
        // Mirror victims to MySQL so the Constituent Registry works offline
        localFetch('sync?action=victims', {
          method: 'POST',
          body: JSON.stringify({ records: rows }),
        }).catch(() => {})
      })
      .catch(() => setData([]))
      .finally(() => setLoading(false))
  }, [muni])

  // Initial load — and re-load if municipality scope changes
  useEffect(() => { load() }, [load])

  // Realtime: patch victim status when a trigger (SOS submit / rescue) updates victims table
  useEffect(() => {
    const ch = supabase.channel('cr-victims-status')
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'victims' },
        payload => {
          const v = payload.new
          setData(d => d.map(r => r.victim_id && r.victim_id === v.victim_id
            ? { ...r, welfare_status: WELFARE_STATUSES.has(v.welfare_status) ? v.welfare_status : r.welfare_status }
            : r))
        }
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'victims' },
        () => { load() }   // new self-registration → re-fetch full list
      )
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [load])

  function openEdit(c) {
    setShowAdd(false)
    setEditId(c.id)
    setEditForm({
      name: c.name, contact_number: c.contact, barangay: c.barangay,
      household_count: c.household, welfare_status: c.welfare_status,
      account_active: c.account_status !== null ? c.account_status !== 'inactive' : null,
    })
  }

  async function handleUpdate() {
    setSaving(true)
    try {
      await api.put(`/constituents/${editId}`, editForm)
      setData(prev => prev.map(r => r.id === editId
        ? { ...r, name: editForm.name, contact: editForm.contact_number, barangay: editForm.barangay,
            household: Number(editForm.household_count), welfare_status: editForm.welfare_status,
            account_status: editForm.account_active === null ? null : (editForm.account_active ? 'active' : 'inactive') }
        : r))
      setEditId(null)
    } catch { /* silently keep state */ }
    finally { setSaving(false) }
  }

  function handleDelete(c) {
    setConfirmDialog({
      title:        `Remove "${c.name}"?`,
      message:      'This will remove them from the registry. This cannot be undone.',
      confirmLabel: 'Remove',
      danger:       true,
      onConfirm:    async () => {
        setConfirmDialog(null)
        try {
          await api.delete(`/constituents/${c.id}`)
          setData(prev => prev.filter(r => r.id !== c.id))
        } catch { /* silently ignore */ }
      },
    })
  }

  async function handleAdd() {
    if (!addForm.name.trim()) return
    setSaving(true)
    try {
      const vid = generateVictimId()
      const res = await api.post('/constituents', { ...addForm, municipality: muni, victim_id: vid, trust_score: 'ADMIN_ENTRY' })
      setData(prev => [...prev, {
        id: res.id, name: addForm.name, contact: addForm.contact_number,
        barangay: addForm.barangay, household: Number(addForm.household_count),
        welfare_status: 'unknown', verified: false, vulnerabilities: [],
        victim_id: vid, admin_entry: true,
      }])
      setLastAdded({ name: addForm.name, victim_id: vid })
      setAddForm({ name: '', contact_number: '', barangay: '', household_count: 1 })
      setShowAdd(false)
    } catch { /* keep form open */ }
    finally { setSaving(false) }
  }

  const filtered = data.filter(c => {
    if (search && !c.name.toLowerCase().includes(search.toLowerCase()) && !c.barangay.toLowerCase().includes(search.toLowerCase())) return false
    if (barangayFilter !== 'all' && c.barangay !== barangayFilter) return false
    if (statusFilter !== 'all' && c.welfare_status !== statusFilter) return false
    return true
  })
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const paged = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE)

  useEffect(() => { setPage(0) }, [search, barangayFilter, statusFilter])

  const summary = {
    total:   data.length,
    safe:    data.filter(c => c.welfare_status === 'safe').length,
    unsafe:  data.filter(c => c.welfare_status === 'unsafe').length,
    unknown: data.filter(c => c.welfare_status === 'unknown').length,
  }

  function exportCSV() {
    const headers = ['Victim ID', 'Name', 'Contact', 'Barangay', 'Household', 'Vulnerabilities', 'Status', 'Verified']
    const rows = filtered.map(c => [
      c.victim_id ?? '',
      c.name,
      c.contact ?? '',
      c.barangay ?? '',
      c.household ?? '',
      c.vulnerabilities.join('; '),
      STATUS_COLORS[c.welfare_status]?.label ?? c.welfare_status,
      c.admin_entry ? 'Admin-Entered' : c.victim_id ? 'Self-Registered' : c.verified ? 'Verified' : 'Admin-Entered',
    ])
    const csv = [headers, ...rows]
      .map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `constituents${muni ? '-' + muni : ''}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <LoadingState message="Loading constituents…" />

  return (
    <div className="p-4 space-y-4">
        <PageHeader title="Constituent Registry" description="Registered community members and their account status." />
        {/* Summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <SummaryChip label="Registered"   value={summary.total}   color="var(--neon-blue)" />
          <SummaryChip label="Safe"    value={summary.safe}    color="var(--neon-green)" />
          <SummaryChip label="Unsafe"  value={summary.unsafe}  color="var(--neon-red)" />
          <SummaryChip label="Unknown" value={summary.unknown} color="var(--color-muted)" />
        </div>

        {/* Controls */}
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex-1 min-w-[200px]">
            <GlassInput placeholder="Search name or barangay…" icon={Search} value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <GlassSelect value={barangayFilter} onChange={e => setBarangayFilter(e.target.value)} className="w-44">
            <option value="all">All Barangays</option>
            {getBarangays(muni).map(b => <option key={b} value={b}>{b}</option>)}
          </GlassSelect>
          <GlassSelect value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="w-40">
            <option value="all">All Status</option>
            <option value="unsafe">Unsafe</option>
            <option value="safe">Safe</option>
            <option value="unknown">Unknown</option>
            <option value="unknown">Unknown</option>
          </GlassSelect>
          <NeonButton variant="ghost" size="sm" onClick={exportCSV}>
            <Download size={13} className="mr-1.5" />
            Export CSV
          </NeonButton>
          <NeonButton size="sm" onClick={() => { setShowAdd(v => !v); setEditId(null) }}>
            <Plus size={13} className="mr-1.5" />
            Manual Entry
          </NeonButton>
        </div>

        {/* Victim ID assigned banner */}
        {lastAdded && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[rgba(34,197,94,0.08)] border border-[rgba(34,197,94,0.2)]">
            <div className="flex items-center gap-2">
              <UserCheck size={14} className="text-[#22c55e] shrink-0" />
              <span className="text-xs text-slate-300">
                <strong className="text-white">{lastAdded.name}</strong> added · Victim ID:{' '}
                <span className="font-mono text-[#22c55e] font-bold tracking-wide">{lastAdded.victim_id}</span>
              </span>
            </div>
            <button onClick={() => setLastAdded(null)}
              className="text-slate-500 hover:text-white text-xs px-2 py-0.5 rounded transition-colors">
              ✕
            </button>
          </div>
        )}

        {/* Manual entry form */}
        {showAdd && (
          <GlassCard>
            <p className="text-xs font-semibold text-[#00d4ff] uppercase tracking-wider mb-3">Add Constituent (No Smartphone)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <GlassInput label="Full Name *"     value={addForm.name}           onChange={e => setAddForm(p => ({ ...p, name: e.target.value }))}           placeholder="Juan Dela Cruz" />
              <GlassInput label="Contact Number"  value={addForm.contact_number} onChange={e => setAddForm(p => ({ ...p, contact_number: e.target.value }))} placeholder="09XXXXXXXXX" />
              <GlassSelect label="Barangay *" value={addForm.barangay} onChange={e => setAddForm(p => ({ ...p, barangay: e.target.value }))}>
                <option value="">Select Barangay</option>
                {getBarangays(muni).map(b => <option key={b} value={b}>{b}</option>)}
              </GlassSelect>
              <GlassInput label="Household Count" value={addForm.household_count} type="number" onChange={e => setAddForm(p => ({ ...p, household_count: e.target.value }))} />
            </div>
            <div className="flex gap-2 mt-3">
              <NeonButton size="sm" onClick={handleAdd} disabled={saving}>{saving ? 'Saving…' : 'Save Entry'}</NeonButton>
              <NeonButton variant="ghost" size="sm" onClick={() => setShowAdd(false)}>Cancel</NeonButton>
            </div>
          </GlassCard>
        )}

        {/* Table */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[rgba(255,255,255,0.06)]">
                  {['Victim ID', 'Name', 'Contact', 'Barangay', 'Household', 'Vulnerabilities', 'Status', 'Verified', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.length === 0 && (
                  <tr><td colSpan={9} className="px-4 py-6"><EmptyState title="No constituents found" description="Try adjusting the search or filter." /></td></tr>
                )}
                {paged.map(c => {
                  return (
                    <>
                      <tr key={c.id} className="border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.02)]">
                        <td className="px-4 py-3 text-[11px] font-mono text-slate-500">{c.victim_id ?? <span className="text-slate-700">—</span>}</td>
                        <td className="px-4 py-3 text-sm font-medium text-white">{c.name}</td>
                        <td className="px-4 py-3 text-xs text-slate-400">{c.contact}</td>
                        <td className="px-4 py-3 text-xs text-slate-400">{c.barangay}</td>
                        <td className="px-4 py-3 text-xs text-slate-300">{c.household}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {c.vulnerabilities.length > 0
                              ? c.vulnerabilities.map(v => (
                                  <span key={v} className="text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.2)] text-[#ef4444]">{v}</span>
                                ))
                              : <span className="text-xs text-slate-600">None</span>
                            }
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {STATUS_COLORS[c.welfare_status]
                            ? <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[c.welfare_status].bg} ${STATUS_COLORS[c.welfare_status].text}`}>{STATUS_COLORS[c.welfare_status].label}</span>
                            : <span className="text-xs text-slate-600">—</span>
                          }
                        </td>
                        <td className="px-4 py-3">
                          {c.admin_entry
                            ? <span className="text-[11px] text-[#f59e0b]">Admin-Entered</span>
                            : c.victim_id
                              ? <span className="text-[11px] text-[#8b5cf6] font-medium">Self-Registered</span>
                              : c.verified
                                ? <span className="text-[11px] text-[#00d4ff] font-medium flex items-center gap-1"><UserCheck size={11} /> Verified</span>
                                : <span className="text-[11px] text-[#f59e0b]">Admin-Entered</span>
                          }
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button onClick={() => openEdit(c)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#00d4ff] hover:bg-[rgba(0,212,255,0.1)] transition-colors">
                              <Pencil size={13} />
                            </button>
                            <button onClick={() => handleDelete(c)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#ef4444] hover:bg-[rgba(239,68,68,0.1)] transition-colors">
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {editId === c.id && (
                        <tr key={`edit-${c.id}`} className="bg-[rgba(0,212,255,0.03)]">
                          <td colSpan={9} className="px-4 py-3">
                            <GlassCard>
                              <p className="text-xs font-semibold text-[#00d4ff] uppercase tracking-wider mb-3">Edit — {c.name}</p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <GlassInput label="Full Name"      value={editForm.name}           onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} />
                                <GlassInput label="Contact Number" value={editForm.contact_number} onChange={e => setEditForm(p => ({ ...p, contact_number: e.target.value }))} />
                                <GlassSelect label="Barangay" value={editForm.barangay ?? ''} onChange={e => setEditForm(p => ({ ...p, barangay: e.target.value }))}>
                                  <option value="">Select Barangay</option>
                                  {getBarangays(muni).map(b => <option key={b} value={b}>{b}</option>)}
                                </GlassSelect>
                                <GlassInput label="Household Count" type="number" value={editForm.household_count} onChange={e => setEditForm(p => ({ ...p, household_count: e.target.value }))} />
                                <GlassSelect label="Welfare Status" value={editForm.welfare_status} onChange={e => setEditForm(p => ({ ...p, welfare_status: e.target.value }))}>
                                  <option value="unknown">Unknown</option>
                                  <option value="safe">Safe</option>
                                  <option value="unsafe">Unsafe</option>
                                </GlassSelect>
                              </div>
                              {editForm.account_active !== null && (
                                <div className="flex items-center justify-between mt-3 p-2 rounded-lg bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)]">
                                  <span className="text-xs text-slate-400">Account Login Access</span>
                                  <button
                                    type="button"
                                    onClick={() => setEditForm(f => ({ ...f, account_active: !f.account_active }))}
                                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                                      editForm.account_active
                                        ? 'bg-[rgba(34,197,94,0.15)] text-[#22c55e] hover:bg-[rgba(239,68,68,0.15)] hover:text-[#ef4444]'
                                        : 'bg-[rgba(239,68,68,0.15)] text-[#ef4444] hover:bg-[rgba(34,197,94,0.15)] hover:text-[#22c55e]'
                                    }`}
                                  >
                                    {editForm.account_active ? 'Enabled — click to Disable' : 'Disabled — click to Enable'}
                                  </button>
                                </div>
                              )}
                              <div className="flex gap-2 mt-3">
                                <NeonButton size="sm" onClick={handleUpdate} disabled={saving}>{saving ? 'Saving…' : 'Update'}</NeonButton>
                                <NeonButton variant="ghost" size="sm" onClick={() => setEditId(null)}>Cancel</NeonButton>
                              </div>
                            </GlassCard>
                          </td>
                        </tr>
                      )}
                    </>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-600">
              Page {safePage + 1} of {totalPages} · {filtered.length} record{filtered.length !== 1 ? 's' : ''}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="px-3 py-1 rounded-lg text-xs font-semibold glass border border-[rgba(255,255,255,0.08)] text-slate-400 hover:text-white transition-colors disabled:opacity-30"
              >
                Prev
              </button>
              <button
                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                disabled={safePage >= totalPages - 1}
                className="px-3 py-1 rounded-lg text-xs font-semibold glass border border-[rgba(255,255,255,0.08)] text-slate-400 hover:text-white transition-colors disabled:opacity-30"
              >
                Next
              </button>
            </div>
          </div>
        )}
        <p className="text-xs text-slate-600 text-right">{filtered.length} of {data.length} constituents</p>
        {confirmDialog && (
          <ConfirmDialog
            title={confirmDialog.title}
            message={confirmDialog.message}
            confirmLabel={confirmDialog.confirmLabel}
            danger={confirmDialog.danger}
            onConfirm={confirmDialog.onConfirm}
            onCancel={() => setConfirmDialog(null)}
          />
        )}
      </div>
  )
}

function SummaryChip({ label, value, color }) {
  return (
    <div className="glass rounded-xl p-3">
      <p className="text-2xl font-black" style={{ color }}>{value}</p>
      <p className="text-[10px] text-slate-500 mt-0.5 uppercase tracking-wider">{label}</p>
    </div>
  )
}
