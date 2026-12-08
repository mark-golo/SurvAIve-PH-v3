import { Inbox } from 'lucide-react'

/**
 * Canonical empty-data placeholder. Use when a list/table returns zero records.
 *
 * @param {React.ElementType} [icon]   - Lucide icon component (defaults to Inbox)
 * @param {string} title               - Short heading, e.g. "No incidents found"
 * @param {string} [description]       - Supporting text explaining why it's empty
 * @param {{ label: string, onClick: () => void }} [action] - Optional primary action button
 */
export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
           style={{ background: 'rgba(100,116,139,0.08)', border: '1px solid rgba(100,116,139,0.15)' }}>
        <Icon size={24} className="text-slate-400" strokeWidth={1.5} />
      </div>
      <p className="text-sm font-semibold text-white mb-1">{title}</p>
      {description && (
        <p className="text-xs text-slate-400 max-w-xs leading-relaxed">{description}</p>
      )}
      {action && (
        <button
          onClick={action.onClick}
          className="mt-4 text-xs font-semibold px-4 py-2 rounded-lg transition-colors"
          style={{ background: 'var(--neon-blue)', color: '#fff' }}
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
