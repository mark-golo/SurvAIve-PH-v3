import { useState, useEffect, useRef, useMemo } from 'react'
import { getResponderTheme } from '../../lib/victimTheme'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { MapPin, Users, Phone, Navigation, CheckCircle, XCircle, AlertTriangle, UserCheck, Home, List, Map, Sparkles, Settings, Radio, Brain, ChevronDown, Stethoscope, Truck, Building, Heart, ShieldCheck, ChevronRight } from 'lucide-react'
import { TopBar, MobileNavBar } from '../../components/ui/NavBar'
import { GlassCard } from '../../components/ui/GlassCard'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { NeonButton } from '../../components/ui/NeonButton'
import { GlassTextarea } from '../../components/ui/GlassInput'
import api, { logActivity, canTransition, updateCare } from '../../lib/api'
import { supabase } from '../../lib/supabase'
import { getNetworkOnline } from '../../lib/capacitor'
import { Geolocation } from '@capacitor/geolocation'
import { fmtSosId } from '../../lib/format'
import { fetchWeather } from '../../lib/weatherService'
import { assessDelay } from '../../lib/ai/erdiEngine'
import { ERDIPanel } from '../../components/ui/ERDIPanel'
import { AIReviewPanel } from '../../components/ui/AIReviewPanel'
import { parseFieldNotes, summarizeSOS } from '../../lib/ai/responderIntelligence'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'


const ACTIONS = [
  { label: 'En Route',     value: 'en_route',    variant: 'blue',   icon: Navigation  },
  { label: 'On Scene',     value: 'on_scene',    variant: 'orange', icon: MapPin      },
  { label: 'Rescued',      value: 'rescued',     variant: 'green',  icon: CheckCircle },
  { label: 'Cannot Reach', value: 'cannot_reach',variant: 'red',    icon: XCircle     },
]

const STATUS_MESSAGE = {
  en_route:     'Responder is en route to your location',
  on_scene:     'Responder has arrived on scene',
  rescued:      'Rescue / assistance completed',
  cannot_reach: 'Responder was unable to reach the location',
}

const CARE_PATHWAYS = [
  { label: 'Transport to Hospital',       value: 'hospital',           icon: Stethoscope },
  { label: 'Transfer to Evac. Center',    value: 'evacuation_center',  icon: Building    },
  { label: 'On-site Assistance',          value: 'on_site',            icon: Heart       },
  { label: 'Other Assistance/Referral',   value: 'other',              icon: Truck       },
]

const CARE_STATUS_LABELS = {
  transport_to_hospital:     'Transport to hospital initiated',
  transport_to_evacuation:   'Transfer to evacuation center initiated',
  on_site_assistance:        'On-site assistance started',
  other_assistance:          'Other assistance/referral started',
  transport_in_progress:     'Transport in progress',
  arrived_at_destination:    'Arrived at destination',
  assessment_in_progress:    'Assessment in progress',
  assistance_in_progress:    'Assistance in progress',
  awaiting_safety_confirmation: 'Awaiting final safety confirmation',
  safe:                      'Victim declared safe',
  transferred_to_care:       'Transferred to continuing care',
}

const PATHWAY_INIT_STATUS = {
  hospital:          'transport_to_hospital',
  evacuation_center: 'transport_to_evacuation',
  on_site:           'on_site_assistance',
  other:             'other_assistance',
}

const NAV = [
  { icon: Home,     label: 'Home',     path: '/responder'          },
  { icon: List,     label: 'Queue',    path: '/responder/queue'    },
  { icon: Map,      label: 'Map',      path: '/responder/map'      },
  { icon: Sparkles, label: 'AI',       path: '/responder/assistant' },
  { icon: Settings, label: 'Settings', path: '/responder/settings' },
]

export function RescueDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [isLight] = useState(() => getResponderTheme() === 'light')

  const [victim, setVictim] = useState(null)
  const [rescueStatus, setRescueStatus] = useState('pending')
  const [notes, setNotes] = useState('')
  const [dataLoading, setDataLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [timer, setTimer] = useState(null)
  const [responderProfile, setResponderProfile] = useState(null)
  const [gpsStatus, setGpsStatus] = useState('inactive') // 'inactive'|'active'|'error'
  const [responderGps, setResponderGps] = useState(null)
  const watchIdRef      = useRef(null)
  const lastPushRef     = useRef(0)
  const prevErdiTierRef = useRef(null)
  const [sosEvents,     setSosEvents]     = useState([])
  const [weatherRisk,   setWeatherRisk]   = useState(null)
  const [weatherChecked, setWeatherChecked] = useState(false)
  const [agencyContext,  setAgencyContext]  = useState(null)
  const [erdiAssessment,setErdiAssessment]= useState(null)
  const [notesDraft,    setNotesDraft]    = useState(null)
  const [briefingExpanded, setBriefingExpanded] = useState(true)
  const [acceptError,  setAcceptError]   = useState(null)
  const [submitError,  setSubmitError]   = useState(null)

  // Care state
  const [careStatus,   setCareStatus]    = useState(null)
  const [carePathway,  setCarePathway]   = useState(null)
  const [careDestName, setCareDestName]  = useState('')
  const [careDestId,   setCareDestId]    = useState(null)
  const [careNotes,    setCareNotes]     = useState('')
  const [evacCenters,  setEvacCenters]   = useState([])
  const [careSubmitting, setCareSubmitting] = useState(false)
  const [careError,    setCareError]     = useState(null)

  useEffect(() => {
    api.get(`/sos/${id}`)
      .then(row => {
        setVictim({
          id: row.id,
          name: row.name ?? 'Unknown',
          status: row.status,
          priority: row.priority ?? 'HIGH',
          people_count: row.people_count,
          barangay: row.barangay,
          municipality: row.municipality ?? null,
          lat: row.lat, lng: row.lng,
          notes: row.notes,
          contact: row.contact_number,
          vulnerabilities: Array.isArray(row.vulnerabilities) ? row.vulnerabilities : [],
          is_verified: !!row.is_verified,
          rescue_status: row.rescue_status,
          assigned_responder_id: row.assigned_responder_id ?? null,
          ai_priority_score:  row.ai_priority_score  ?? null,
          ai_classification:  row.ai_classification  ?? null,
          ai_confidence:      row.ai_confidence      ?? null,
          ai_rules_version:   row.ai_rules_version   ?? null,
          ai_review_status:   row.ai_review_status   ?? 'unreviewed',
          ai_review_note:     row.ai_review_note     ?? null,
          ai_reviewed_by:     row.ai_reviewed_by     ?? null,
          ai_reviewed_at:     row.ai_reviewed_at     ?? null,
        })
        setRescueStatus(row.rescue_status ?? 'pending')
        setNotes(row.notes || '')
        setCareStatus(row.care_status ?? null)
        setCarePathway(row.care_destination_type ?? null)
        setCareDestName(row.care_destination_name ?? '')
        setCareDestId(row.care_destination_id ?? null)
      })
      .catch(() => setNotFound(true))
      .finally(() => setDataLoading(false))
  }, [id])

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      const contact = authUser?.user_metadata?.contact_number
      if (!contact) return
      supabase.from('responders')
        .select('id,name,unit_name')
        .eq('contact_number', contact)
        .single()
        .then(({ data }) => { if (data) setResponderProfile(data) })
    })
  }, [])

  // Fetch sos_status_events for ERDI stage timing
  useEffect(() => {
    if (!id) return
    supabase
      .from('sos_status_events')
      .select('id,event_type,old_status,new_status,created_at,actor_role')
      .eq('sos_id', id)
      .order('created_at', { ascending: true })
      .then(({ data }) => { if (data) setSosEvents(data) })
      .catch(() => {})
  }, [id, rescueStatus])

  // Fetch weather risk for ERDI (non-blocking)
  useEffect(() => {
    if (!victim?.lat || !victim?.lng) return
    fetchWeather(victim.lat, victim.lng)
      .then(w => { setWeatherRisk(w); setWeatherChecked(true) })
      .catch(() => { setWeatherChecked(true) })
  }, [victim?.lat, victim?.lng])

  // Fetch agency workload context for ERDI (once per municipality)
  useEffect(() => {
    const muni = victim?.municipality
    if (!muni) return
    Promise.all([
      supabase.from('responders').select('id', { count: 'exact', head: true }).eq('duty_status', 'on_duty').eq('municipality', muni),
      supabase.from('sos_reports').select('id', { count: 'exact', head: true }).neq('rescue_status', 'rescued').neq('rescue_status', 'cannot_reach').eq('municipality', muni),
    ]).then(([{ count: onDutyCount }, { count: activeLoad }]) => {
      setAgencyContext({ onDutyCount: onDutyCount ?? 0, activeLoad: activeLoad ?? 0 })
    }).catch(() => {})
  }, [victim?.municipality])

  // Recompute ERDI assessment
  useEffect(() => {
    if (!victim) return
    const report = { ...victim, ai_priority_score: victim.ai_priority_score ?? 60 }
    setErdiAssessment(assessDelay(report, sosEvents, responderGps, weatherRisk, agencyContext))
  }, [victim?.rescue_status, sosEvents.length, weatherRisk, responderGps, agencyContext])

  // Log ERDI assessments on tier change (all tiers) — blueprint §16 AC 8
  useEffect(() => {
    if (!erdiAssessment) return
    if (erdiAssessment.tier === prevErdiTierRef.current) return
    prevErdiTierRef.current = erdiAssessment.tier
    logActivity('POST', 'erdi', 'erdi_assessment', victim?.id, {
      tier: erdiAssessment.tier,
      confidence: erdiAssessment.confidence,
      factorCount: erdiAssessment.factors?.length ?? 0,
      topFactor: erdiAssessment.factors?.[0]?.label ?? null,
      recommendation: erdiAssessment.recommendations?.responder ?? null,
      role: 'responder',
    })
  }, [erdiAssessment?.tier])

  // GPS location sharing — active only when en_route or on_scene
  useEffect(() => {
    const isActive = rescueStatus === 'en_route' || rescueStatus === 'on_scene'

    if (!isActive) {
      if (watchIdRef.current != null) {
        Geolocation.clearWatch({ id: watchIdRef.current }).catch(() => {})
        watchIdRef.current = null
        setGpsStatus('inactive')
      }
      return
    }

    let cancelled = false
    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      if (cancelled) return
      const contact = authUser?.user_metadata?.contact_number
      if (!contact) { setGpsStatus('error'); return }

      Geolocation.watchPosition({ enableHighAccuracy: true }, async (pos, err) => {
        if (err || !pos) { setGpsStatus('error'); return }
        setGpsStatus('active')
        setResponderGps({ lat: pos.coords.latitude, lng: pos.coords.longitude, last_seen_at: new Date().toISOString() })
        const now = Date.now()
        if (now - lastPushRef.current < 10_000) return // throttle: max once per 10 s
        lastPushRef.current = now
        supabase.from('responders')
          .update({
            lat:          pos.coords.latitude,
            lng:          pos.coords.longitude,
            last_seen_at: new Date().toISOString(),
          })
          .eq('contact_number', contact)
          .then(({ error }) => { if (error) console.warn('[RescueDetail] GPS push:', error.message) })
      }).then(wid => {
        if (!cancelled) {
          watchIdRef.current = wid
        } else {
          // Cleanup ran before Promise resolved — clear the watch immediately
          Geolocation.clearWatch({ id: wid }).catch(() => {})
        }
      }).catch(() => setGpsStatus('error'))
    })

    return () => {
      cancelled = true
      if (watchIdRef.current != null) {
        Geolocation.clearWatch({ id: watchIdRef.current }).catch(() => {})
        watchIdRef.current = null
      }
    }
  }, [rescueStatus])

  const updateStatus = async (newStatus) => {
    const prevStatus = rescueStatus
    if (newStatus === 'on_scene') setTimer(Date.now())
    setRescueStatus(newStatus)
    if (victim?.id) {
      const payload = {
        rescue_status: newStatus,
        ...(responderProfile?.id && { assigned_responder_id: responderProfile.id }),
      }
      if (newStatus === 'rescued') {
        payload.confirmed_by_name = responderProfile?.name ?? null
        payload.confirmed_at = new Date().toISOString()
      }
      if (newStatus === 'acknowledged') {
        payload.confirmed_by_name = responderProfile?.name ?? null
      }
      try {
        await api.put(`/sos/${victim.id}`, payload)
        // Write status event to Supabase (online only — best-effort)
        if (getNetworkOnline()) {
          supabase.from('sos_status_events').insert({
            sos_id:             Number(victim.id),
            event_type:         `status_${newStatus}`,
            old_status:         prevStatus,
            new_status:         newStatus,
            actor_role:         'responder',
            actor_name_snapshot: responderProfile?.name ?? null,
            source:             'online',
            message:            STATUS_MESSAGE[newStatus] ?? newStatus,
            idempotency_key:    crypto.randomUUID(),
          }).then(({ error }) => { if (error) console.warn('[RescueDetail] event insert:', error.message) })
        }
      } catch {
        // Roll back optimistic state so the button returns to its pre-click appearance
        // and the responder can retry (requirement: if acknowledgment fails, retain original button)
        setRescueStatus(prevStatus)
      }
    }
  }

  const acceptAssignment = async () => {
    if (!responderProfile?.id) return
    setAcceptError(null)
    setSubmitting(true)
    try {
      await api.put(`/sos/${victim.id}`, { assigned_responder_id: responderProfile.id })
      setVictim(prev => ({ ...prev, assigned_responder_id: responderProfile.id }))
    } catch {
      setAcceptError('Could not accept assignment. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const submitReport = async () => {
    setSubmitError(null)
    setSubmitting(true)
    try {
      await api.put(`/sos/${victim.id}`, {
        rescue_status: rescueStatus,
        notes,
        ...(responderProfile?.id && { assigned_responder_id: responderProfile.id }),
      })
      setSubmitted(true)
      setTimeout(() => setSubmitted(false), 3000)
    } catch {
      setSubmitError('Submit failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Load evacuation centers when responder picks that pathway
  useEffect(() => {
    if (carePathway !== 'evacuation_center' || evacCenters.length) return
    api.get(`/evacuation_centers${victim?.municipality ? `?municipality=${encodeURIComponent(victim.municipality)}` : ''}`)
      .then(rows => setEvacCenters(Array.isArray(rows) ? rows : []))
      .catch(() => {})
  }, [carePathway])

  const doCareUpdate = async (fields) => {
    if (!victim?.id) return
    setCareSubmitting(true)
    setCareError(null)
    try {
      await updateCare(victim.id, fields)
      if (fields.care_status) {
        setCareStatus(fields.care_status)
        // Write care event to sos_status_events (best-effort, online only)
        if (getNetworkOnline()) {
          supabase.from('sos_status_events').insert({
            sos_id:              Number(victim.id),
            event_type:          `care_${fields.care_status}`,
            old_status:          careStatus,
            new_status:          fields.care_status,
            actor_role:          'responder',
            actor_name_snapshot: responderProfile?.name ?? null,
            source:              'online',
            message:             CARE_STATUS_LABELS[fields.care_status] ?? 'Care updated',
            idempotency_key:     crypto.randomUUID(),
          }).then(null, () => {})
        }
      }
      if (fields.care_destination_name !== undefined) setCareDestName(fields.care_destination_name)
      if (fields.care_destination_id !== undefined)   setCareDestId(fields.care_destination_id)
      if (fields.care_destination_type !== undefined) setCarePathway(fields.care_destination_type)
    } catch (e) {
      setCareError(e?.message ?? 'Care update failed. Please try again.')
    } finally {
      setCareSubmitting(false)
    }
  }

  // §3.1 AI Mission Briefing — computed from loaded SOS report
  const briefing = useMemo(() => victim ? summarizeSOS(victim) : null, [victim])

  const elapsed = timer ? Math.floor((Date.now() - timer) / 1000) : null

  if (dataLoading) return (
    <div className={`min-h-screen bg-mesh flex flex-col pb-6${isLight ? ' light-theme' : ''}`}>
      <TopBar title="Rescue Detail" subtitle="Loading…" onBack />
      <LoadingState />
      <MobileNavBar items={NAV} />
    </div>
  )

  if (notFound || !victim) return (
    <div className={`min-h-screen bg-mesh flex flex-col pb-6${isLight ? ' light-theme' : ''}`}>
      <TopBar title="Rescue Detail" subtitle="Not found" onBack />
      <EmptyState title="Victim not found" description="This SOS report could not be loaded." />
      <MobileNavBar items={NAV} />
    </div>
  )

  return (
    <div className={`min-h-screen bg-mesh flex flex-col${isLight ? ' light-theme' : ''}`}>
      <TopBar title="Rescue Detail" subtitle={`SOS ${fmtSosId(victim.id)}`} onBack />

      <main className="flex-1 p-4 pb-nav space-y-4">
        {/* Priority banner */}
        <div className={`glass rounded-xl p-3 border ${
          victim.priority === 'CRITICAL' ? 'border-[rgba(239,68,68,0.5)]' :
          victim.priority === 'HIGH'     ? 'border-[rgba(249,115,22,0.5)]' :
          'border-[rgba(245,158,11,0.5)]'
        }`}>
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-[#ef4444] shrink-0" />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <StatusBadge status={victim.priority} pulse />
                {victim.is_verified
                  ? <span className="text-[10px] text-[#00d4ff] font-medium">✓ Verified</span>
                  : <span className="text-[10px] text-[#f59e0b] font-medium">⚠ Guest</span>
                }
              </div>
              <p className="font-bold text-white mt-1">{victim.name}</p>
            </div>
          </div>
        </div>

        {/* AI Mission Briefing — §3.1 §3.2 */}
        {briefing && (
          <div className="glass rounded-2xl border border-[rgba(139,92,246,0.25)] overflow-hidden">
            <button
              type="button"
              onClick={() => setBriefingExpanded(e => !e)}
              className="w-full flex items-center gap-2 px-4 py-3"
            >
              <Brain size={13} className="text-violet-400 shrink-0" />
              <div className="flex-1 text-left">
                <p className="text-xs font-bold text-violet-300">AI Mission Briefing</p>
                <p className="text-[11px] text-slate-400 truncate">{briefing.headline}</p>
              </div>
              <ChevronDown size={13} className="text-slate-500 shrink-0 transition-transform"
                style={{ transform: briefingExpanded ? 'rotate(180deg)' : 'none' }} />
            </button>
            {briefingExpanded && (
              <div className="px-4 pb-4 space-y-2 border-t border-[rgba(255,255,255,0.06)]">
                <p className="text-xs text-slate-300 leading-relaxed pt-3">{briefing.narrative}</p>
                {briefing.missingInfo?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {briefing.missingInfo.map((m, i) => (
                      <span key={i} className="text-[10px] px-2 py-0.5 rounded-full
                        bg-[rgba(245,158,11,0.1)] border border-[rgba(245,158,11,0.3)] text-amber-400">
                        ⚠ {m}
                      </span>
                    ))}
                  </div>
                )}
                {briefing.priority?.factors?.length > 0 && (
                  <div className="pt-1 border-t border-[rgba(255,255,255,0.05)]">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1.5 font-semibold">
                      Priority Factors
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {briefing.priority.factors.map((f, i) => (
                        <span key={i} className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                          style={{
                            color: f.points > 0 ? 'var(--neon-red)' : 'var(--neon-green)',
                            background: f.points > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(34,197,94,0.1)',
                            border: `1px solid ${f.points > 0 ? 'rgba(239,68,68,0.3)' : 'rgba(34,197,94,0.3)'}`,
                          }}>
                          {f.label} {f.points > 0 ? `+${f.points}` : f.points}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-[10px] text-slate-600 italic">
                  AI-generated summary — verify against full report below.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Victim details */}
        <GlassCard>
          <p className="text-xs font-semibold text-[#00d4ff] uppercase tracking-wider mb-3">Victim Information</p>
          <div className="space-y-2.5">
            <Detail icon={MapPin}  label="Location"   value={`${victim.barangay} · ${victim.lat?.toFixed(4)}, ${victim.lng?.toFixed(4)}`} />
            <Detail icon={Users}   label="People"     value={`${victim.people_count} person(s)`} />
            <Detail icon={AlertTriangle} label="Status" value={victim.status} />
            {victim.contact && <Detail icon={Phone} label="Contact" value={victim.contact} />}
          </div>
          {victim.vulnerabilities?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {victim.vulnerabilities.map(v => (
                <span key={v} className="text-[10px] px-2 py-0.5 rounded-full bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.3)] text-[#ef4444]">
                  {v}
                </span>
              ))}
            </div>
          )}
          {victim.notes && (
            <p className="mt-3 text-xs text-slate-400 italic border-t border-[rgba(255,255,255,0.06)] pt-3">
              "{victim.notes}"
            </p>
          )}
        </GlassCard>

        {/* Rescue status */}
        <GlassCard>
          <p className="text-xs font-semibold text-[#00d4ff] uppercase tracking-wider mb-3">Rescue Actions</p>

          {/* GPS location-sharing status badge */}
          {(rescueStatus === 'en_route' || rescueStatus === 'on_scene') && (
            <div className={`mb-3 flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${
              gpsStatus === 'active'
                ? 'border-green-500/30 bg-green-900/10 text-green-400'
                : gpsStatus === 'error'
                  ? 'border-amber-500/30 bg-amber-900/10 text-amber-400'
                  : 'border-slate-700/40 bg-slate-800/20 text-slate-500'
            }`}>
              <Radio size={12} className={gpsStatus === 'active' ? 'animate-pulse' : ''} />
              {gpsStatus === 'active'
                ? 'Location Sharing Active'
                : gpsStatus === 'error'
                  ? 'GPS Unavailable'
                  : 'Starting location sharing…'}
            </div>
          )}

          {/* Acknowledge SOS — first; highlighted orange once acknowledged */}
          <NeonButton
            noGlow
            variant={rescueStatus === 'acknowledged' ? 'orange' : 'ghost'}
            onClick={() => updateStatus('acknowledged')}
            disabled={!canTransition(rescueStatus, 'acknowledged')}
            isActive={rescueStatus === 'acknowledged'}
            className="w-full mb-2 flex items-center justify-center gap-2"
          >
            <CheckCircle size={14} />
            {rescueStatus === 'acknowledged' ? 'SOS Acknowledged' : 'Acknowledge SOS'}
          </NeonButton>

          {/* Accept Assignment — second; links this responder to the report */}
          <NeonButton
            noGlow
            variant={victim?.assigned_responder_id === responderProfile?.id ? 'blue' : 'ghost'}
            onClick={acceptAssignment}
            disabled={submitting || !responderProfile}
            loading={submitting}
            isActive={victim?.assigned_responder_id === responderProfile?.id}
            className="w-full mb-2 flex items-center justify-center gap-2"
          >
            <UserCheck size={14} />
            {victim?.assigned_responder_id === responderProfile?.id ? 'Assignment Accepted' : 'Accept Assignment'}
          </NeonButton>
          {acceptError && <p className="text-xs text-[#ef4444] mb-2">{acceptError}</p>}

          <div className="grid grid-cols-2 gap-2">
            {ACTIONS.map(({ label, value, variant, icon: Icon }) => {
              const allowed = canTransition(rescueStatus, value)
              return (
                <NeonButton
                  noGlow
                  key={value}
                  variant={rescueStatus === value ? variant : 'ghost'}
                  onClick={() => allowed && updateStatus(value)}
                  disabled={!allowed}
                  isActive={rescueStatus === value}
                  className="flex items-center justify-center gap-2"
                  size="sm"
                >
                  <Icon size={13} />
                  {label}
                </NeonButton>
              )
            })}
          </div>
          {rescueStatus && (
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              <p className="text-xs text-slate-500">Current:</p>
              {victim?.assigned_responder_id === responderProfile?.id && (
                <StatusBadge status="ACCEPTED" />
              )}
              <StatusBadge status={rescueStatus.toUpperCase().replace('_', ' ')} pulse={rescueStatus === 'en_route'} />
              {elapsed !== null && elapsed > 0 && <p className="text-xs text-slate-500">On scene {elapsed}s</p>}
            </div>
          )}
        </GlassCard>

        {/* Extended Victim Care — only shown after rescue */}
        {rescueStatus === 'rescued' && (
          <GlassCard>
            <p className="text-xs font-semibold text-[#22c55e] uppercase tracking-wider mb-1">Extended Victim Care</p>
            <p className="text-[11px] text-slate-500 mb-3">Track post-rescue care and confirm victim safety.</p>

            {/* Complete */}
            {(careStatus === 'safe' || careStatus === 'transferred_to_care') && (
              <div className="rounded-xl border border-[rgba(34,197,94,0.3)] bg-[rgba(34,197,94,0.07)] p-4 flex items-start gap-3">
                <ShieldCheck size={20} className="text-[#22c55e] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#22c55e]">
                    {careStatus === 'safe' ? 'Victim Declared Safe' : 'Transferred to Continuing Care'}
                  </p>
                  {careDestName && <p className="text-xs text-slate-400 mt-0.5">Destination: {careDestName}</p>}
                </div>
              </div>
            )}

            {/* In-progress care: show next-step button */}
            {careStatus && careStatus !== 'safe' && careStatus !== 'transferred_to_care' && (
              <div className="space-y-2">
                <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-2 mb-3">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider">Current Stage</p>
                  <p className="text-xs text-white font-medium mt-0.5">{CARE_STATUS_LABELS[careStatus] ?? careStatus}</p>
                  {careDestName && <p className="text-[10px] text-slate-400 mt-0.5">→ {careDestName}</p>}
                </div>

                {/* Transport pathway progression */}
                {['transport_to_hospital','transport_to_evacuation'].includes(careStatus) && (
                  <NeonButton noGlow variant="blue" className="w-full flex items-center justify-center"
                    disabled={careSubmitting} loading={careSubmitting}
                    onClick={() => doCareUpdate({ care_status: 'transport_in_progress' })}>
                    <Truck size={13} className="mr-2" /> Mark Transport in Progress
                  </NeonButton>
                )}
                {careStatus === 'transport_in_progress' && (
                  <NeonButton noGlow variant="blue" className="w-full flex items-center justify-center"
                    disabled={careSubmitting} loading={careSubmitting}
                    onClick={() => doCareUpdate({ care_status: 'arrived_at_destination', care_arrival_at: new Date().toISOString() })}>
                    <MapPin size={13} className="mr-2" /> Mark Arrived at Destination
                  </NeonButton>
                )}
                {careStatus === 'arrived_at_destination' && (
                  <NeonButton noGlow variant="orange" className="w-full flex items-center justify-center"
                    disabled={careSubmitting} loading={careSubmitting}
                    onClick={() => doCareUpdate({ care_status: 'assessment_in_progress' })}>
                    <Stethoscope size={13} className="mr-2" /> Begin Assessment
                  </NeonButton>
                )}
                {/* On-site / other pathway */}
                {['on_site_assistance','other_assistance'].includes(careStatus) && (
                  <NeonButton noGlow variant="orange" className="w-full flex items-center justify-center"
                    disabled={careSubmitting} loading={careSubmitting}
                    onClick={() => doCareUpdate({ care_status: 'assistance_in_progress' })}>
                    <Heart size={13} className="mr-2" /> Mark Assistance in Progress
                  </NeonButton>
                )}
                {/* Common: assessment/assistance → awaiting confirmation */}
                {['assessment_in_progress','assistance_in_progress'].includes(careStatus) && (
                  <NeonButton noGlow variant="orange" className="w-full flex items-center justify-center"
                    disabled={careSubmitting} loading={careSubmitting}
                    onClick={() => doCareUpdate({ care_status: 'awaiting_safety_confirmation' })}>
                    <ChevronRight size={13} className="mr-2" /> Awaiting Safety Confirmation
                  </NeonButton>
                )}
                {/* Final confirmation */}
                {careStatus === 'awaiting_safety_confirmation' && (
                  <div className="grid grid-cols-2 gap-2">
                    <NeonButton noGlow variant="green" size="sm" className="flex items-center justify-center"
                      disabled={careSubmitting} loading={careSubmitting}
                      onClick={() => doCareUpdate({ care_status: 'safe', care_outcome: 'safe', care_confirmed_by: responderProfile?.name ?? null, care_confirmed_at: new Date().toISOString() })}>
                      <ShieldCheck size={12} className="mr-1" /> Victim Safe
                    </NeonButton>
                    <NeonButton noGlow variant="blue" size="sm" className="flex items-center justify-center"
                      disabled={careSubmitting} loading={careSubmitting}
                      onClick={() => doCareUpdate({ care_status: 'transferred_to_care', care_outcome: 'transferred_to_care', care_confirmed_by: responderProfile?.name ?? null, care_confirmed_at: new Date().toISOString() })}>
                      <Building size={12} className="mr-1" /> Transfer to Care
                    </NeonButton>
                  </div>
                )}
                {careError && <p className="text-xs text-[#ef4444]">{careError}</p>}
              </div>
            )}

            {/* No care started — pathway selector */}
            {!careStatus && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {CARE_PATHWAYS.map(({ label, value, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => { setCarePathway(value); setCareError(null) }}
                      className={`p-3 rounded-xl border text-xs font-medium flex flex-col items-center gap-1.5 transition-all text-center leading-tight ${
                        carePathway === value
                          ? 'border-[rgba(34,197,94,0.5)] bg-[rgba(34,197,94,0.1)] text-[#22c55e]'
                          : 'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-slate-400'
                      }`}
                    >
                      <Icon size={16} />
                      {label}
                    </button>
                  ))}
                </div>

                {carePathway === 'hospital' && (
                  <input
                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[rgba(34,197,94,0.4)]"
                    placeholder="Hospital name…"
                    value={careDestName}
                    onChange={e => setCareDestName(e.target.value)}
                  />
                )}
                {carePathway === 'evacuation_center' && (
                  <select
                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[rgba(34,197,94,0.4)]"
                    value={careDestId ?? ''}
                    onChange={e => {
                      const sel = evacCenters.find(c => String(c.id) === e.target.value)
                      setCareDestId(sel ? sel.id : null)
                      setCareDestName(sel ? sel.name : '')
                    }}
                  >
                    <option value="">Select evacuation center…</option>
                    {evacCenters.map(c => (
                      <option key={c.id} value={c.id}>{c.name} ({c.barangay})</option>
                    ))}
                  </select>
                )}
                {(carePathway === 'on_site' || carePathway === 'other') && (
                  <input
                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[rgba(34,197,94,0.4)]"
                    placeholder="Description of assistance…"
                    value={careDestName}
                    onChange={e => setCareDestName(e.target.value)}
                  />
                )}
                {carePathway && (
                  <input
                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[rgba(34,197,94,0.4)]"
                    placeholder="Notes (optional)…"
                    value={careNotes}
                    onChange={e => setCareNotes(e.target.value)}
                  />
                )}

                {carePathway && (
                  <NeonButton
                    noGlow variant="green" className="w-full flex items-center justify-center"
                    disabled={careSubmitting} loading={careSubmitting}
                    onClick={() => doCareUpdate({
                      care_status:            PATHWAY_INIT_STATUS[carePathway],
                      care_destination_type:  carePathway,
                      care_destination_name:  careDestName || null,
                      care_destination_id:    careDestId,
                      care_departure_at:      ['hospital','evacuation_center'].includes(carePathway) ? new Date().toISOString() : null,
                      care_notes:             careNotes || null,
                    })}
                  >
                    <ChevronRight size={13} className="mr-2" /> Begin Care Journey
                  </NeonButton>
                )}
                {careError && <p className="text-xs text-[#ef4444]">{careError}</p>}
              </div>
            )}
          </GlassCard>
        )}

        {/* Field notes */}
        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-[#00d4ff] uppercase tracking-wider">Field Notes</p>
            {notes.length >= 20 && victim?.rescue_status !== 'rescued' && (
              <button
                onClick={() => setNotesDraft(parseFieldNotes(notes, { centerNames: [] }))}
                className="text-[10px] px-2 py-1 rounded-xl bg-[rgba(0,212,255,0.1)] border border-[rgba(0,212,255,0.25)] text-[#00d4ff] font-semibold hover:bg-[rgba(0,212,255,0.18)] transition-colors"
              >
                AI: Analyze Notes
              </button>
            )}
          </div>
          <GlassTextarea
            noRing
            placeholder="Describe the scene, actions taken, equipment used…"
            value={notes}
            onChange={(e) => { setNotes(e.target.value); setNotesDraft(null) }}
            rows={3}
          />
          {notesDraft && (
            <div className="mt-2 rounded-xl p-3 border border-[rgba(0,212,255,0.15)] bg-[rgba(0,212,255,0.05)] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold text-[#00d4ff] uppercase tracking-wider">AI Notes Summary</p>
                <button onClick={() => setNotesDraft(null)} className="text-slate-500 hover:text-slate-300 text-xs">✕</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {notesDraft.rescued_count != null && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[rgba(34,197,94,0.15)] border border-[rgba(34,197,94,0.3)] text-[#22c55e] font-medium">
                    ✓ {notesDraft.rescued_count} rescued
                  </span>
                )}
                {notesDraft.destination && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[rgba(139,92,246,0.15)] border border-[rgba(139,92,246,0.3)] text-[#a78bfa] font-medium">
                    → {notesDraft.destination}
                  </span>
                )}
                {notesDraft.medical_needs?.map(m => (
                  <span key={m} className="text-[10px] px-2 py-0.5 rounded-full bg-[rgba(249,115,22,0.15)] border border-[rgba(249,115,22,0.3)] text-[#f97316] font-medium">
                    ⚕ {m}
                  </span>
                ))}
              </div>
              {notesDraft.missingFields?.length > 0 && (
                <div className="space-y-0.5">
                  {notesDraft.missingFields.map(f => (
                    <p key={f} className="text-[10px] text-amber-400">⚠ Missing: {f.replace(/_/g, ' ')}</p>
                  ))}
                </div>
              )}
              <button
                onClick={() => {
                  const lines = []
                  if (notesDraft.rescued_count != null) lines.push(`Rescued: ${notesDraft.rescued_count}`)
                  if (notesDraft.destination) lines.push(`Destination: ${notesDraft.destination}`)
                  if (notesDraft.medical_needs?.length) lines.push(`Medical: ${notesDraft.medical_needs.join(', ')}`)
                  lines.push(`Notes: ${notes}`)
                  navigator.clipboard?.writeText(lines.join('\n')).catch(() => {})
                }}
                className="text-[10px] px-2 py-1 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] text-slate-400 hover:text-slate-200 font-medium"
              >
                Copy Draft
              </button>
              <p className="text-[10px] text-slate-600">AI-generated draft — verify before submitting.</p>
            </div>
          )}
        </GlassCard>

        {/* ERDI — delay intelligence (hidden after rescue/cannot_reach) */}
        {erdiAssessment && !['rescued','cannot_reach'].includes(rescueStatus) && (
          <>
            <ERDIPanel assessment={erdiAssessment} role="responder" isOnline={getNetworkOnline()} />
            {weatherChecked && weatherRisk === null && (
              <p className="text-xs text-slate-500 text-center -mt-2 mb-1 px-2">
                Weather data unavailable — delay estimate based on incident and location data only.
              </p>
            )}
          </>
        )}

        {/* AI Review — human validation of AI assessment (hidden after rescue/cannot_reach) */}
        {victim && !['rescued','cannot_reach'].includes(rescueStatus) && (
          <AIReviewPanel
            report={victim}
            reviewerName={responderProfile?.name ?? 'Responder'}
            onReviewed={fields => setVictim(v => ({ ...v, ...fields }))}
          />
        )}

        {/* Submit report — hidden for already-completed rescues; use local rescueStatus
            so the button disappears immediately after the responder clicks Rescued */}
        {rescueStatus !== 'rescued' && (
          <>
            <NeonButton
              noGlow
              variant={submitted ? 'green' : 'red'}
              onClick={submitReport}
              disabled={submitting}
              loading={submitting}
              className="w-full"
            >
              {submitted ? 'Submitted' : 'Submit Report'}
            </NeonButton>
            {submitError && <p className="text-xs text-[#ef4444] mt-1 text-center">{submitError}</p>}
          </>
        )}
      </main>
      <MobileNavBar items={NAV} />
    </div>
  )
}

function Detail({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon size={14} className="text-slate-500 mt-0.5 shrink-0" />
      <div>
        <p className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</p>
        <p className="text-sm text-white">{value}</p>
      </div>
    </div>
  )
}
