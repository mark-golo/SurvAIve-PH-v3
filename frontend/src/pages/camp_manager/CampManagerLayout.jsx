import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useNavigate, useLocation, Outlet } from 'react-router-dom'
import {
  LayoutDashboard, Users, Home, Layers, Heart, Package,
  FileText, Settings2, LogOut, Menu, Tent, ChevronDown, ChevronUp,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuthStore } from '../../store/auth'
import { LogoutConfirmDialog } from '../../components/ui/LogoutConfirmDialog'
import api from '../../lib/api'
import { supabase } from '../../lib/supabase'
import { getCampManagerTheme, saveCampManagerTheme, resolveTheme } from '../../lib/victimTheme'

// ── Camp context — exposes assigned center IDs + center list + theme to all child pages
export const CampContext = createContext({
  centerIds: [], centers: [], activeCenterId: null, setActiveCenterId: () => {},
  theme: 'light', setTheme: () => {},
})
export const useCamp = () => useContext(CampContext)

const NAV_GROUPS = [
  {
    label: 'OVERVIEW',
    items: [
      { icon: LayoutDashboard, label: 'Dashboard',          path: '/camp' },
    ],
  },
  {
    label: 'EVACUEES',
    items: [
      { icon: Users,  label: 'Evacuee Management',    path: '/camp/evacuees' },
      { icon: Home,   label: 'Household Records',     path: '/camp/households' },
      { icon: Layers, label: 'Occupancy Management',  path: '/camp/occupancy' },
    ],
  },
  {
    label: 'CARE',
    items: [
      { icon: Heart,   label: 'Welfare & Assistance', path: '/camp/welfare' },
      { icon: Package, label: 'Relief Inventory',     path: '/camp/inventory' },
    ],
  },
  {
    label: 'REPORTS',
    items: [
      { icon: FileText, label: 'Evacuation Reports', path: '/camp/reports' },
    ],
  },
]

const PAGE_TITLES = {
  '/camp':            'Dashboard',
  '/camp/evacuees':   'Evacuee Management',
  '/camp/households': 'Household Records',
  '/camp/occupancy':  'Occupancy Management',
  '/camp/welfare':    'Welfare & Assistance',
  '/camp/inventory':  'Relief Inventory',
  '/camp/reports':    'Evacuation Reports',
  '/camp/settings':   'Settings',
}

export function CampManagerLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const title = PAGE_TITLES[pathname] ?? 'Camp Manager'

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showLogout, setShowLogout]   = useState(false)
  const [expandedGroups, setExpandedGroups] = useState(() =>
    Object.fromEntries(NAV_GROUPS.map(g => [g.label, true]))
  )

  // Theme
  const [theme, setThemeState] = useState(() => getCampManagerTheme())
  const changeTheme = (v) => { saveCampManagerTheme(v); setThemeState(v) }
  const isLight = resolveTheme(theme) === 'light'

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

  useEffect(() => {
    const active = NAV_GROUPS.find(g => g.items.some(i => i.path === pathname))
    if (active) setExpandedGroups(p => ({ ...p, [active.label]: true }))
  }, [pathname])

  return (
    <CampContext.Provider value={{
      centerIds, centers, activeCenterId, setActiveCenterId,
      theme, setTheme: changeTheme,
    }}>
      <div className={`h-screen overflow-hidden bg-mesh flex relative${isLight ? ' light-theme' : ''}`}>

        {/* Sidebar */}
        <aside className={`
          fixed inset-y-0 left-0 z-50 w-60 glass border-r border-[rgba(255,255,255,0.08)]
          flex flex-col transition-transform duration-300
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          lg:relative lg:translate-x-0
        `}>
          <div className="p-4 border-b border-[rgba(255,255,255,0.08)]">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[rgba(245,158,11,0.3)] to-[rgba(34,197,94,0.3)] flex items-center justify-center">
                <Tent size={14} className="text-[#f59e0b]" />
              </div>
              <div>
                <p className="text-xs font-black text-white">SurvAIve PH</p>
                <p className="text-[9px] text-slate-500">Camp Manager</p>
              </div>
            </div>
            <p className="text-[10px] text-slate-500 truncate">{user?.name ?? 'Camp Manager'}</p>
            {activeCenterId && centers.length > 0 && (
              <p className="text-[9px] text-[#f59e0b] truncate mt-0.5">
                {centers.find(c => c.id === activeCenterId)?.name ?? ''}
              </p>
            )}
          </div>

          <nav className="flex-1 p-3 overflow-y-auto">
            {NAV_GROUPS.map(group => {
              const isOpen = expandedGroups[group.label] ?? true
              return (
                <div key={group.label} className="mb-2">
                  <button
                    onClick={() => setExpandedGroups(p => ({ ...p, [group.label]: !p[group.label] }))}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <span className="text-[9px] font-bold uppercase tracking-widest leading-tight text-left pr-2">{group.label}</span>
                    {isOpen ? <ChevronDown size={14} className="shrink-0 text-slate-500" /> : <ChevronUp size={14} className="shrink-0 text-slate-500" />}
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div key="items" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                        <div className="space-y-0.5 pt-0.5 pl-2">
                          {group.items.map(({ icon: Icon, label, path }) => {
                            const active = pathname === path
                            return (
                              <button key={path} onClick={() => { navigate(path); setSidebarOpen(false) }}
                                className={`w-full flex items-start gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all focus:outline-none ${
                                  active
                                    ? 'bg-[rgba(245,158,11,0.12)] text-[#f59e0b] border border-[rgba(245,158,11,0.2)]'
                                    : 'text-slate-400 hover:text-white hover:bg-[rgba(245,158,11,0.07)] hover:border-[rgba(245,158,11,0.15)] hover:translate-x-0.5 border border-transparent'
                                }`}>
                                <Icon size={16} className="shrink-0 mt-0.5" />
                                <span className="leading-snug text-left">{label}</span>
                              </button>
                            )
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </nav>

          <div className="p-3 border-t border-[rgba(255,255,255,0.08)] space-y-1">
            <button onClick={() => { navigate('/camp/settings'); setSidebarOpen(false) }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all focus:outline-none ${pathname === '/camp/settings' ? 'text-[#f59e0b] bg-[rgba(245,158,11,0.08)]' : 'text-slate-500 hover:text-white'}`}>
              <Settings2 size={15} />Settings
            </button>
            <button onClick={() => setShowLogout(true)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-slate-500 hover:text-white transition-all focus:outline-none">
              <LogOut size={15} />Sign Out
            </button>
          </div>
        </aside>

        {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        {/* Main */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="glass border-b border-[rgba(255,255,255,0.08)] px-4 py-3 flex items-center gap-3">
            <button onClick={() => setSidebarOpen(v => !v)} className="lg:hidden text-slate-400 hover:text-white">
              <Menu size={20} />
            </button>
            <h1 className="font-bold text-white text-sm">{title}</h1>
            {/* Center selector */}
            {centers.length > 1 && (
              <select
                value={activeCenterId ?? ''}
                onChange={e => setActiveCenterId(Number(e.target.value))}
                className="ml-2 text-xs bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-2 py-1 text-slate-300 focus:outline-none"
              >
                {centers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <div className="ml-auto flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#f59e0b] animate-pulse" />
              <span className="text-xs text-slate-500 hidden sm:block">Camp</span>
            </div>
          </header>
          <main className="flex-1 overflow-auto"><Outlet /></main>
        </div>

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
