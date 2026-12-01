import { useState } from 'react'
import { ShieldCheck, LogOut, User, Lock } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/auth'
import { getSuperAdminTheme, saveSuperAdminTheme, resolveTheme } from '../../lib/victimTheme'
import { ThemeToggle } from '../../components/ui/ThemeToggle'
import { LogoutConfirmDialog } from '../../components/ui/LogoutConfirmDialog'

export function SuperAdminHome() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const [showLogout, setShowLogout] = useState(false)

  const [theme, setThemeState] = useState(() => resolveTheme(getSuperAdminTheme()))
  function handleThemeChange(next) {
    saveSuperAdminTheme(next)
    setThemeState(next)
  }

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  return (
    <div className={`min-h-screen bg-mesh ${theme === 'light' ? 'light-theme' : ''} flex flex-col`}>
      {/* Header */}
      <div className="glass border-b border-[var(--glass-border)] px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <ShieldCheck size={18} className="text-[var(--neon-orange,#f97316)]" />
          <span className="text-sm font-bold text-white">SurvAIve PH — National Portal</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle theme={theme} onChange={handleThemeChange} />
          <button
            onClick={() => setShowLogout(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 text-xs hover:bg-red-500/10 transition-colors"
          >
            <LogOut size={12} /> Logout
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4">
          {/* Identity card */}
          <div className="glass rounded-2xl p-5 border border-[var(--glass-border)]">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[rgba(249,115,22,0.12)] border border-[rgba(249,115,22,0.3)] flex items-center justify-center shrink-0">
                <User size={18} className="text-[#f97316]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Logged in as</p>
                <p className="text-sm font-bold text-white mt-0.5 truncate">{user?.name ?? 'Super Admin'}</p>
                <p className="text-[11px] text-[#f97316] mt-0.5">{user?.contact_number ?? ''}</p>
              </div>
              <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[rgba(249,115,22,0.15)] text-[#f97316] border border-[rgba(249,115,22,0.3)]">
                SUPER ADMIN
              </span>
            </div>
          </div>

          {/* Under-construction notice */}
          <div className="glass rounded-2xl p-5 border border-[var(--glass-border)] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[rgba(249,115,22,0.08)] border border-[rgba(249,115,22,0.2)] flex items-center justify-center mx-auto">
              <Lock size={22} className="text-[#f97316]" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">National Portal</p>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                The Super Admin national dashboard is currently under development. Provincial analytics, escalation management, and national reporting features will be available here.
              </p>
            </div>
          </div>
        </div>
      </div>

      {showLogout && (
        <LogoutConfirmDialog
          role="superadmin"
          onConfirm={handleLogout}
          onCancel={() => setShowLogout(false)}
        />
      )}
    </div>
  )
}
