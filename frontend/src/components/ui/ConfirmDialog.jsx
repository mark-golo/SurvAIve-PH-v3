import { AlertTriangle, X } from 'lucide-react'
import { NeonButton } from './NeonButton'

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel  = 'Cancel',
  onConfirm,
  onCancel,
  danger = false,
}) {
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="glass rounded-2xl border border-[rgba(255,255,255,0.08)] p-6 max-w-sm w-full space-y-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={danger
              ? { background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)' }
              : { background: 'rgba(100,116,139,0.1)',  border: '1px solid rgba(100,116,139,0.2)' }
            }
          >
            <AlertTriangle
              size={18}
              style={{ color: danger ? 'var(--neon-red)' : 'var(--neon-blue)' }}
              strokeWidth={1.5}
            />
          </div>
          <button
            onClick={onCancel}
            aria-label="Close dialog"
            className="text-slate-500 hover:text-white transition-colors shrink-0 mt-0.5"
          >
            <X size={16} />
          </button>
        </div>

        <div>
          <p className="text-base font-bold text-white">{title}</p>
          {message && (
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">{message}</p>
          )}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <NeonButton
            variant={danger ? 'red' : 'blue'}
            onClick={onConfirm}
            className="w-full"
          >
            {confirmLabel}
          </NeonButton>
          <NeonButton variant="ghost" onClick={onCancel} className="w-full">
            {cancelLabel}
          </NeonButton>
        </div>
      </div>
    </div>
  )
}
