import { useState, useEffect } from 'react'
import {
  User, Building2, Lock, Save, ChevronDown,
  Sun, Shield, Bell, Info, HelpCircle, FileText,
  AlertCircle, CheckCircle, AlertTriangle, Tent,
} from 'lucide-react'
import { useAuthStore } from '../../store/auth'
import { useCamp } from './CampManagerLayout'
import { supabase } from '../../lib/supabase'
import { GlassCard } from '../../components/ui/GlassCard'
import { NeonButton } from '../../components/ui/NeonButton'

// ── Sub-components ────────────────────────────────────────────────────────────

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
        <div className="border-t border-[rgba(255,255,255,0.08)] px-4 pb-4 pt-3 space-y-1">
          {children}
        </div>
      )}
    </div>
  )
}

function RowAccordion({ title, icon: Icon, iconColor = 'text-slate-400', children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:opacity-75 transition-opacity"
      >
        <div className="flex items-center gap-2">
          {Icon && <Icon size={13} className={iconColor} />}
          <span className="text-sm text-slate-200 font-semibold">{title}</span>
        </div>
        <ChevronDown
          size={13}
          className={`text-slate-500 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="pb-2 pl-5 pt-2 border-t border-[rgba(255,255,255,0.05)]">
          {children}
        </div>
      )}
    </div>
  )
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-start justify-between py-2.5 border-b border-[rgba(255,255,255,0.04)] last:border-0 gap-4">
      <span className="text-xs text-slate-500 shrink-0 w-28">{label}</span>
      <span className="text-xs text-slate-200 text-right break-words max-w-[55%]">{value || '—'}</span>
    </div>
  )
}

function AlertToggleRow({ icon: Icon, label, desc, enabled, onToggle }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-[rgba(255,255,255,0.05)] last:border-0">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.25)' }}>
          <Icon size={15} className="text-[#f59e0b]" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">{label}</p>
          {desc && <p className="text-[10px] text-slate-500 mt-0.5">{desc}</p>}
        </div>
      </div>
      <button
        onClick={onToggle}
        className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all shrink-0 ${
          enabled
            ? 'bg-[rgba(245,158,11,0.15)] border-[rgba(245,158,11,0.4)] text-[#f59e0b]'
            : 'text-slate-500 border-[rgba(255,255,255,0.12)] hover:text-slate-300'
        }`}
      >
        {enabled ? 'ON' : 'OFF'}
      </button>
    </div>
  )
}

// ── Main page component ───────────────────────────────────────────────────────

export default function CampSettings() {
  const { user } = useAuthStore()
  const { centers, theme, setTheme, setShowLogout, vacancyAlertsEnabled, setVacancyAlertsEnabled } = useCamp()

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

  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light')

  return (
    <div className="p-4 sm:p-6 space-y-3 max-w-2xl mx-auto">

      {/* ── Profile card ─────────────────────────────────────────────── */}
      <GlassCard>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[rgba(245,158,11,0.2)] to-[rgba(34,197,94,0.2)] border border-[rgba(245,158,11,0.2)] flex items-center justify-center shrink-0">
            <Tent size={22} className="text-[#f59e0b]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-white text-sm truncate">{profile?.name ?? user?.name ?? 'Camp Manager'}</p>
            <p className="text-xs text-slate-500">
              Camp Manager ·{' '}
              <span className={profile?.status === 'active' ? 'text-[#22c55e]' : 'text-[#ef4444]'}>
                {profile?.status ?? 'active'}
              </span>
            </p>
          </div>
        </div>
      </GlassCard>

      {/* ── 1. Camp Manager Information ──────────────────────────────── */}
      <CardAccordion title="Camp Manager Information" icon={User} iconColor="text-[#f59e0b]" defaultOpen={true}>
        {profile ? (
          <>
            <InfoRow label="Name"         value={profile.name} />
            <InfoRow label="Contact"      value={profile.contact_number} />
            <InfoRow label="Gmail"        value={profile.gmail} />
            <InfoRow label="Province"     value={profile.province} />
            <InfoRow label="Municipality" value={profile.municipality} />
            <InfoRow label="Status"       value={profile.status} />
          </>
        ) : (
          <p className="text-xs text-slate-500 py-2">Loading profile…</p>
        )}
      </CardAccordion>

      {/* ── 2. Assigned Centers ──────────────────────────────────────── */}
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

      {/* ── 3. Account & Preferences ─────────────────────────────────── */}
      <CardAccordion title="Account & Preferences" icon={Shield} iconColor="text-[#8b5cf6]">

        {/* Security & Privacy */}
        <RowAccordion title="Security & Privacy" icon={Lock} iconColor="text-slate-400">

          {/* Change Password */}
          <RowAccordion title="Change Password" icon={Lock} iconColor="text-slate-500">
            <div className="space-y-3 mt-2">
              {['current', 'next', 'confirm'].map((key, i) => (
                <div key={key}>
                  <label className="block text-[11px] text-slate-500 mb-1.5">
                    {['Current Password', 'New Password', 'Confirm New Password'][i]}
                  </label>
                  <input
                    type="password"
                    placeholder={['Enter current password', 'At least 8 characters', 'Re-enter new password'][i]}
                    value={pwForm[key]}
                    onChange={e => setPwForm(p => ({ ...p, [key]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl glass border border-[rgba(255,255,255,0.08)] text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[rgba(245,158,11,0.4)] transition-colors"
                  />
                </div>
              ))}
              {msg && (
                <div className={`flex items-center gap-1.5 text-xs ${msg.type === 'error' ? 'text-[#ef4444]' : 'text-[#22c55e]'}`}>
                  {msg.type === 'error' ? <AlertCircle size={13} /> : <CheckCircle size={13} />}
                  {msg.text}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  onClick={savePassword}
                  disabled={saving}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.3)] text-[#f59e0b] text-sm font-semibold hover:bg-[rgba(245,158,11,0.25)] disabled:opacity-50 transition-all"
                >
                  <Save size={13} />{saving ? 'Saving…' : 'Update Password'}
                </button>
              </div>
            </div>
          </RowAccordion>

        </RowAccordion>

        {/* Notifications & Preferences */}
        <RowAccordion title="Notifications & Preferences" icon={Bell} iconColor="text-slate-400">

          {/* Appearance */}
          <RowAccordion title="Appearance" icon={Sun} iconColor="text-[#f59e0b]">
            <div className="flex items-center justify-between py-2 mt-1">
              <div>
                <p className="text-sm text-white font-medium">Light Mode</p>
                <p className="text-xs text-slate-500 mt-0.5">Switch to a brighter, easier-to-read interface</p>
              </div>
              <button
                onClick={toggleTheme}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  theme === 'light' ? 'bg-[#f59e0b]' : 'bg-slate-700'
                }`}
              >
                <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white ring-0 transition duration-200 ease-in-out ${
                  theme === 'light' ? 'translate-x-5' : 'translate-x-0'
                }`} />
              </button>
            </div>
          </RowAccordion>

          {/* Vacancy & Resources Alerts */}
          <RowAccordion title="Vacancy & Resources Alerts" icon={Bell} iconColor="text-[#f59e0b]">
            <div className="mt-2">
              <AlertToggleRow
                icon={AlertTriangle}
                label="Vacancy & Resources Alerts"
                desc="Get notified about available vacancies and resource levels in your assigned centers."
                enabled={vacancyAlertsEnabled}
                onToggle={() => setVacancyAlertsEnabled(v => !v)}
              />
            </div>
          </RowAccordion>

        </RowAccordion>

      </CardAccordion>

      {/* ── 4. Support & Information ─────────────────────────────────── */}
      <CardAccordion title="Support & Information" icon={Info} iconColor="text-[#f59e0b]">

        <RowAccordion title="Help & Support" icon={HelpCircle} iconColor="text-slate-400">
          <div className="space-y-2 mt-2">
            <p className="text-xs text-slate-400 leading-relaxed">
              For assistance, contact your DRRMO Coordinator or the Municipal Disaster Risk Reduction Management Office.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Monitor the <span className="text-[#f59e0b] font-semibold">Evacuees</span> and <span className="text-[#f59e0b] font-semibold">Care</span> tabs for real-time evacuation center data.
            </p>
          </div>
        </RowAccordion>

        <RowAccordion title="Terms & Privacy Policy" icon={FileText} iconColor="text-slate-400">
          <div className="space-y-2 mt-2">
            <p className="text-xs text-slate-400 leading-relaxed">
              All evacuation center and evacuee data is handled in accordance with NDRRMC protocols. Personal information accessed through this system is strictly for disaster response and management purposes.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Unauthorized disclosure of evacuee data is prohibited under applicable data privacy regulations.
            </p>
          </div>
        </RowAccordion>

        <RowAccordion title="About SurvAIve PH" icon={Info} iconColor="text-slate-400">
          <div className="space-y-2 mt-2">
            <p className="text-xs text-slate-400 leading-relaxed">
              <span className="text-white font-semibold">SurvAIve PH</span> is an AI-powered emergency response and rescue coordination system built for the Philippines.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Features include real-time SOS dispatch, responder queue management, an AI field response assistant, and smart evacuation center coordination.
            </p>
            <p className="text-xs text-slate-500">Version 3.0 · 2024</p>
          </div>
        </RowAccordion>

      </CardAccordion>

      {/* ── Sign Out ─────────────────────────────────────────────────── */}
      <NeonButton noGlow variant="ghost" onClick={() => setShowLogout(true)} className="w-full">
        Sign Out
      </NeonButton>

      <p className="text-center text-[10px] text-slate-600">SurvAIve PH</p>

    </div>
  )
}
