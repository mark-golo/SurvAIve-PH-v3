import { useState, useEffect, useCallback } from 'react'
import { Users, Plus, Search, ChevronRight, ChevronLeft, X, Save, AlertTriangle } from 'lucide-react'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import { useAuthStore } from '../../store/auth'
import api from '../../lib/api'
import { PROVINCES, getMunicipalities, getBarangays } from '../../lib/philippineLocations'

const STEPS = ['Identity', 'Household', 'Origin', 'Health', 'Needs']

const BLANK = {
  full_name: '', age: '', sex: '', contact_number: '', alt_contact: '',
  household_size: 1, household_head_name: '', dependents_info: [], missing_members: [],
  province: '',
  municipality: '', barangay: '',
  address: '',
  evacuation_method: 'voluntary',
  medical_conditions: '',
  allergies: '',
  medications: '', mobility_needs: '',
  is_pregnant: false, has_infants: false, is_older_adult: false, injury_notes: '',
  needs_food: false, needs_water: false, needs_bedding: false, needs_clothing: false,
  needs_hygiene: false, needs_medical: false, needs_psychosocial: false, needs_other: '',
  needs_none: false,
  has_pets: false, shelter_area: '', record_status: 'registered',
}

const MEDICAL_CONDITIONS = [
  ['none',           'No Known Medical Conditions'],
  ['hypertension',   'Hypertension (High Blood Pressure)'],
  ['diabetes',       'Diabetes Mellitus'],
  ['asthma',         'Asthma / Respiratory Condition'],
  ['cardiovascular', 'Cardiovascular Disease'],
  ['arthritis',      'Arthritis / Joint Pain'],
  ['tuberculosis',   'Tuberculosis (TB)'],
  ['epilepsy',       'Epilepsy / Seizure Disorder'],
  ['mental_health',  'Mental Health Condition'],
  ['kidney_disease', 'Kidney Disease'],
  ['cancer',         'Cancer'],
  ['stroke',         'Stroke / CVA'],
  ['other',          'Other'],
]

const ALLERGIES = [
  ['none',        'No Allergies'],
  ['penicillin',  'Penicillin / Antibiotics'],
  ['aspirin',     'Aspirin / NSAIDs'],
  ['sulfa',       'Sulfa Drugs'],
  ['shellfish',   'Shellfish'],
  ['peanuts',     'Peanuts / Tree Nuts'],
  ['eggs',        'Eggs'],
  ['dairy',       'Milk / Dairy'],
  ['insect',      'Bee Stings / Insect Venom'],
  ['dust_pollen', 'Dust / Pollen'],
  ['latex',       'Latex'],
  ['other_food',  'Other Food Allergies'],
  ['other_env',   'Other Environmental Allergies'],
]

function validate(step, form) {
  if (step === 0) {
    if (!form.full_name?.trim())           return 'Full Name is required.'
    if (!form.age || Number(form.age) <= 0) return 'Age is required.'
    if (!form.sex)                          return 'Sex is required.'
    if (!form.contact_number?.trim())       return 'Contact Number is required.'
  }
  if (step === 1) {
    if (!form.household_size || Number(form.household_size) < 1) return 'Household Size is required.'
  }
  if (step === 2) {
    if (!form.municipality)      return 'Municipality is required.'
    if (!form.barangay)          return 'Barangay is required.'
    if (!form.evacuation_method) return 'Evacuation Method is required.'
  }
  if (step === 3) {
    if (!form.medical_conditions) return 'Medical Conditions is required.'
    if (!form.allergies)          return 'Allergies is required.'
  }
  if (step === 4) {
    const hasNeed = ['needs_food','needs_water','needs_bedding','needs_clothing',
                     'needs_hygiene','needs_medical','needs_psychosocial','needs_none']
                   .some(k => form[k]) || form.needs_other?.trim()
    if (!hasNeed) return 'Please select at least one need, or check "No Immediate Needs".'
    if (!form.record_status) return 'Record Status is required.'
  }
  return null
}

// ── Shared form sub-components ────────────────────────────────────────────────

function Badge({ label, color }) {
  const c = { registered: 'bg-green-500/20 text-green-400', draft: 'bg-yellow-500/20 text-yellow-400', needs_verification: 'bg-red-500/20 text-red-400', incomplete: 'bg-slate-500/20 text-slate-400' }
  return <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${c[color] ?? c.draft}`}>{label}</span>
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs text-slate-400 mb-1">{label}</label>
      {children}
    </div>
  )
}

function Input({ label, value, onChange, type = 'text', ...rest }) {
  return (
    <Field label={label}>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} {...rest}
        className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[rgba(245,158,11,0.4)]" />
    </Field>
  )
}

function Select({ label, value, onChange, options, disabled = false }) {
  return (
    <Field label={label}>
      <select value={value} onChange={e => onChange(e.target.value)} disabled={disabled}
        className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[rgba(245,158,11,0.4)] disabled:opacity-50 disabled:cursor-not-allowed">
        <option value="">Select…</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Field>
  )
}

function Checkbox({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-slate-300">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
        className="w-4 h-4 rounded accent-amber-500" />
      {label}
    </label>
  )
}

function StepIndicator({ step }) {
  return (
    <div className="flex gap-1 items-center justify-center mb-6">
      {STEPS.map((s, i) => (
        <div key={s} className="flex items-center gap-1">
          <div className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center transition-all ${i === step ? 'bg-[#f59e0b] text-black' : i < step ? 'bg-[rgba(245,158,11,0.3)] text-[#f59e0b]' : 'bg-[rgba(255,255,255,0.08)] text-slate-500'}`}>
            {i + 1}
          </div>
          {i < STEPS.length - 1 && <div className={`w-6 h-px ${i < step ? 'bg-[#f59e0b]' : 'bg-[rgba(255,255,255,0.1)]'}`} />}
        </div>
      ))}
    </div>
  )
}

// ── Step 1: Identity ──────────────────────────────────────────────────────────

function StepIdentity({ form, setForm }) {
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="sm:col-span-2">
        <Input label="Full Name *" value={form.full_name} onChange={v => f('full_name', v)} placeholder="Last, First Middle" />
      </div>
      <Input label="Age *" type="number" value={form.age} onChange={v => f('age', v)} />
      <Select label="Sex *" value={form.sex} onChange={v => f('sex', v)}
        options={[['male','Male'],['female','Female'],['prefer_not_to_say','Prefer not to say']]} />
      <Input label="Contact Number *" value={form.contact_number} onChange={v => f('contact_number', v)} />
      <Input label="Alternative Contact" value={form.alt_contact} onChange={v => f('alt_contact', v)} />
    </div>
  )
}

// ── Step 2: Household ─────────────────────────────────────────────────────────

function StepHousehold({ form, setForm }) {
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const addDependent = () => setForm(p => ({ ...p, dependents_info: [...p.dependents_info, { name: '', age: '', relationship: '', present: true }] }))
  const updDep = (i, k, v) => setForm(p => { const d = [...p.dependents_info]; d[i] = { ...d[i], [k]: v }; return { ...p, dependents_info: d } })
  const remDep = i => setForm(p => ({ ...p, dependents_info: p.dependents_info.filter((_, j) => j !== i) }))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Input label="Household Size *" type="number" value={form.household_size} onChange={v => f('household_size', v)} />
        <Input label="Household Head" value={form.household_head_name} onChange={v => f('household_head_name', v)} />
      </div>
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-slate-400">Dependents</span>
          <button onClick={addDependent} className="text-[10px] text-[#f59e0b] hover:underline">+ Add</button>
        </div>
        {form.dependents_info.map((d, i) => (
          <div key={i} className="grid grid-cols-4 gap-2 mb-2 items-end">
            <input placeholder="Name" value={d.name} onChange={e => updDep(i,'name',e.target.value)} className="col-span-2 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none" />
            <input placeholder="Age" type="number" value={d.age} onChange={e => updDep(i,'age',e.target.value)} className="bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none" />
            <button onClick={() => remDep(i)} className="text-red-400 hover:text-red-300 text-xs">Remove</button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Step 3: Origin ────────────────────────────────────────────────────────────

function StepOrigin({ form, setForm }) {
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const municipalities = form.province ? getMunicipalities(form.province) : []
  const barangays      = form.municipality ? getBarangays(form.municipality) : []
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Select label="Province *" value={form.province}
        onChange={v => { f('province', v); f('municipality', ''); f('barangay', '') }}
        options={PROVINCES.map(p => [p, p])} />
      <Select label="Municipality *" value={form.municipality}
        onChange={v => { f('municipality', v); f('barangay', '') }}
        options={municipalities.map(m => [m, m])} disabled={!form.province} />
      <Select label="Barangay *" value={form.barangay} onChange={v => f('barangay', v)}
        options={barangays.map(b => [b, b])} disabled={!form.municipality} />
      <Select label="Evacuation Method *" value={form.evacuation_method}
        onChange={v => f('evacuation_method', v)}
        options={[['voluntary','Voluntary'],['rescued','Rescued'],['property_damage','Property Damage'],['other','Other']]} />
      <Input label="Purok/Zone" value={form.address} onChange={v => f('address', v)}
        placeholder="e.g. Purok 1, Zone A" />
      <Input label="Shelter Area" value={form.shelter_area} onChange={v => f('shelter_area', v)}
        placeholder="e.g. Zone A, Block 3" />
    </div>
  )
}

// ── Step 4: Health ────────────────────────────────────────────────────────────

function StepHealth({ form, setForm }) {
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <Select label="Medical Conditions *" value={form.medical_conditions}
            onChange={v => f('medical_conditions', v)} options={MEDICAL_CONDITIONS} />
        </div>
        <div className="sm:col-span-2">
          <Select label="Allergies *" value={form.allergies}
            onChange={v => f('allergies', v)} options={ALLERGIES} />
        </div>
        <Input label="Current Medications" value={form.medications} onChange={v => f('medications', v)} />
        <Input label="Mobility Needs" value={form.mobility_needs} onChange={v => f('mobility_needs', v)} />
        <div className="sm:col-span-2">
          <Input label="Injury Notes" value={form.injury_notes} onChange={v => f('injury_notes', v)} />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Checkbox label="Pregnant"       checked={form.is_pregnant}    onChange={v => f('is_pregnant', v)} />
        <Checkbox label="Has Infants"    checked={form.has_infants}    onChange={v => f('has_infants', v)} />
        <Checkbox label="Older Adult (60+)" checked={form.is_older_adult} onChange={v => f('is_older_adult', v)} />
      </div>
    </div>
  )
}

// ── Step 5: Needs ─────────────────────────────────────────────────────────────

function StepNeeds({ form, setForm }) {
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const needs = [
    ['needs_food','Food'], ['needs_water','Water'], ['needs_bedding','Bedding'],
    ['needs_clothing','Clothing'], ['needs_hygiene','Hygiene Products'],
    ['needs_medical','Medical Assistance'], ['needs_psychosocial','Psychosocial Support'],
  ]
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-400">Select all that apply: *</p>
      <div className="grid grid-cols-2 gap-2">
        {needs.map(([k, l]) => <Checkbox key={k} label={l} checked={form[k]} onChange={v => f(k, v)} />)}
        <Checkbox label="Has Pets"           checked={form.has_pets}    onChange={v => f('has_pets', v)} />
        <Checkbox label="No Immediate Needs" checked={form.needs_none}  onChange={v => f('needs_none', v)} />
      </div>
      <Input label="Other Needs (describe)" value={form.needs_other} onChange={v => f('needs_other', v)} />
      <Select label="Record Status *" value={form.record_status} onChange={v => f('record_status', v)}
        options={[['registered','Registered'],['draft','Draft'],['incomplete','Incomplete'],['needs_verification','Needs Verification']]} />
    </div>
  )
}

// ── Main page component ───────────────────────────────────────────────────────

export default function EvacueeManagement() {
  const { activeCenterId } = useCamp()
  const { user, scope }   = useAuthStore()
  const [records, setRecords]       = useState([])
  const [loading, setLoading]       = useState(true)
  const [search, setSearch]         = useState('')
  const [showForm, setShowForm]     = useState(false)
  const [form, setForm]             = useState(BLANK)
  const [step, setStep]             = useState(0)
  const [stepError, setStepError]   = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [dupWarn, setDupWarn]       = useState(false)

  const load = useCallback(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    api.get(`/evacuee_registrations?center_id=${activeCenterId}`)
      .then(d => setRecords(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false))
  }, [activeCenterId])

  useEffect(() => { load() }, [load])

  const filtered = records.filter(r => !search || r.full_name?.toLowerCase().includes(search.toLowerCase()))

  const openForm = () => {
    setForm({ ...BLANK, province: scope?.province ?? '' })
    setStep(0); setDupWarn(false); setStepError(''); setShowForm(true)
  }

  const checkDuplicate = () => {
    if (!form.full_name) return false
    return records.some(r => r.full_name?.toLowerCase() === form.full_name.toLowerCase())
  }

  const handleNext = async () => {
    const err = validate(step, form)
    if (err) { setStepError(err); return }
    setStepError('')

    if (step === STEPS.length - 1) {
      if (!dupWarn) {
        const dup = checkDuplicate()
        if (dup) { setDupWarn(true); return }
      }
      setSubmitting(true)
      try {
        await api.post('/evacuee_registrations', { ...form, center_id: activeCenterId, camp_manager_id: user?.id })
        setShowForm(false)
        load()
      } catch (e) {
        setStepError(e?.message ?? 'Failed to save. Please try again.')
      } finally {
        setSubmitting(false)
      }
    } else {
      setStep(s => s + 1)
    }
  }

  const handleBack = () => {
    if (step > 0) { setStep(s => s - 1); setStepError('') }
    else setShowForm(false)
  }

  const stepComponents = [StepIdentity, StepHousehold, StepOrigin, StepHealth, StepNeeds]
  const StepComp = stepComponents[step]

  return (
    <div className="p-4 sm:p-6">
      {/* header */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search evacuees…"
            className="w-full pl-9 pr-4 py-2.5 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none" />
        </div>
        <button onClick={openForm} disabled={!activeCenterId}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-sm font-semibold hover:bg-[rgba(245,158,11,0.25)] disabled:opacity-40 transition-all">
          <Plus size={14} />Register Evacuee
        </button>
      </div>

      {loading ? <LoadingState /> : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No evacuees found" description="Register an evacuee to get started." />
      ) : (
        <div className="glass rounded-2xl border border-[rgba(255,255,255,0.08)] overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.08)] text-xs text-slate-500 uppercase tracking-wide">
                <th className="text-left px-4 py-3">Name</th>
                <th className="text-left px-4 py-3 hidden sm:table-cell">Household</th>
                <th className="text-left px-4 py-3 hidden md:table-cell">Arrived</th>
                <th className="text-left px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => (
                <tr key={r.id} className="border-b border-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.03)]">
                  <td className="px-4 py-3 font-medium text-white">{r.full_name}</td>
                  <td className="px-4 py-3 text-slate-400 hidden sm:table-cell">{r.household_size} member{r.household_size !== 1 ? 's' : ''}</td>
                  <td className="px-4 py-3 text-slate-400 hidden md:table-cell">{r.arrival_at ? new Date(r.arrival_at).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-3"><Badge label={r.record_status} color={r.record_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Registration modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="glass border border-[rgba(255,255,255,0.12)] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between p-5 border-b border-[rgba(255,255,255,0.08)]">
              <h3 className="font-bold text-white">Register Evacuee — {STEPS[step]}</h3>
              <button onClick={() => setShowForm(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="p-5">
              <StepIndicator step={step} />
              {dupWarn && (
                <div className="mb-4 flex items-start gap-2 p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-sm">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  A record with this name already exists. Click Register to proceed anyway.
                </div>
              )}
              <StepComp form={form} setForm={setForm} />
              {stepError && (
                <div className="mt-4 flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  {stepError}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between p-5 border-t border-[rgba(255,255,255,0.08)]">
              <button onClick={handleBack}
                className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
                <ChevronLeft size={15} />{step > 0 ? 'Back' : 'Cancel'}
              </button>
              <button onClick={handleNext} disabled={submitting}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-sm font-semibold hover:bg-[rgba(245,158,11,0.25)] disabled:opacity-50">
                {submitting ? <Save size={14} className="animate-spin" /> : <ChevronRight size={14} />}
                {step === STEPS.length - 1 ? (dupWarn ? 'Register Anyway' : 'Register') : 'Next'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
