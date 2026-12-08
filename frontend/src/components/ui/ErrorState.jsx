import { AlertTriangle } from 'lucide-react'

/**
 * Canonical error placeholder. Use when a fetch or operation failed.
 *
 * @param {string} [message]        - Error description shown to the user
 * @param {() => void} [onRetry]    - If provided, renders a "Try again" button
 */
export function ErrorState({ message = 'Something went wrong.', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
           style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
        <AlertTriangle size={24} style={{ color: 'var(--neon-red)' }} strokeWidth={1.5} />
      </div>
      <p className="text-sm font-semibold text-white">Error</p>
      <p className="text-xs text-slate-400 max-w-xs leading-relaxed">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-1 text-xs font-semibold px-4 py-2 rounded-lg transition-colors"
          style={{ background: 'rgba(239,68,68,0.12)', color: 'var(--neon-red)', border: '1px solid rgba(239,68,68,0.25)' }}
        >
          Try again
        </button>
      )}
    </div>
  )
}
