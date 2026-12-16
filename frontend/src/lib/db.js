import { openDB } from 'idb'

const DB_NAME    = 'survAIve-ph'
const DB_VERSION = 6

function getDB() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, newVersion, transaction) {
      // ── Version 1 stores (created fresh on first install) ──────────────────────
      if (oldVersion < 1) {
        const profile = db.createObjectStore('profile', { keyPath: 'id' })    // eslint-disable-line no-unused-vars
        const reports = db.createObjectStore('sos_reports', { keyPath: 'id' }) // eslint-disable-line no-unused-vars
      }

      // ── Version 2: rebuild sos_queue with new fields; add mesh state stores ────
      if (oldVersion < 2) {
        // Recreate sos_queue with additional fields (IndexedDB cannot add indexes to
        // an existing store without deleting and recreating it).
        if (db.objectStoreNames.contains('sos_queue')) {
          db.deleteObjectStore('sos_queue')
        }
        const q = db.createObjectStore('sos_queue', { keyPath: 'localId', autoIncrement: true })
        q.createIndex('synced',      'synced',      { unique: false })
        q.createIndex('dedupeId',    'dedupeId',    { unique: false })
        q.createIndex('retryCount',  'retryCount',  { unique: false })

        // Persistent mesh event log — survives app restarts (max 200 rows enforced in writes)
        const evtStore = db.createObjectStore('mesh_event_log', { keyPath: 'id', autoIncrement: true })
        evtStore.createIndex('type',       'type',      { unique: false })
        evtStore.createIndex('createdAt',  'createdAt', { unique: false })

        // Small key-value store for mesh engine state (active SOS, etc.)
        db.createObjectStore('mesh_state', { keyPath: 'key' })

        // sos_reports created in v1 block above; also guard for version-1 installs
        // that may not have run the v1 block (e.g. schema was version 1 already).
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('sos_reports')) {
          db.createObjectStore('sos_reports', { keyPath: 'id' })
        }
      }

      // ── Version 3: mesh communication removed — drop its stores ────────────────
      if (oldVersion < 3) {
        if (db.objectStoreNames.contains('mesh_event_log')) db.deleteObjectStore('mesh_event_log')
        if (db.objectStoreNames.contains('mesh_state'))     db.deleteObjectStore('mesh_state')
      }

      // ── Version 4: add source index to sos_queue for efficient SMS queue queries ─
      // Cannot delete+recreate the store (would lose queued records); access the
      // existing store through the upgrade transaction and add the index in-place.
      if (oldVersion < 4) {
        if (db.objectStoreNames.contains('sos_queue')) {
          const store = transaction.objectStore('sos_queue')
          if (!store.indexNames.contains('source')) {
            store.createIndex('source', 'source', { unique: false })
          }
        }
      }

      // ── Version 5: add nextRetryAt index to sos_queue; create ai_review_queue ──
      // nextRetryAt enables exponential backoff — records ready sooner are drained first.
      // ai_review_queue replaces the localStorage 'survAIve-pending-reviews' approach.
      if (oldVersion < 5) {
        if (db.objectStoreNames.contains('sos_queue')) {
          const store = transaction.objectStore('sos_queue')
          if (!store.indexNames.contains('nextRetryAt')) {
            store.createIndex('nextRetryAt', 'nextRetryAt', { unique: false })
          }
        }
        const aq = db.createObjectStore('ai_review_queue', { keyPath: 'localId', autoIncrement: true })
        aq.createIndex('state',       'state',       { unique: false })
        aq.createIndex('nextRetryAt', 'nextRetryAt', { unique: false })
      }

      // ── Version 6: rename meshPacketId index to dedupeId ──────────────────────
      // The column was renamed from mesh_packet_id to sos_dedup_id in the DB;
      // the in-memory field name on queue records changes from meshPacketId to dedupeId.
      if (oldVersion < 6) {
        if (db.objectStoreNames.contains('sos_queue')) {
          const store = transaction.objectStore('sos_queue')
          if (store.indexNames.contains('meshPacketId')) {
            store.deleteIndex('meshPacketId')
          }
          if (!store.indexNames.contains('dedupeId')) {
            store.createIndex('dedupeId', 'dedupeId', { unique: false })
          }
        }
      }
    },
  })
}

export const db = {
  // ── SOS queue ──────────────────────────────────────────────────────────────

  async queueSOS(report) {
    const database = await getDB()
    return database.add('sos_queue', {
      ...report,
      synced:        false,
      createdAt:     Date.now(),
      retryCount:    0,
      lastAttemptAt: null,
      nextRetryAt:   null,
      dedupeId:      report.dedupeId ?? report.sos_dedup_id ?? null,
      smsStatus:     report.smsStatus ?? null,
      source:        report.source    ?? null,
    })
  },

  async getPendingSOS() {
    const database = await getDB()
    // Booleans are not valid IndexedDB keys, so querying the 'synced' index throws
    // DataError. Read the queue and filter here instead.
    const all = await database.getAll('sos_queue')
    return all.filter(r => !r.synced)
  },

  async getSMSPendingSOS() {
    const database = await getDB()
    const all = await database.getAllFromIndex('sos_queue', 'source', 'sms')
    return all.filter(r => !r.synced)
  },

  // Returns every record in the queue (both synced and pending).
  // Used by SOSCenter to show confirmed online submissions immediately.
  async getAllSOS() {
    const database = await getDB()
    return database.getAll('sos_queue')
  },

  // Store a successfully inserted online SOS locally so SOSCenter can display it
  // without requiring Supabase SELECT access (anon victims have no SELECT policy).
  async addConfirmedSOS(record) {
    const database = await getDB()
    const { localId: _drop, ...rest } = record
    return database.add('sos_queue', {
      ...rest,
      synced:        true,
      syncedAt:      Date.now(),
      createdAt:     Date.now(),
      retryCount:    0,
      lastAttemptAt: null,
      nextRetryAt:   null,
      dedupeId:      record.sos_dedup_id ?? record.dedupeId ?? null,
    })
  },

  async markSOSSynced(localId, serverId) {
    const database = await getDB()
    const item = await database.get('sos_queue', localId)
    if (item) await database.put('sos_queue', { ...item, synced: true, serverId: serverId ?? null, syncedAt: Date.now() })
  },

  async addRetryCount(localId, failReason) {
    const database = await getDB()
    const item = await database.get('sos_queue', localId)
    if (item) {
      const BASE_RETRY_MS = 10_000
      const newCount = (item.retryCount ?? 0) + 1
      const jitter = Math.floor(Math.random() * 2000)
      const nextRetryAt = Date.now() + BASE_RETRY_MS * Math.pow(2, newCount) + jitter
      await database.put('sos_queue', {
        ...item,
        retryCount:    newCount,
        lastAttemptAt: Date.now(),
        nextRetryAt,
        ...(failReason !== undefined ? { smsFailReason: failReason } : {}),
      })
    }
  },

  // Marks a record as permanently failed (e.g. 400/403 from server). The drain
  // loop skips it immediately on future runs — no more retry budget is consumed.
  async markPermanentError(localId, errorCode, reason) {
    const database = await getDB()
    const item = await database.get('sos_queue', localId)
    if (item) {
      await database.put('sos_queue', {
        ...item,
        permanentError:       true,
        permanentErrorCode:   errorCode ?? null,
        permanentErrorReason: reason ?? 'unknown',
        lastAttemptAt:        Date.now(),
      })
    }
  },

  // ── SMS status helpers ─────────────────────────────────────────────────

  async markSMSSent(localId) {
    const database = await getDB()
    const item = await database.get('sos_queue', localId)
    if (item) {
      await database.put('sos_queue', {
        ...item,
        smsStatus:  'submitted',
        smsSentAt:  Date.now(),
      })
    }
  },

  // Intent-based SMS: marks the SMS app was opened but send is unconfirmed.
  // Unlike 'submitted', 'launched' records still go through internet POST on reconnect.
  async markSMSLaunched(localId) {
    const database = await getDB()
    const item = await database.get('sos_queue', localId)
    if (item) {
      await database.put('sos_queue', {
        ...item,
        smsStatus: 'launched',
        smsSentAt: Date.now(),
      })
    }
  },

  async markSMSFailed(localId, reason) {
    const database = await getDB()
    const item = await database.get('sos_queue', localId)
    if (item) {
      await database.put('sos_queue', {
        ...item,
        smsStatus:     'failed',
        smsFailReason: reason ?? 'unknown',
      })
    }
  },

  async purgeSyncedSOS(olderThanMs = 7 * 24 * 60 * 60 * 1000) {
    const database = await getDB()
    const all = await database.getAll('sos_queue')
    const cutoff = Date.now() - olderThanMs
    const toDelete = all.filter(r => r.synced && (r.syncedAt ?? 0) < cutoff)
    const tx = database.transaction('sos_queue', 'readwrite')
    await Promise.all(toDelete.map(r => tx.store.delete(r.localId)))
    await tx.done
    return toDelete.length
  },

  // ── AI review queue ────────────────────────────────────────────────────────
  // Replaces the localStorage 'survAIve-pending-reviews' approach (v5+).

  async queueAIReview(reportId, payload) {
    const database = await getDB()
    const all = await database.getAll('ai_review_queue')
    const prior = all.find(r => r.reportId === reportId && r.state !== 'failed_permanent')
    if (prior) {
      await database.put('ai_review_queue', { ...prior, payload, lastUpdatedAt: Date.now() })
    } else {
      await database.add('ai_review_queue', {
        reportId,
        payload,
        retryCount:    0,
        nextRetryAt:   null,
        lastAttemptAt: null,
        createdAt:     Date.now(),
        state:         'pending',
      })
    }
  },

  async getPendingAIReviews() {
    const database = await getDB()
    const all = await database.getAll('ai_review_queue')
    return all.filter(r => r.state === 'pending')
  },

  async addAIReviewRetry(localId, reason) {
    const database = await getDB()
    const item = await database.get('ai_review_queue', localId)
    if (item) {
      const BASE_RETRY_MS = 10_000
      const newCount = (item.retryCount ?? 0) + 1
      const jitter = Math.floor(Math.random() * 2000)
      const nextRetryAt = Date.now() + BASE_RETRY_MS * Math.pow(2, newCount) + jitter
      await database.put('ai_review_queue', {
        ...item,
        retryCount:    newCount,
        lastAttemptAt: Date.now(),
        nextRetryAt,
        ...(reason !== undefined ? { lastErrorReason: reason } : {}),
      })
    }
  },

  async markAIReviewSynced(localId) {
    const database = await getDB()
    await database.delete('ai_review_queue', localId)
  },

  async markAIReviewPermanentError(localId, reason) {
    const database = await getDB()
    const item = await database.get('ai_review_queue', localId)
    if (item) {
      await database.put('ai_review_queue', {
        ...item,
        state:         'failed_permanent',
        lastAttemptAt: Date.now(),
        ...(reason !== undefined ? { lastErrorReason: reason } : {}),
      })
    }
  },

  // ── Profile and cached reports ─────────────────────────────────────────────

  async saveProfile(profile) {
    const database = await getDB()
    return database.put('profile', { ...profile, id: 'current' })
  },

  async getProfile() {
    const database = await getDB()
    return database.get('profile', 'current')
  },

  async cacheReports(reports) {
    const database = await getDB()
    const tx = database.transaction('sos_reports', 'readwrite')
    await Promise.all(reports.map((r) => tx.store.put(r)))
    await tx.done
  },

  async getCachedReports() {
    const database = await getDB()
    return database.getAll('sos_reports')
  },
}
