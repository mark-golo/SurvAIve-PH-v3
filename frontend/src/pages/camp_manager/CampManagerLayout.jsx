import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useNavigate, useLocation, Outlet } from 'react-router-dom'
import { Home, Users, Heart, FileText, Settings2, Tent } from 'lucide-react'
import { useAuthStore } from '../../store/auth'
import { LogoutConfirmDialog } from '../../components/ui/LogoutConfirmDialog'
import api from '../../lib/api'
import { supabase } from '../../lib/supabase'
import { getCampManagerTheme, saveCampManagerTheme, resolveTheme } from '../../lib/victimTheme'

// ── Camp context — exposes assigned center IDs + center list + theme + logout to all child pages
export const CampContext = createContext({
  centerIds: [], centers: [], activeCenterId: null, setActiveCenterId: () => {},
  theme: 'light', setTheme: () => {},
  setShowLogout: () => {},
  vacancyAlertsEnabled: true, setVacancyAlertsEnabled: () => {},
})
export const useCamp = () => useContext(CampContext)

const BOTTOM_NAV = [
  { icon: Home,      label: 'Home',     path: '/camp',          group: ['/camp'] },
  { icon: Users,     label: 'Evacuees', path: '/camp/evacuees', group: ['/camp/evacuees', '/camp/households', '/camp/occupancy'] },
  { icon: Heart,     label: 'Care',     path: '/camp/welfare',  group: ['/camp/welfare', '/camp/inventory'] },
  { icon: FileText,  label: 'Reports',  path: '/camp/reports',  group: ['/camp/reports'] },
  { icon: Settings2, label: 'Settings', path: '/camp/settings', group: ['/camp/settings'] },
]

const EVACUEE_TABS = [
  { label: 'Evacuees',   path: '/camp/evacuees' },
  { label: 'Households', path: '/camp/households' },
  { label: 'Occupancy',  path: '/camp/occupancy' },
]
const CARE_TABS = [
  { label: 'Welfare',   path: '/camp/welfare' },
  { label: 'Inventory', path: '/camp/inventory' },
]

const EVACUEE_PATHS = new Set(EVACUEE_TABS.map(t => t.path))
const CARE_PATHS    = new Set(CARE_TABS.map(t => t.path))

export function CampManagerLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()

  const [showLogout, setShowLogout] = useState(false)

  // Theme
  const [theme, setThemeState] = useState(() => getCampManagerTheme())
  const changeTheme = (v) => { saveCampManagerTheme(v); setThemeState(v) }
  const isLight = resolveTheme(theme) === 'light'

  // Vacancy alerts preference
  const [vacancyAlertsEnabled, setVacancyAlertsEnabledState] = useState(() => {
    try { return localStorage.getItem('survAIve-camp-vacancy-alerts') !== 'false' } catch { return true }
  })
  const setVacancyAlertsEnabled = (v) => {
    const next = typeof v === 'function' ? v(vacancyAlertsEnabled) : v
    try { localStorage.setItem('survAIve-camp-vacancy-alerts', String(next)) } catch {}
    setVacancyAlertsEnabledState(next)
  }

  // Camp context state
  const [centerIds, setCenterIds]           = useState([])
  const [centers, setCenters]               = useState([])
  const [activeCenterId, setActiveCenterId] = useState(null)

  const loadProfile = useCallback(() => {
    if (!user?.id) return
    supabase.from('camp_managers').select('*').eq('id', user.id).maybeSingle()
      .then(({ data }) => {
        if (!data) return
        const ids = Array.isArray(data.center_ids) ? data.center_ids : []
        setCenterIds(ids)
        if (ids.length > 0) {
          api.get('/evacuation_centers').then(all => {
            const assigned = Array.isArray(all) ? all.filter(c => ids.includes(c.id)) : []
            setCenters(assigned)
            if (assigned.length === 1) setActiveCenterId(assigned[0].id)
          }).catch(() => {})
        }
      })
      .catch(() => {})
  }, [user?.id])

  useEffect(() => { loadProfile() }, [loadProfile])

  const activeCenterName = centers.find(c => c.id === activeCenterId)?.name ?? null

  return (
    <CampContext.Provider value={{
      centerIds, centers, activeCenterId, setActiveCenterId,
      theme, setTheme: changeTheme,
      setShowLogout,
      vacancyAlertsEnabled, setVacancyAlertsEnabled,
    }}>
      <div className={`h-screen bg-mesh flex flex-col overflow-hidden${isLight ? ' light-theme' : ''}`}>

        {/* Top header */}
        <header
          style={{ background: 'var(--nav-bg)', paddingTop: 'calc(0.75rem + env(safe-area-inset-top, 0px))' }}
          className="border-b border-[rgba(0,0,0,0.12)] px-4 pb-3 flex items-center gap-3 shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[rgba(245,158,11,0.3)] to-[rgba(34,197,94,0.3)] flex items-center justify-center shrink-0">
            <Tent size={14} className="text-[#f59e0b]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black text-white leading-none">SurvAIve PH</p>
            <p className="text-[9px] text-slate-500 leading-tight">Camp Manager</p>
          </div>

          {/* Center selector */}
          {centers.length > 1 && (
            <select
              value={activeCenterId ?? ''}
              onChange={e => setActiveCenterId(Number(e.target.value))}
              className="ml-2 text-xs bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1 text-slate-300 focus:outline-none max-w-[140px]"
            >
              {centers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          {centers.length === 1 && activeCenterName && (
            <span className="text-[9px] text-[#f59e0b] ml-2 truncate max-w-[120px]">{activeCenterName}</span>
          )}

          <div className="ml-auto flex items-center gap-2 shrink-0">
            <div className="w-2 h-2 rounded-full bg-[#f59e0b] animate-pulse" />
            <span className="text-xs text-slate-400 hidden sm:block truncate max-w-[80px]">{user?.name ?? 'Camp'}</span>
          </div>
        </header>

        {/* Secondary tab bar — Evacuees section */}
        {EVACUEE_PATHS.has(pathname) && (
          <div
            style={{ background: 'var(--nav-bg)' }}
            className="border-b border-[rgba(0,0,0,0.1)] px-3 flex gap-1 shrink-0 overflow-x-auto"
          >
            {EVACUEE_TABS.map(t => (
              <button
                key={t.path}
                onClick={() => navigate(t.path)}
                className={`px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all shrink-0 ${
                  pathname === t.path
                    ? 'text-[#f59e0b] border-[#f59e0b]'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Secondary tab bar — Care section */}
        {CARE_PATHS.has(pathname) && (
          <div
            style={{ background: 'var(--nav-bg)' }}
            className="border-b border-[rgba(0,0,0,0.1)] px-3 flex gap-1 shrink-0 overflow-x-auto"
          >
            {CARE_TABS.map(t => (
              <button
                key={t.path}
                onClick={() => navigate(t.path)}
                className={`px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all shrink-0 ${
                  pathname === t.path
                    ? 'text-[#f59e0b] border-[#f59e0b]'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Scrollable main content */}
        <main className="flex-1 overflow-y-auto pb-nav">
          <Outlet />
        </main>

        {/* Fixed bottom navigation bar */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-50 border-t border-[rgba(0,0,0,0.12)]"
          style={{ background: 'var(--nav-bg)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="flex items-center justify-around px-2 py-2 max-w-md mx-auto">
            {BOTTOM_NAV.map(({ icon: Icon, label, path, group }) => {
              const active = group.includes(pathname)
              return (
                <button
                  key={path}
                  onClick={() => navigate(path)}
                  className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all duration-200 min-w-[52px] ${
                    active
                      ? 'text-[#f59e0b] bg-[rgba(245,158,11,0.1)]'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Icon size={20} />
                  <span className="text-[10px] font-medium">{label}</span>
                </button>
              )
            })}
          </div>
        </nav>

        {showLogout && (
          <LogoutConfirmDialog
            role="camp_manager"
            onConfirm={() => { logout(); navigate('/') }}
            onCancel={() => setShowLogout(false)}
          />
        )}
      </div>
    </CampContext.Provider>
  )
}
