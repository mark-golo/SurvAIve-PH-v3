import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { getResponderTheme } from '../../lib/victimTheme'
import { motion, AnimatePresence } from 'framer-motion'
import { Home, List, Map, Sparkles, Settings, RefreshCw, SortAsc } from 'lucide-react'
import { TopBar, MobileNavBar } from '../../components/ui/NavBar'
import { PriorityCard } from '../../components/ui/PriorityCard'
import { NeonButton } from '../../components/ui/NeonButton'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import api from '../../lib/api'
import { useAuthStore } from '../../store/auth'
import { supabase } from '../../lib/supabase'

const NAV = [
  { icon: Home,     label: 'Home',     path: '/responder'          },
  { icon: List,     label: 'Queue',    path: '/responder/queue'    },
  { icon: Map,      label: 'Map',      path: '/responder/map'      },
  { icon: Sparkles, label: 'AI',       path: '/responder/assistant' },
  { icon: Settings, label: 'Settings', path: '/responder/settings' },
]

export function VictimQueue() {
  const navigate = useNavigate()
  const { scope } = useAuthStore()
  const [isLight] = useState(() => getResponderTheme() === 'light')
  const [queue, setQueue] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')

  const muni = scope?.municipality

  const refresh = useCallback(async () => {
    setQueue(q => { if (q.length === 0) setLoading(true); return q })
    try {
      const url = muni
        ? `/sos?assigned_to=me&municipality=${encodeURIComponent(muni)}`
        : '/sos?assigned_to=me'
      const res = await api.get(url)
      setQueue(res.map(r => {
        const s       = r.ai_priority_score ?? 50
        const isFlagged = r.flagged ?? false
        const adj     = isFlagged ? Math.max(0, s - 20) : s
        return {
          ...r,
          priority: adj >= 80 ? 'CRITICAL' : adj >= 60 ? 'HIGH' : adj >= 40 ? 'MODERATE' : 'LOW',
        }
      }))
    } catch (err) { console.warn('[VictimQueue] refresh failed:', err?.message) }
    setLoading(false)
  }, [muni])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    const ch = supabase.channel('vq-sos-status')
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_reports' },
        payload => {
          const r = payload.new
          if (muni && r.municipality !== null && r.municipality?.toLowerCase() !== muni.toLowerCase()) return
          setQueue(prev => prev.map(x =>
            x.id === r.id ? {
              ...x,
              rescue_status:     r.rescue_status     ?? x.rescue_status,
              ai_priority_score: r.ai_priority_score ?? x.ai_priority_score,
              flagged:           r.flagged            ?? x.flagged ?? false,
              dismissed:         r.dismissed          ?? x.dismissed,
              removed_from_view: r.removed_from_view ?? x.removed_from_view,
              priority: (() => {
                const s = r.ai_priority_score ?? x.ai_priority_score
                if (s == null) return x.priority
                const isFlagged = r.flagged ?? x.flagged ?? false
                const adj = isFlagged ? Math.max(0, s - 20) : s
                return adj >= 80 ? 'CRITICAL' : adj >= 60 ? 'HIGH' : adj >= 40 ? 'MODERATE' : 'LOW'
              })(),
              source_channel:    r.source_channel    ?? x.source_channel,
            } : x
          ))
        }
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sos_reports' },
        payload => {
          const r = payload.new
          if (muni && r.municipality !== null && r.municipality?.toLowerCase() !== muni.toLowerCase()) return
          refresh()
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [muni, refresh])

  // Polling fallback — keeps the queue fresh every 30 s
  useEffect(() => {
    const id = setInterval(refresh, 30_000)
    return () => clearInterval(id)
  }, [refresh])

  const activeQueue = queue.filter(r => r.rescue_status !== 'rescued' && !r.dismissed && !r.removed_from_view)
  const filtered = filter === 'all'
    ? activeQueue
    : activeQueue.filter(r => r.priority === filter.toUpperCase())

  return (
    <div className={`min-h-screen bg-mesh flex flex-col pb-nav${isLight ? ' light-theme' : ''}`}>
      <TopBar
        title="Victim Queue"
        subtitle={`${activeQueue.filter(r => r.priority === 'CRITICAL').length} critical · ${activeQueue.length} total`}
        onBack
        rightSlot={
          <NeonButton noGlow size="sm" variant="ghost" onClick={refresh} loading={loading}>
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          </NeonButton>
        }
      />

      {/* Section switcher */}
      <div className="flex gap-1 px-4 pt-3 pb-0 shrink-0">
        <button
          className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all bg-[rgba(0,212,255,0.15)] text-[#00d4ff] border border-[rgba(0,212,255,0.3)]"
        >
          Response Tracking
        </button>
        <button
          onClick={() => navigate('/responder/queue/history')}
          className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all text-slate-400 border border-transparent hover:text-white"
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

        {loading && queue.length === 0 ? (
          <LoadingState message="Loading queue…" />
        ) : filtered.length === 0 ? (
          <EmptyState title="No victims in this filter" description="Try a different priority filter." />
        ) : null}
      </main>

      <MobileNavBar items={NAV} />
    </div>
  )
}
