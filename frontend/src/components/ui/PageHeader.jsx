export function PageHeader({ title, description, action }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-5">
      <div>
        <h1 className="text-lg font-bold text-white leading-tight">{title}</h1>
        {description && (
          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      {action && (
        <button
          onClick={action.onClick}
          className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-lg transition-all active:scale-95"
          style={{ background: 'var(--neon-blue)', color: '#fff' }}
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
