import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Clock, WifiOff, Home, List, Map, Sparkles, Settings, RefreshCw } from 'lucide-react'
import { MobileNavBar, TopBar } from '../../components/ui/NavBar'
import { PriorityCard } from '../../components/ui/PriorityCard'
import { NeonButton } from '../../components/ui/NeonButton'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { getResponderTheme } from '../../lib/victimTheme'
import { getNetworkOnline, onNetworkChange } from '../../lib/capacitor'
import { supabase } from '../../lib/supabase'

const NAV = [
  { icon: Home,     label: 'Home',     path: '/responder'          },
  { icon: List,     label: 'Queue',    path: '/responder/queue'    },
  { icon: Map,      label: 'Map',      path: '/responder/map'      },
  { icon: Sparkles, label: 'AI',       path: '/responder/assistant' },
  { icon: Settings, label: 'Settings', path: '/responder/settings' },
]

function priorityLabel(score) {
  if (score >= 80) return 'CRITICAL'
  if (score >= 60) return 'HIGH'
  if (score >= 40) return 'MODERATE'
  return 'LOW'
}

function fmtDate(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function ResponderHistory() {
  const navigate   = useNavigate()
  const [isLight]  = useState(() => getResponderTheme() === 'light')
  const [isOnline, setIsOnline] = useState(getNetworkOnline())
  useEffect(() => {
    const h = onNetworkChange(connected => setIsOnline(connected))
    return () => { h.then(handle => handle.remove()).catch(() => {}) }
  }, [])
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(false)
  const [filter, setFilter]   = useState('all')
  const [reloadKey, setReloadKey] = useState(0)
  const responderIdRef = useRef(null)

  async function load() {
    if (reports.length === 0) setLoading(true)
    try {
      // Resolve responder ID once per session — skip auth + lookup on subsequent polls
      if (!responderIdRef.current) {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        const contact = authUser?.user_metadata?.contact_number
        if (!contact) { setReports([]); return }

        const { data: responderRow } = await supabase
          .from('responders')
          .select('id')
          .eq('contact_number', contact)
          .single()

        if (!responderRow?.id) { setReports([]); return }
        responderIdRef.current = responderRow.id
      }

      const { data, error } = await supabase
        .from('sos_reports')
        .select('*')
        .eq('assigned_responder_id', responderIdRef.current)
        .eq('rescue_status', 'rescued')
        .order('confirmed_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(100)

      if (!error) {
        const enriched = (data ?? []).map(r => ({
          ...r,
          priority: priorityLabel(r.ai_priority_score ?? 50),
          time_ago: fmtDate(r.confirmed_at ?? r.created_at),
        }))
        setReports(enriched)
      }
    } catch {
      setReports([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isOnline) load()
  }, [isOnline, reloadKey])

  useEffect(() => {
    if (!isOnline) return
    const poll = setInterval(() => setReloadKey(k => k + 1), 30_000)
    return () => clearInterval(poll)
  }, [isOnline])

  const filtered = filter === 'all'
    ? reports
    : reports.filter(r => r.priority === filter.toUpperCase())

  return (
    <div className={`min-h-screen bg-mesh flex flex-col pb-nav${isLight ? ' light-theme' : ''}`}>
      <TopBar
        title="Victim Queue"
        subtitle={`${reports.length} total`}
        onBack
        rightSlot={
          <NeonButton noGlow size="sm" variant="ghost" onClick={load} loading={loading}>
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          </NeonButton>
        }
      />

      {/* Section switcher */}
      <div className="flex gap-1 px-4 pt-3 pb-0 shrink-0">
        <button
          onClick={() => navigate('/responder/queue')}
          className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all text-slate-400 border border-transparent hover:text-white"
        >
          Response Tracking
        </button>
        <button
          className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all bg-[rgba(0,212,255,0.15)] text-[#00d4ff] border border-[rgba(0,212,255,0.3)]"
        >
          Incident History
        </button>
      </div>

      {/* Filter chips */}
      <div className="px-4 py-2 flex gap-2">
        {['all', 'critical', 'high', 'moderate'].map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold border transition-all capitalize ${
              filter === f
                ? 'bg-[rgba(0,212,255,0.15)] border-[rgba(0,212,255,0.5)] text-[#00d4ff]'
                : 'glass border-[rgba(255,255,255,0.08)] text-slate-400'
            }`}>{f}</button>
        ))}
      </div>

      <main className="flex-1 px-4 pb-4 space-y-2">
        {!isOnline ? (
          <EmptyState icon={WifiOff} title="You are offline" description="Incident history requires an internet connection." />
        ) : loading && reports.length === 0 ? (
          <LoadingState />
        ) : (
          <>
            <AnimatePresence>
              {filtered.map((report, i) => (
                <motion.div
                  key={report.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06 }}
                >
                  <PriorityCard
                    report={report}
                    navigateTo={`/responder/rescue/${report.id}`}
                  />
                </motion.div>
              ))}
            </AnimatePresence>

            {filtered.length === 0 && (
              <EmptyState title="No completed rescues" description="Rescues in this filter will appear here." icon={Clock} />
            )}
          </>
        )}
      </main>

      <MobileNavBar items={NAV} />
    </div>
  )
}
