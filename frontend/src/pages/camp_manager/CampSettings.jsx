import { useState, useEffect } from 'react'
import { User, Building2, Lock, Save, ChevronDown, Sun, Moon, LogOut } from 'lucide-react'
import { useAuthStore } from '../../store/auth'
import { useCamp } from './CampManagerLayout'
import { supabase } from '../../lib/supabase'

function CardAccordion({ title, icon: Icon, iconColor = 'text-slate-400', children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="glass rounded-xl border border-[rgba(255,255,255,0.08)] overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[rgba(255,255,255,0.025)] transition-colors"
      >
        <div className="flex items-center gap-2.5">
          {Icon && <Icon size={15} className={iconColor} />}
          <span className="text-sm font-bold text-white">{title}</span>
        </div>
        <ChevronDown
          size={14}
          className={`text-slate-400 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="border-t border-[rgba(255,255,255,0.08)] px-4 pb-4 pt-3">
          {children}
        </div>
      )}
    </div>
  )
}

function InfoRow({ label, value }) {
  return (
    <div className="flex justify-between py-2 border-b border-[rgba(255,255,255,0.05)] last:border-0 gap-4">
      <span className="text-xs text-slate-500 shrink-0">{label}</span>
      <span className="text-xs text-slate-200 text-right break-words">{value || '—'}</span>
    </div>
  )
}

export default function CampSettings() {
  const { user } = useAuthStore()
  const { centers, theme, setTheme, setShowLogout } = useCamp()

  const [profile, setProfile] = useState(null)
  const [pwForm, setPwForm]   = useState({ current: '', next: '', confirm: '' })
  const [msg, setMsg]         = useState(null)
  const [saving, setSaving]   = useState(false)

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

  const themeOptions = [
    { value: 'light', icon: Sun,  label: 'Light' },
    { value: 'dark',  icon: Moon, label: 'Dark' },
  ]

  return (
    <div className="p-4 space-y-3 max-w-2xl">

      {/* Account Information */}
      <CardAccordion title="Account Information" icon={User} iconColor="text-[#f59e0b]" defaultOpen={true}>
        {profile ? (
          <div className="space-y-0.5">
            <InfoRow label="Name"         value={profile.name} />
            <InfoRow label="Contact"      value={profile.contact_number} />
            <InfoRow label="Gmail"        value={profile.gmail} />
            <InfoRow label="Province"     value={profile.province} />
            <InfoRow label="Municipality" value={profile.municipality} />
            <InfoRow label="Status"       value={profile.status} />
          </div>
        ) : (
          <p className="text-xs text-slate-500 py-2">Loading profile…</p>
        )}
      </CardAccordion>

      {/* Assigned Centers */}
      <CardAccordion title="Assigned Centers" icon={Building2} iconColor="text-[#38bdf8]">
        {centers.length > 0 ? (
          <ul className="space-y-2 pt-1">
            {centers.map(c => (
              <li key={c.id} className="text-xs bg-[rgba(245,158,11,0.07)] border border-[rgba(245,158,11,0.15)] rounded-xl px-4 py-2.5">
                <span className="text-white font-medium">{c.name}</span>
                <span className="text-slate-400"> — {c.municipality}, {c.province}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500 py-2">No centers assigned.</p>
        )}
      </CardAccordion>

      {/* Change Password */}
      <CardAccordion title="Change Password" icon={Lock} iconColor="text-slate-400">
        <div className="space-y-3 pt-1">
          {['current', 'next', 'confirm'].map((key, i) => (
            <input
              key={key}
              type="password"
              placeholder={['Current password', 'New password', 'Confirm new password'][i]}
              value={pwForm[key]}
              onChange={e => setPwForm(p => ({ ...p, [key]: e.target.value }))}
              className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[rgba(245,158,11,0.4)]"
            />
          ))}
          {msg && (
            <p className={`text-xs px-3 py-2 rounded-lg ${msg.type === 'error' ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'}`}>
              {msg.text}
            </p>
          )}
          <button
            onClick={savePassword}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-sm font-semibold hover:bg-[rgba(245,158,11,0.25)] disabled:opacity-50 transition-all"
          >
            <Save size={14} />{saving ? 'Saving…' : 'Update Password'}
          </button>
        </div>
      </CardAccordion>

      {/* Appearance */}
      <CardAccordion title="Appearance" icon={Sun} iconColor="text-[#f59e0b]" defaultOpen={true}>
        <div className="pt-1">
          <p className="text-xs text-slate-500 mb-3">Choose the interface theme for the Camp Manager portal.</p>
          <div className="flex gap-2">
            {themeOptions.map(({ value, icon: Icon, label }) => {
              const active = theme === value
              return (
                <button
                  key={value}
                  onClick={() => setTheme(value)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                    active
                      ? 'bg-[rgba(245,158,11,0.15)] border-[rgba(245,158,11,0.4)] text-[#f59e0b]'
                      : 'glass border-[rgba(255,255,255,0.08)] text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon size={14} />
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </CardAccordion>

      {/* Sign Out */}
      <CardAccordion title="Sign Out" icon={LogOut} iconColor="text-red-400">
        <div className="pt-1">
          <p className="text-xs text-slate-500 mb-3">Sign out of your Camp Manager account.</p>
          <button
            onClick={() => setShowLogout(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-semibold hover:bg-red-500/20 transition-all"
          >
            <LogOut size={14} />Sign Out
          </button>
        </div>
      </CardAccordion>

    </div>
  )
}
