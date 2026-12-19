import { useState, useEffect } from 'react'
import { User, Building2, Lock, Save } from 'lucide-react'
import { useAuthStore } from '../../store/auth'
import { useCamp } from './CampManagerLayout'
import { supabase } from '../../lib/supabase'

export default function CampSettings() {
  const { user } = useAuthStore()
  const { centers } = useCamp()

  const [profile, setProfile]   = useState(null)
  const [pwForm, setPwForm]     = useState({ current: '', next: '', confirm: '' })
  const [msg, setMsg]           = useState(null)
  const [saving, setSaving]     = useState(false)

  useEffect(() => {
    if (!user?.id) return
    supabase.from('camp_managers').select('*').eq('id', user.id).maybeSingle()
      .then(({ data }) => { if (data) setProfile(data) })
      .catch(() => {})
  }, [user?.id])

  const savePassword = async () => {
    if (pwForm.next !== pwForm.confirm) { setMsg({ type: 'error', text: 'Passwords do not match.' }); return }
    if (pwForm.next.length < 8) { setMsg({ type: 'error', text: 'Password must be at least 8 characters.' }); return }
    setSaving(true); setMsg(null)
    try {
      const { error } = await supabase.auth.updateUser({ password: pwForm.next })
      if (error) throw error
      setMsg({ type: 'success', text: 'Password updated.' })
      setPwForm({ current: '', next: '', confirm: '' })
    } catch (e) {
      setMsg({ type: 'error', text: e?.message ?? 'Failed to update password.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-6 max-w-2xl space-y-6">
      {/* Profile */}
      <section className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl p-5">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
          <User size={13} />Account Info
        </h2>
        {profile ? (
          <div className="space-y-2 text-sm">
            <Row label="Name"           value={profile.name} />
            <Row label="Contact"        value={profile.contact_number ?? '—'} />
            <Row label="Gmail"          value={profile.gmail ?? '—'} />
            <Row label="Province"       value={profile.province ?? '—'} />
            <Row label="Municipality"   value={profile.municipality ?? '—'} />
            <Row label="Status"         value={profile.status} />
          </div>
        ) : (
          <p className="text-xs text-slate-500">Loading profile…</p>
        )}
      </section>

      {/* Assigned Centers */}
      <section className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl p-5">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
          <Building2 size={13} />Assigned Centers
        </h2>
        {centers.length > 0 ? (
          <ul className="space-y-2">
            {centers.map(c => (
              <li key={c.id} className="text-sm text-white bg-[rgba(245,158,11,0.07)] border border-[rgba(245,158,11,0.15)] rounded-xl px-4 py-2">
                {c.name} — <span className="text-slate-400">{c.municipality}, {c.province}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500">No centers assigned.</p>
        )}
      </section>

      {/* Password */}
      <section className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl p-5">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
          <Lock size={13} />Change Password
        </h2>
        <div className="space-y-3">
          {['current', 'next', 'confirm'].map((key, i) => (
            <input key={key} type="password" placeholder={['Current password', 'New password', 'Confirm new password'][i]}
              value={pwForm[key]} onChange={e => setPwForm(p => ({ ...p, [key]: e.target.value }))}
              className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[rgba(245,158,11,0.4)]"
            />
          ))}
          {msg && (
            <p className={`text-xs px-3 py-2 rounded-lg ${msg.type === 'error' ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'}`}>
              {msg.text}
            </p>
          )}
          <button onClick={savePassword} disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-sm font-semibold hover:bg-[rgba(245,158,11,0.25)] disabled:opacity-50 transition-all">
            <Save size={14} />{saving ? 'Saving…' : 'Update Password'}
          </button>
        </div>
      </section>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between py-1.5 border-b border-[rgba(255,255,255,0.05)]">
      <span className="text-slate-500">{label}</span>
      <span className="text-white">{value}</span>
    </div>
  )
}
