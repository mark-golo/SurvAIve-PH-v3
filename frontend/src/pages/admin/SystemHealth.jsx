import { useState, useEffect, useCallback } from 'react'
import { Activity, Wifi, WifiOff, Database, Clock, AlertTriangle, CheckCircle, RefreshCw, Inbox, Layers } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getNetworkOnline } from '../../lib/capacitor'
import { db } from '../../lib/db'
import { getAdminTheme } from '../../lib/victimTheme'
import { useAuthStore } from '../../store/auth'

function HealthRow({ icon: Icon, label, value, status }) {
  const color = status === 'ok' ? 'var(--neon-green)' : status === 'warn' ? 'var(--neon-amber)' : 'var(--neon-red)'
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-[rgba(255,255,255,0.05)] last:border-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon size={15} className="shrink-0" style={{ color }} />
        <span className="text-sm text-slate-300 truncate">{label}</span>
      </div>
      <span className="text-xs font-semibold shrink-0" style={{ color }}>{value}</span>
    </div>
  )
}

export function SystemHealth() {
  const { role } = useAuthStore()
  const isLight  = getAdminTheme() === 'light'

  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(false)
  const [checkedAt, setCheckedAt] = useState(null)

  const run = useCallback(async () => {
    setLoading(true)
    const result = {
      network:    getNetworkOnline() ? 'ok' : 'down',
      supabase:   'checking',
      realtime:   'unknown',
      pendingSos: 0,
      failedSos:  0,
      pendingAI:  0,
      appVersion: import.meta.env.VITE_APP_VERSION ?? '(dev)',
    }

    // Supabase ping
    try {
      const { error } = await supabase.from('sos_reports').select('id').limit(1)
      result.supabase = error ? 'error' : 'ok'
    } catch {
      result.supabase = 'error'
    }

    // IndexedDB queue counts
    try {
      const pending = await db.getPendingSOS()
      result.pendingSos = pending.filter(r => !r.permanentError).length
      result.failedSos  = pending.filter(r => !!r.permanentError).length
      const aiPending = await db.getPendingAIReviews()
      result.pendingAI = aiPending.length
    } catch {
      // db unavailable
    }

    // Realtime subscription check (best-effort: at least one live channel means ok)
    const channels = supabase.getChannels?.() ?? []
    result.realtime = channels.some(c => c.state === 'joined') ? 'ok' : 'unknown'

    setStatus(result)
    setCheckedAt(new Date().toLocaleString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    setLoading(false)
  }, [])

  useEffect(() => { run() }, [run])

  if (!['admin', 'superadmin'].includes(role)) return null

  return (
    <div className={`p-4 space-y-4${isLight ? ' light-theme' : ''}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={16} style={{ color: 'var(--neon-blue)' }} />
          <h2 className="text-sm font-bold text-white">System Health</h2>
        </div>
        <button
          onClick={run}
          disabled={loading}
          aria-label="Refresh health status"
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors disabled:opacity-50"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          {checkedAt ? `Checked at ${checkedAt}` : 'Check now'}
        </button>
      </div>

      <div className="glass rounded-2xl p-4">
        {!status ? (
          <p className="text-xs text-slate-500 text-center py-6">Running checks…</p>
        ) : (
          <>
            <HealthRow
              icon={status.network === 'ok' ? Wifi : WifiOff}
              label="Network"
              value={status.network === 'ok' ? 'Online' : 'Offline'}
              status={status.network === 'ok' ? 'ok' : 'error'}
            />
            <HealthRow
              icon={Database}
              label="Supabase"
              value={status.supabase === 'ok' ? 'Connected' : status.supabase === 'checking' ? 'Checking…' : 'Error'}
              status={status.supabase === 'ok' ? 'ok' : status.supabase === 'checking' ? 'warn' : 'error'}
            />
            <HealthRow
              icon={Activity}
              label="Realtime subscriptions"
              value={status.realtime === 'ok' ? 'Active' : 'Unknown'}
              status={status.realtime === 'ok' ? 'ok' : 'warn'}
            />
            <HealthRow
              icon={Clock}
              label="Pending SOS (offline queue)"
              value={String(status.pendingSos)}
              status={status.pendingSos === 0 ? 'ok' : 'warn'}
            />
            <HealthRow
              icon={AlertTriangle}
              label="Failed SOS (permanent errors)"
              value={String(status.failedSos)}
              status={status.failedSos === 0 ? 'ok' : 'error'}
            />
            <HealthRow
              icon={Inbox}
              label="Pending AI review queue"
              value={String(status.pendingAI)}
              status={status.pendingAI === 0 ? 'ok' : 'warn'}
            />
            <HealthRow
              icon={Layers}
              label="App version"
              value={status.appVersion}
              status="ok"
            />
          </>
        )}
      </div>
    </div>
  )
}
