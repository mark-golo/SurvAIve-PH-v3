import { NeonButton } from './NeonButton'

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
        <NeonButton variant="blue" size="sm" onClick={action.onClick}>
          {action.label}
        </NeonButton>
      )}
    </div>
  )
}
