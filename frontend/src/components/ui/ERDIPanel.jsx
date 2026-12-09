import { useState } from 'react'
import { Shield, ChevronDown, ChevronUp, AlertTriangle, CheckCircle, Clock, Info, WifiOff } from 'lucide-react'
import { GlassCard } from './GlassCard'
import { tierColor, tierColorHex, tierLabel, formatMsShort, explainDelay } from '../../lib/ai/erdiEngine'

const TIER_ICONS = {
  CRITICAL_DELAY: AlertTriangle,
  DELAYED:        AlertTriangle,
  MINOR_DELAY:    Clock,
  ON_TRACK:       CheckCircle,
}

function StageRow({ label, elapsed, baseline, overMs, ratio }) {
  if (elapsed === null) return null
  const isOver    = ratio > 1.0
  const color     = ratio > 2.5 ? 'var(--neon-red)' : ratio > 1.5 ? 'var(--neon-orange)' : ratio > 1.0 ? 'var(--neon-amber)' : 'var(--neon-green)'
  const pct       = Math.min(100, Math.round((elapsed / (baseline || 1)) * 100))

  return (
    <div className="mb-2">
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-[11px] text-[rgba(255,255,255,0.6)]">{label}</span>
        <span className="text-[11px]" style={{ color }}>
          {formatMsShort(elapsed)}
          {isOver && overMs > 0 && <span className="opacity-70"> (+{formatMsShort(overMs)})</span>}
        </span>
      </div>
      <div className="h-1 rounded-full bg-[rgba(255,255,255,0.1)] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <div className="text-[10px] text-[rgba(255,255,255,0.4)] mt-0.5">
        Baseline: {formatMsShort(baseline)}
      </div>
    </div>
  )
}

function ConfidenceDot({ level }) {
  const color = level === 'high' ? 'var(--neon-green)' : level === 'medium' ? 'var(--neon-amber)' : 'var(--color-muted)'
  return (
    <span className="inline-flex items-center gap-1 text-[10px]" style={{ color }}>
      <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: color }} />
      {level.charAt(0).toUpperCase() + level.slice(1)} confidence
    </span>
  )
}

/**
 * ERDIPanel — Emergency Response Delay Intelligence display card.
 *
 * Props:
 *   assessment — result of erdiEngine.assessDelay(...)
 *   role       — 'victim' | 'responder' | 'admin'
 *   className  — optional extra classes for the outer GlassCard
 */
const FACTOR_TYPE_STYLES = {
  observed: { symbol: '●', color: 'var(--neon-green)',  title: 'Confirmed — live system data' },
  reported: { symbol: '!', color: 'var(--neon-amber)',  title: 'Reported — from user or external source' },
  inferred: { symbol: '~', color: 'var(--color-muted)', title: 'Possible (estimated) — derived from available context' },
}

function fmtAgo(ts) {
  if (!ts) return null
  const mins = Math.round((Date.now() - new Date(ts).getTime()) / 60_000)
  return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)}h ago`
}

export function ERDIPanel({ assessment, role = 'victim', isOnline = true, className = '' }) {
  const [expanded, setExpanded] = useState(false)

  if (!assessment) return null

  const { tier, factors, stages, recommendations, potentialImpact, confidence, staleDataWarning, assessedAt, incidentId } = assessment
  const color    = tierColor(tier)
  const colorHex = tierColorHex(tier)
  const label   = tierLabel(tier)
  const TierIcon = TIER_ICONS[tier] ?? Clock
  const rec     = recommendations?.[role]

  const assessedDate = assessedAt instanceof Date ? assessedAt : (assessedAt ? new Date(assessedAt) : null)
  const timeStr = assessedDate && !isNaN(assessedDate)
    ? assessedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : ''
  const agoStr = fmtAgo(assessedDate)

  return (
    <GlassCard className={`border border-[rgba(255,255,255,0.08)] ${className}`}>
      {/* Header row — always visible */}
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center gap-2 text-left"
      >
        <Shield size={14} className="shrink-0" style={{ color }} />
        <span className="text-xs font-semibold text-[rgba(255,255,255,0.8)] flex-1">
          Response Delay Intelligence
        </span>
        {/* Tier badge */}
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
          style={{ color, borderColor: colorHex + '55', backgroundColor: colorHex + '18' }}
        >
          <TierIcon size={10} />
          {label}
        </span>
        {expanded ? <ChevronUp size={14} className="text-[rgba(255,255,255,0.4)] shrink-0" /> : <ChevronDown size={14} className="text-[rgba(255,255,255,0.4)] shrink-0" />}
      </button>

      {/* Collapsed summary line */}
      {!expanded && factors.length > 0 && (
        <p className="text-[11px] text-[rgba(255,255,255,0.45)] mt-1.5 leading-snug line-clamp-1">
          {factors[0]?.label ?? factors[0]}
        </p>
      )}

      {/* Expanded detail */}
      {expanded && (
        <div className="mt-3 space-y-3">
          {/* Narrative explanation (§5.1, §8) — only for non-ON_TRACK tiers */}
          {tier !== 'ON_TRACK' && (() => {
            const narrative = explainDelay(assessment, role)
            return narrative ? (
              <p className="text-xs text-[rgba(255,255,255,0.65)] italic leading-relaxed pb-3 border-b border-[rgba(255,255,255,0.06)]">
                {narrative}
              </p>
            ) : null
          })()}
          {/* Stage timeline */}
          <div>
            <p className="text-[10px] text-[rgba(255,255,255,0.4)] uppercase tracking-wider mb-2">Response Stages</p>
            {Object.entries(stages).map(([key, s]) =>
              s.elapsed !== null ? (
                <StageRow key={key} {...s} />
              ) : null
            )}
            {Object.values(stages).every(s => s.elapsed === null) && (
              <p className="text-[11px] text-[rgba(255,255,255,0.4)]">No stage transitions recorded yet.</p>
            )}
          </div>

          {/* Potential impact (§7) */}
          {potentialImpact && (
            <p className="text-[11px] text-[rgba(245,158,11,0.75)] italic leading-snug">
              {potentialImpact}
            </p>
          )}

          {/* Contributing factors */}
          {factors.length > 0 && (
            <div>
              <p className="text-[10px] text-[rgba(255,255,255,0.4)] uppercase tracking-wider mb-1.5">Contributing Factors</p>
              <ul className="space-y-1">
                {factors.map((f, i) => {
                  const label = typeof f === 'string' ? f : f.label
                  const ftype = typeof f === 'string' ? null : f.type
                  const style = ftype ? FACTOR_TYPE_STYLES[ftype] : null
                  return (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-[rgba(255,255,255,0.65)]">
                      {style ? (
                        <span
                          className="mt-0.5 shrink-0 text-[9px] font-bold leading-none"
                          style={{ color: style.color }}
                          title={style.title}
                        >
                          {style.symbol}
                        </span>
                      ) : (
                        <span className="mt-0.5 shrink-0 w-1 h-1 rounded-full bg-[rgba(255,255,255,0.3)]" />
                      )}
                      {label}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {/* Recommended action */}
          {rec && (
            <div className="rounded-xl p-2.5" style={{ backgroundColor: colorHex + '12', borderLeft: `2px solid ${colorHex}55` }}>
              <p className="text-[10px] text-[rgba(255,255,255,0.4)] uppercase tracking-wider mb-1">Recommended Action</p>
              <p className="text-[11px] text-[rgba(255,255,255,0.75)] leading-snug">{rec}</p>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between pt-1 border-t border-[rgba(255,255,255,0.06)]">
            <ConfidenceDot level={confidence} />
            <div className="flex flex-col items-end gap-0.5">
              {timeStr && (
                <span className="text-[10px] text-[rgba(255,255,255,0.3)]">
                  Updated {timeStr}{agoStr ? ` · ${agoStr}` : ''}
                </span>
              )}
              {incidentId && (
                <span className="text-[9px] font-mono text-slate-600 truncate">
                  SOS {String(incidentId).slice(0, 8).toUpperCase()}
                </span>
              )}
            </div>
          </div>

          {!isOnline && (
            <div className="flex items-center gap-1.5 text-[10px] text-amber-400 mt-1">
              <WifiOff size={11} className="shrink-0" />
              <span>Offline — assessment uses cached data only</span>
            </div>
          )}

          {staleDataWarning && (
            <div className="flex items-start gap-1.5 text-[10px] text-[rgba(245,158,11,0.7)]">
              <Info size={10} className="mt-0.5 shrink-0" />
              <span>Some inputs may be outdated. Verify with field personnel before acting on this analysis.</span>
            </div>
          )}

          {/* Surface any limitations from the intelligence contract */}
          {Array.isArray(assessment?.limitations) && assessment.limitations.length > 0 && (
            <div className="space-y-0.5">
              {assessment.limitations.map((lim, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[10px] text-[rgba(245,158,11,0.6)]">
                  <Info size={10} className="mt-0.5 shrink-0" />
                  <span>{lim}</span>
                </div>
              ))}
            </div>
          )}

          {/* Standard disclaimer — matches existing AI disclaimer pattern */}
          <p className="text-[10px] text-[rgba(255,255,255,0.3)] italic">
            AI suggestion — verify with field personnel before taking action.
          </p>
        </div>
      )}
    </GlassCard>
  )
}
