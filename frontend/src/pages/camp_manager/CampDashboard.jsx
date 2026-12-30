import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, Home, LogIn, LogOut, AlertTriangle, TrendingUp,
  QrCode, ChevronRight, CheckCircle, XCircle, AlertCircle, Clock,
} from 'lucide-react'
import { LoadingState } from '../../components/ui/LoadingState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCamp } from './CampManagerLayout'
import api from '../../lib/api'

function StatCard({ icon: Icon, label, value, sub, color = 'amber' }) {
  const colors = {
    amber: 'text-[#f59e0b] bg-[rgba(245,158,11,0.1)] border-[rgba(245,158,11,0.2)]',
    blue:  'text-[#38bdf8] bg-[rgba(56,189,248,0.1)] border-[rgba(56,189,248,0.2)]',
    green: 'text-[#4ade80] bg-[rgba(74,222,128,0.1)] border-[rgba(74,222,128,0.2)]',
    red:   'text-[#f87171] bg-[rgba(248,113,113,0.1)] border-[rgba(248,113,113,0.2)]',
  }
  return (
    <div className={`glass rounded-2xl border p-5 ${colors[color]}`}>
      <div className="flex items-center gap-3 mb-2">
        <Icon size={18} />
        <span className="text-xs font-semibold uppercase tracking-wide opacity-70">{label}</span>
      </div>
      <p className="text-3xl font-black">{value ?? '—'}</p>
      {sub && <p className="text-xs opacity-60 mt-1">{sub}</p>}
    </div>
  )
}

export default function CampDashboard() {
  const { activeCenterId, centers } = useCamp()

  // ── Dashboard data ────────────────────────────────────────────────────────
  const [summary, setSummary]   = useState(null)
  const [loading, setLoading]   = useState(true)
  const [center, setCenter]     = useState(null)

  useEffect(() => {
    if (!activeCenterId) { setLoading(false); return }
    setLoading(true)
    const found = centers.find(c => c.id === activeCenterId)
    setCenter(found ?? null)

    api.get(`/evacuee_registrations?center_id=${activeCenterId}&summary=1`)
      .then(d => setSummary(d))
      .catch(() => setSummary(null))
      .finally(() => setLoading(false))
  }, [activeCenterId, centers])

  // ── QR Scanner ────────────────────────────────────────────────────────────
  const COOLDOWN_MS = 5000
  const [showQRScanner, setShowQRScanner] = useState(false)
  const [autoStatus, setAutoStatus]       = useState(null)
  const [autoMsg, setAutoMsg]             = useState('')
  const [galleryError, setGalleryError]   = useState('')
  const qrRef           = useRef(null)
  const recentScans     = useRef(new Map())
  const onAutoRecordRef = useRef(null)
  const fileInputRef    = useRef(null)

  const recordEvacueeAuto = useCallback(async ({ evacueeId, evacueeName: name }) => {
    if (!activeCenterId) throw new Error('No center assigned')
    await api.post('/evacuation_center_checkins', {
      center_id: activeCenterId,
      evacuee_id: evacueeId || null,
      evacuee_name: name || null,
      group_size: 1,
      checked_in_by: 'camp_manager',
    })
  }, [activeCenterId])
  useEffect(() => { onAutoRecordRef.current = recordEvacueeAuto }, [recordEvacueeAuto])

  const handleGalleryFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setGalleryError('')
    try {
      const { Html5Qrcode } = await import('html5-qrcode')
      const tmpId = 'qr-camp-file-tmp'
      let tmpEl = document.getElementById(tmpId)
      if (!tmpEl) {
        tmpEl = document.createElement('div')
        tmpEl.id = tmpId
        tmpEl.style.display = 'none'
        document.body.appendChild(tmpEl)
      }
      const qr = new Html5Qrcode(tmpId)
      const result = await qr.scanFileV2(file, false)
      const text = result.decodedText?.trim() ?? ''
      if (!text.startsWith('SURVPH:EVACUEE:')) { setGalleryError('Not a valid evacuee QR image.'); return }
      const parts = text.split(':')
      const evacueeId = parts[2]
      const evacueeName = decodeURIComponent(parts[3] || '')
      if (!evacueeId || evacueeId === 'null') { setGalleryError('Invalid QR data.'); return }
      const now = Date.now()
      const last = recentScans.current.get(evacueeId) ?? 0
      if (now - last < COOLDOWN_MS) {
        const remaining = Math.ceil((COOLDOWN_MS - (now - last)) / 1000)
        setAutoStatus('cooldown'); setAutoMsg(`${evacueeName || evacueeId} · ${remaining}s remaining`)
        return
      }
      recentScans.current.set(evacueeId, now)
      setAutoStatus('recording'); setAutoMsg(evacueeName || evacueeId)
      try {
        await onAutoRecordRef.current({ evacueeId, evacueeName })
        setAutoStatus('success'); setAutoMsg(`${evacueeName || evacueeId} recorded`)
      } catch (err) {
        setAutoStatus('error'); setAutoMsg(err?.message ?? 'Recording failed')
      }
      setTimeout(() => setAutoStatus(null), 2500)
    } catch { setGalleryError('Could not read QR from image.') }
  }

  const openQRScanner = () => {
    setAutoStatus(null); setAutoMsg(''); setGalleryError('')
    recentScans.current.clear()
    setShowQRScanner(true)
  }
  const closeQRScanner = useCallback(() => {
    if (qrRef.current) { qrRef.current.stop().catch(() => {}); qrRef.current = null }
    setShowQRScanner(false)
    setAutoStatus(null); setAutoMsg(''); setGalleryError('')
  }, [])

  useEffect(() => {
    if (!showQRScanner) return
    let mounted = true
    const timer = setTimeout(async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode')
        const qr = new Html5Qrcode('qr-fs-camp')
        if (!mounted) return
        qrRef.current = qr
        await qr.start(
          { facingMode: 'environment' },
          { fps: 15 },
          async (decodedText) => {
            const text = decodedText.trim()
            if (!text.startsWith('SURVPH:EVACUEE:')) return
            const parts = text.split(':')
            const evacueeId = parts[2]
            const evacueeName = decodeURIComponent(parts[3] || '')
            if (!evacueeId || evacueeId === 'null') return
            const now = Date.now()
            const last = recentScans.current.get(evacueeId) ?? 0
            if (now - last < COOLDOWN_MS) {
              const remaining = Math.ceil((COOLDOWN_MS - (now - last)) / 1000)
              setAutoStatus('cooldown'); setAutoMsg(`${evacueeName || evacueeId} · ${remaining}s remaining`)
              return
            }
            recentScans.current.set(evacueeId, now)
            setAutoStatus('recording'); setAutoMsg(evacueeName || evacueeId)
            try {
              await onAutoRecordRef.current({ evacueeId, evacueeName })
              setAutoStatus('success'); setAutoMsg(`${evacueeName || evacueeId} recorded`)
            } catch (err) {
              setAutoStatus('error'); setAutoMsg(err?.message ?? 'Recording failed')
            }
            setTimeout(() => { if (mounted) setAutoStatus(null) }, 2500)
          },
          () => {}
        )
      } catch { if (mounted) setAutoStatus('error') }
    }, 150)
    return () => {
      mounted = false
      clearTimeout(timer)
      if (qrRef.current) { qrRef.current.stop().catch(() => {}); qrRef.current = null }
    }
  }, [showQRScanner])

  // ── Early returns ─────────────────────────────────────────────────────────
  if (!activeCenterId) return (
    <div className="p-6">
      <EmptyState icon={Home} title="No center selected" description="Assign a center from the Admin panel to see dashboard data." />
    </div>
  )

  if (loading) return <LoadingState />

  const capacity    = center?.capacity ?? 0
  const occupancy   = summary?.total_registered ?? 0
  const pct         = capacity > 0 ? Math.min(100, Math.round((occupancy / capacity) * 100)) : 0
  const arrivals    = summary?.arrivals_today ?? 0
  const departures  = summary?.departures_today ?? 0
  const withNeeds   = summary?.needs_medical ?? 0

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {center && (
        <div className="glass border border-[rgba(245,158,11,0.2)] rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[rgba(245,158,11,0.15)] flex items-center justify-center">
              <Home size={18} className="text-[#f59e0b]" />
            </div>
            <div>
              <p className="font-bold text-white text-sm">{center.name}</p>
              <p className="text-xs text-slate-400">{center.municipality}, {center.province}</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-2xl font-black text-[#f59e0b]">{pct}%</p>
              <p className="text-xs text-slate-500">{occupancy}/{capacity} occupancy</p>
            </div>
          </div>
          <div className="mt-3 h-2 bg-[rgba(255,255,255,0.08)] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${pct > 85 ? 'bg-red-500' : pct > 60 ? 'bg-amber-500' : 'bg-green-500'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users}         label="Total Evacuees"   value={occupancy}  sub="registered"        color="amber" />
        <StatCard icon={LogIn}         label="Arrivals Today"   value={arrivals}   sub="new registrations" color="blue"  />
        <StatCard icon={LogOut}        label="Departures Today" value={departures} sub="checked out"        color="green" />
        <StatCard icon={AlertTriangle} label="Medical Needs"    value={withNeeds}  sub="flagged evacuees"   color="red"   />
      </div>

      {summary && (
        <div className="glass border border-[rgba(255,255,255,0.08)] rounded-2xl p-5">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
            <TrendingUp size={13} />Needs Overview
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Food',         summary.needs_food],
              ['Water',        summary.needs_water],
              ['Medical',      summary.needs_medical],
              ['Psychosocial', summary.needs_psychosocial],
              ['Clothing',     summary.needs_clothing],
              ['Bedding',      summary.needs_bedding],
              ['Hygiene',      summary.needs_hygiene],
              ['Other',        summary.needs_other_count],
            ].map(([lbl, v]) => (
              <div key={lbl} className="text-center p-3 rounded-xl bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)]">
                <p className="text-xl font-black text-white">{v ?? 0}</p>
                <p className="text-xs text-slate-500">{lbl}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scan Evacuee QR card */}
      <div
        onClick={openQRScanner}
        className="glass rounded-2xl border border-[rgba(245,158,11,0.2)] p-4 cursor-pointer hover:border-[rgba(245,158,11,0.4)] transition-all"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[rgba(245,158,11,0.1)] border border-[rgba(245,158,11,0.2)] flex items-center justify-center shrink-0">
            <QrCode size={18} className="text-[#f59e0b]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white">Scan Evacuee QR</p>
            <p className="text-xs text-slate-500">Record evacuee arrival at this center</p>
          </div>
          <ChevronRight size={15} className="text-slate-500 shrink-0" />
        </div>
      </div>

      {/* QR Scanner Overlay */}
      <AnimatePresence>
        {showQRScanner && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black flex flex-col"
          >
            <style>{`
              #qr-fs-camp,#qr-fs-camp>div{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;padding:0!important;border:none!important;background:transparent!important;}
              #qr-fs-camp video{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;object-fit:cover!important;}
              #qr-fs-camp__scan_region{display:none!important;}
              #qr-fs-camp__dashboard_section{display:none!important;}
              #qr-fs-camp img{display:none!important;}
            `}</style>

            {/* Header */}
            <div className="absolute top-0 left-0 right-0 z-10 flex items-center gap-2 px-4 py-3">
              <button onClick={closeQRScanner} className="text-white/70 hover:text-white p-1 mr-1">
                <XCircle size={20} />
              </button>
              <QrCode size={15} className="text-[#f59e0b]" />
              <p className="text-sm font-bold text-white">Auto-Record Victim QR</p>
            </div>

            {/* Camera host + corner bracket targeting overlay */}
            <div className="flex-1 relative overflow-hidden">
              <div id="qr-fs-camp" />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="relative w-56 h-56">
                  <span className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-[#f59e0b] rounded-tl" />
                  <span className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-[#f59e0b] rounded-tr" />
                  <span className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-[#f59e0b] rounded-bl" />
                  <span className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-[#f59e0b] rounded-br" />
                  <div className="absolute left-0 right-0 h-0.5 bg-[#f59e0b] opacity-70 animate-[scanBeam_2s_ease-in-out_infinite]" />
                </div>
              </div>
            </div>

            {/* Status bar */}
            <div className="shrink-0 px-6 pb-10 pt-4 bg-gradient-to-t from-black/90 to-transparent flex flex-col items-center gap-2">
              {autoStatus === 'success' && (
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#22c55e] flex items-center justify-center shrink-0">
                    <CheckCircle size={18} className="text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#22c55e]">Recorded</p>
                    <p className="text-xs text-slate-400">{autoMsg}</p>
                  </div>
                </div>
              )}
              {autoStatus === 'error' && (
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#ef4444] flex items-center justify-center shrink-0">
                    <AlertCircle size={18} className="text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#ef4444]">Failed</p>
                    <p className="text-xs text-slate-400">{autoMsg}</p>
                  </div>
                </div>
              )}
              {autoStatus === 'cooldown' && (
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[rgba(245,158,11,0.15)] border border-[#f59e0b] flex items-center justify-center shrink-0">
                    <Clock size={16} className="text-[#f59e0b]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#f59e0b]">Cooldown</p>
                    <p className="text-xs text-slate-400">{autoMsg}</p>
                  </div>
                </div>
              )}
              {autoStatus === 'recording' && (
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[rgba(245,158,11,0.2)] flex items-center justify-center shrink-0 animate-pulse">
                    <QrCode size={16} className="text-[#f59e0b]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#f59e0b]">Recording…</p>
                    <p className="text-xs text-slate-400">{autoMsg}</p>
                  </div>
                </div>
              )}
              {!autoStatus && (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#f59e0b] animate-pulse" />
                    <p className="text-sm font-semibold text-white">Auto-scanning — hold QR code up to camera</p>
                  </div>
                  <p className="text-xs text-slate-500">Each valid QR is recorded immediately · 5 s cooldown per person</p>
                  {galleryError && <p className="text-xs text-[#ef4444]">{galleryError}</p>}
                  <button type="button" onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-white/40 hover:text-white/70 transition-colors underline mt-1">
                    Use image from gallery instead
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleGalleryFile} />
    </div>
  )
}
