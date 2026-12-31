import { useState, useEffect, useCallback } from 'react'
import { Package, Plus, AlertTriangle, X, Save, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import api from '../../lib/api'

const BLANK_RES = { resource_name: '', category: 'food', quantity: '', unit: 'pcs', min_threshold: '', notes: '' }

const CATEGORIES = [['food','Food'],['water','Water'],['medicine','Medicine'],['clothing','Clothing'],['hygiene','Hygiene'],['bedding','Bedding'],['other','Other']]

function StockBar({ qty, min }) {
  const pct = min > 0 ? Math.min(100, Math.round((qty / (min * 2)) * 100)) : 100
  const low = qty <= min
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-[rgba(255,255,255,0.08)] rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${low ? 'bg-red-500' : 'bg-green-500'}`} style={{ width: `${pct}%` }} />
      </div>
      {low && <AlertTriangle size={11} className="text-red-400 shrink-0" />}
    </div>
  )
}

export default function ReliefInventory() {
  const { activeCenterId } = useCamp()
  const [items, setItems]       = useState([])
  const [loading, setLoading]   = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm]         = useState(BLANK_RES)
  const [saving, setSaving]     = useState(false)
  const [catFilter, setCatFilter] = useState('all')
  const [confirmDialog, setConfirmDialog] = useState(null)

  const load = useCallback(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    api.get(`/evacuation_center_resources?center_id=${activeCenterId}`)
      .then(d => setItems(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false))
  }, [activeCenterId])

  useEffect(() => { load() }, [load])

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.resource_name) return
    setSaving(true)
    try {
      if (form.id) {
        await api.put(`/evacuation_center_resources/${form.id}`, form)
      } else {
        await api.post('/evacuation_center_resources', { ...form, center_id: activeCenterId })
      }
      setShowForm(false)
      load()
    } catch (e) {
      alert(e?.message ?? 'Failed to save.')
    } finally {
      setSaving(false)
    }
  }

  const del = (id) => {
    setConfirmDialog({
      title:        'Delete this resource?',
      message:      'This cannot be undone.',
      confirmLabel: 'Delete',
      danger:       true,
      onConfirm:    async () => {
        setConfirmDialog(null)
        await api.delete(`/evacuation_center_resources/${id}`).catch(() => {})
        load()
      },
    })
  }

  const filtered = items.filter(i => catFilter === 'all' || i.category === catFilter)
  const lowStock = items.filter(i => i.min_threshold > 0 && Number(i.quantity) <= Number(i.min_threshold))

  if (!activeCenterId) return (
    <div className="p-4 sm:p-6"><EmptyState icon={Package} title="No center selected" /></div>
  )

  return (
    <div className="p-4 sm:p-6 space-y-5">
      {lowStock.length > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>{lowStock.length} item{lowStock.length !== 1 ? 's' : ''} below minimum threshold: {lowStock.map(i => i.resource_name).join(', ')}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="flex gap-1 flex-wrap">
          {[['all','All'], ...CATEGORIES].map(([v, l]) => (
            <button key={v} onClick={() => setCatFilter(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${catFilter === v ? 'bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b]' : 'text-slate-500 hover:text-white'}`}>
              {l}
            </button>
          ))}
        </div>
        <button onClick={() => { setForm(BLANK_RES); setShowForm(true) }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-sm font-semibold hover:bg-[rgba(245,158,11,0.25)] transition-all">
          <Plus size={13} />Add Item
        </button>
      </div>

      {loading ? <LoadingState /> : filtered.length === 0 ? (
        <EmptyState icon={Package} title="No resources" description="Add relief items to track inventory." />
      ) : (
        <div className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.08)] text-xs text-slate-500 uppercase">
                <th className="text-left px-4 py-3">Item</th>
                <th className="text-left px-4 py-3 hidden sm:table-cell">Category</th>
                <th className="text-left px-4 py-3">Qty</th>
                <th className="text-left px-4 py-3 hidden sm:table-cell">Stock</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map(item => (
                <tr key={item.id} className="border-b border-[rgba(255,255,255,0.05)]">
                  <td className="px-4 py-3 font-medium text-white">{item.resource_name}</td>
                  <td className="px-4 py-3 text-slate-400 capitalize hidden sm:table-cell">{item.category}</td>
                  <td className="px-4 py-3 text-white">{item.quantity} <span className="text-slate-500 text-xs">{item.unit}</span></td>
                  <td className="px-4 py-3 hidden sm:table-cell w-24">
                    <StockBar qty={Number(item.quantity)} min={Number(item.min_threshold ?? 0)} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 justify-end">
                      <button onClick={() => { setForm({ ...item }); setShowForm(true) }} className="text-slate-500 hover:text-white text-xs">Edit</button>
                      <button onClick={() => del(item.id)} className="text-red-500/60 hover:text-red-400"><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="glass border border-[rgba(255,255,255,0.12)] rounded-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-5 border-b border-[rgba(255,255,255,0.08)]">
              <h3 className="font-bold text-white text-sm">{form.id ? 'Edit' : 'Add'} Resource</h3>
              <button onClick={() => setShowForm(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-3">
              {[['resource_name','Item Name *'],['unit','Unit (pcs, kg, L…)'],['notes','Notes']].map(([k, l]) => (
                <div key={k}>
                  <label className="text-xs text-slate-400 block mb-1">{l}</label>
                  <input value={form[k] ?? ''} onChange={e => f(k, e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[rgba(245,158,11,0.4)]" />
                </div>
              ))}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Quantity</label>
                  <input type="number" value={form.quantity} onChange={e => f('quantity', e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[rgba(245,158,11,0.4)]" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Min Threshold</label>
                  <input type="number" value={form.min_threshold ?? ''} onChange={e => f('min_threshold', e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[rgba(245,158,11,0.4)]" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Category</label>
                <select value={form.category} onChange={e => f('category', e.target.value)}
                  className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-sm text-white focus:outline-none">
                  {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-3 p-5 border-t border-[rgba(255,255,255,0.08)]">
              <button onClick={() => setShowForm(false)} className="text-sm text-slate-400 hover:text-white px-4 py-2">Cancel</button>
              <button onClick={save} disabled={saving}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-sm font-semibold hover:bg-[rgba(245,158,11,0.25)] disabled:opacity-50">
                <Save size={13} />{saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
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
