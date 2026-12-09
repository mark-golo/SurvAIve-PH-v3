// Offline SOS queue drain — re-sends SOS reports saved to IndexedDB while offline.
// Called by capacitor.js on startup and whenever connectivity is restored.
import { db } from './db'
import api from './api'
import { supabase } from './supabase'
import { sendEmergencySMS, isSMSCapable } from './smsPlugin'
import { getSMSRecipients } from './smsRecipients'

const MAX_RETRY_COUNT     = 5
const MAX_SMS_RETRY_COUNT = 3  // lower cap for SMS — each retry costs real money
const MAX_AI_REVIEW_RETRY = 5

export async function drainOfflineQueue() {
  try {
    const pending = await db.getPendingSOS()
    if (!pending.length) return
    console.log('[offlineQueue] draining', pending.length, 'queued SOS record(s)')
    let drained = 0
    for (const item of pending) {
      // Skip permanently failed items (400/403 from server — will not succeed on retry)
      if (item.permanentError) {
        console.warn('[offlineQueue] skipping localId', item.localId, '— permanent error:', item.permanentErrorCode)
        continue
      }
      // Skip items that have exhausted the retry budget
      if ((item.retryCount ?? 0) >= MAX_RETRY_COUNT) {
        console.warn('[offlineQueue] skipping localId', item.localId, '— exceeded max retries')
        continue
      }
      // Skip items scheduled for a future retry (exponential backoff)
      if (item.nextRetryAt && item.nextRetryAt > Date.now()) {
        continue
      }
      try {
        const serverResponse = await api.post('/sos', {
          ...item,
          // mesh_packet_id is the client-generated dedup UUID (legacy name) — the
          // backend's UNIQUE constraint uses it to reject duplicate submissions.
          mesh_packet_id: item.meshPacketId ?? null,
        })
        await db.markSOSSynced(item.localId, serverResponse?.id)
        console.log('[offlineQueue] drained localId', item.localId)
        drained++
      } catch (e) {
        // A 409 Conflict means the backend already has this record (e.g. SMS webhook beat us).
        // Treat it as a successful sync rather than a retry-worthy failure.
        if (e?.status === 409 || String(e?.message).includes('409')) {
          try { await db.markSOSSynced(item.localId, null) } catch {}
          drained++
        } else if (e?.status === 400 || e?.status === 403) {
          // Permanent validation/authorization error — stop retrying immediately
          console.warn('[offlineQueue] permanent error for localId', item.localId, 'HTTP', e.status, e?.message)
          try { await db.markPermanentError(item.localId, e.status, e?.message ?? 'unknown') } catch {}
        } else {
          console.warn('[offlineQueue] drain failed for localId', item.localId, e?.message)
          // Don't consume SMS retry budget for internet failures on SMS-sourced records
          if (item.source !== 'sms') {
            try { await db.addRetryCount(item.localId, e?.message ?? 'unknown') } catch {}
          }
        }
      }
    }
    if (drained > 0) {
      // Purge old synced records (older than 7 days) to keep IndexedDB lean
      try { await db.purgeSyncedSOS() } catch {}
    }
  } catch (e) {
    console.warn('[offlineQueue] drainOfflineQueue error:', e?.message)
  }
}

// Drain SMS-pending records: when internet is not available but cellular is, retry
// any records that were queued with smsStatus 'pending' (SMS was not attempted yet).
// Called from capacitor.js on startup when only cellular connectivity is detected.
export async function drainSMSPendingQueue() {
  if (!isSMSCapable()) return
  try {
    const all = await db.getSMSPendingSOS()
    const seen = new Set()
    const smsUnsent = all.filter(r => {
      // Accept smsStatus 'pending' (explicit first-attempt) or null (no explicit status set)
      // source='sms' is already guaranteed by getSMSPendingSOS — no need to re-check here
      if (r.smsStatus !== 'pending' && r.smsStatus != null) return false
      const key = r.meshPacketId ?? r.mesh_packet_id ?? String(r.localId)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    if (!smsUnsent.length) return
    console.log('[offlineQueue] retrying SMS for', smsUnsent.length, 'queued record(s)')
    for (const item of smsUnsent) {
      if ((item.retryCount ?? 0) >= MAX_SMS_RETRY_COUNT) {
        try { await db.markSMSFailed(item.localId, 'max_retries_exceeded') } catch {}
        console.warn('[offlineQueue] SMS localId', item.localId, '— exceeded max retries, marking failed')
        continue
      }
      try {
        const svcArr = Array.isArray(item.service_type) ? item.service_type : [item.service_type ?? 'mdrrmo']
        const lines = [
          'SURVAIvePH SOS',
          `ID: SVP-${((item.meshPacketId ?? item.mesh_packet_id ?? '') || String(item.localId).padStart(8, '0')).slice(0, 8).toUpperCase()}`,
          `TYPE: ${svcArr.map(s => s?.toUpperCase()).filter(Boolean).join('+') || 'GENERAL'}`,
          `STATUS: ${(item.status ?? 'unknown').toUpperCase()}`,
          `LOC: ${[item.barangay, item.municipality].filter(Boolean).join(', ') || 'UNKNOWN'}`,
        ]
        if (item.lat && item.lng) lines.push(`GPS: ${Number(item.lat).toFixed(4)},${Number(item.lng).toFixed(4)}`)
        if (item.notes) lines.push(`MSG: ${String(item.notes).slice(0, 80)}`)
        const message = lines.join('\n')
        const recipients = await getSMSRecipients(item.municipality, item.province)
        for (const recipient of recipients) {
          await sendEmergencySMS({
            reportId:  item.meshPacketId ?? item.mesh_packet_id ?? String(item.localId),
            recipient,
            message,
          })
        }
        await db.markSMSSent(item.localId)
        console.log('[offlineQueue] SMS retry succeeded for localId', item.localId)
      } catch (e) {
        console.warn('[offlineQueue] SMS retry failed for localId', item.localId, e?.message)
        // Permission denied won't resolve on retry — mark failed immediately instead of wasting attempts
        if (String(e?.message).includes('PERMISSION_DENIED')) {
          try { await db.markSMSFailed(item.localId, 'permission_denied') } catch {}
        } else {
          try { await db.addRetryCount(item.localId, e?.message ?? 'unknown') } catch {}
        }
      }
    }
  } catch (e) {
    console.warn('[offlineQueue] drainSMSPendingQueue error:', e?.message)
  }
}

// Drain pending AI review updates queued in IndexedDB while offline.
// Includes a one-time migration from the legacy localStorage store (v5+).
export async function drainPendingReviews() {
  // One-time migration: move any items from localStorage to IndexedDB
  try {
    const legacy = JSON.parse(localStorage.getItem('survAIve-pending-reviews') ?? '[]')
    if (legacy.length) {
      for (const item of legacy) {
        await db.queueAIReview(item.reportId, item.payload)
      }
      localStorage.removeItem('survAIve-pending-reviews')
      console.log('[offlineQueue] migrated', legacy.length, 'AI review(s) from localStorage to IndexedDB')
    }
  } catch { /* storage unavailable or migration already done */ }

  let pending = []
  try {
    pending = await db.getPendingAIReviews()
  } catch { return }
  if (!pending.length) return

  console.log('[offlineQueue] draining', pending.length, 'pending AI review(s)')
  for (const item of pending) {
    if ((item.retryCount ?? 0) >= MAX_AI_REVIEW_RETRY) {
      try { await db.markAIReviewPermanentError(item.localId, 'max_retries_exceeded') } catch {}
      console.warn('[offlineQueue] AI review localId', item.localId, '— exceeded max retries')
      continue
    }
    if (item.nextRetryAt && item.nextRetryAt > Date.now()) {
      continue
    }
    try {
      const { error } = await supabase
        .from('sos_reports')
        .update(item.payload)
        .eq('id', item.reportId)
      if (error) throw new Error(error.message)
      await db.markAIReviewSynced(item.localId)
      console.log('[offlineQueue] synced AI review for reportId', item.reportId)
    } catch (e) {
      console.warn('[offlineQueue] AI review sync failed for reportId', item.reportId, e?.message)
      if (e?.status === 400 || e?.status === 403) {
        try { await db.markAIReviewPermanentError(item.localId, e?.message ?? 'unknown') } catch {}
      } else {
        try { await db.addAIReviewRetry(item.localId, e?.message ?? 'unknown') } catch {}
      }
    }
  }
}
