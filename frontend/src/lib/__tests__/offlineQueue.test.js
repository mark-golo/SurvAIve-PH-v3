import { describe, it, expect, vi, beforeEach } from 'vitest'

// In-memory stand-in for the idb package. Like a real browser, it rejects
// values that are not valid IndexedDB keys (booleans, null, undefined).
const store = new Map()
let nextId = 1
const assertKey = (k) => {
  if (typeof k === 'boolean' || k == null) {
    throw new DOMException('The parameter is not a valid key.', 'DataError')
  }
}
vi.mock('idb', () => ({
  openDB: async () => ({
    add: async (_s, v) => { const localId = nextId++; store.set(localId, { ...v, localId }); return localId },
    get: async (_s, id) => store.get(id),
    put: async (_s, v) => { store.set(v.localId, v) },
    getAll: async () => [...store.values()],
    getAllFromIndex: async (_s, index, key) => {
      assertKey(key)
      return [...store.values()].filter(r => r[index] === key)
    },
    transaction: () => ({ store: { delete: async (id) => { store.delete(id) } }, done: Promise.resolve() }),
  }),
}))
vi.mock('../api', () => ({ default: { post: vi.fn() } }))
vi.mock('../supabase', () => ({ supabase: {} }))
vi.mock('../smsPlugin', () => ({ sendEmergencySMS: vi.fn(), isSMSCapable: () => false }))
vi.mock('../smsRecipients', () => ({ getSMSRecipients: vi.fn() }))

import { db } from '../db'
import api from '../api'
import { drainOfflineQueue } from '../offlineQueue'

const fail = (status, message = 'failed') => Object.assign(new Error(message), { status })

beforeEach(() => {
  store.clear()
  nextId = 1
  api.post.mockReset()
})

describe('offline SOS queue', () => {
  it('returns only reports that are not yet synced', async () => {
    await db.queueSOS({ dedupeId: 'a' })
    await db.addConfirmedSOS({ sos_dedup_id: 'b' })
    const pending = await db.getPendingSOS()
    expect(pending.map(r => r.dedupeId)).toEqual(['a'])
  })

  it('uploads a saved report with its unique ID and does not send it again', async () => {
    const id = await db.queueSOS({ dedupeId: 'a', notes: 'help' })
    api.post.mockResolvedValue({ id: 77 })
    await drainOfflineQueue()
    await drainOfflineQueue()
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith('/sos', expect.objectContaining({ sos_dedup_id: 'a', notes: 'help' }))
    expect(store.get(id)).toMatchObject({ synced: true, serverId: 77 })
  })

  it('treats a duplicate (409) as already delivered', async () => {
    const id = await db.queueSOS({ dedupeId: 'a' })
    api.post.mockRejectedValue(fail(409, 'duplicate key value'))
    await drainOfflineQueue()
    expect(store.get(id).synced).toBe(true)
  })

  it('keeps the report for a later retry when the network drops', async () => {
    const id = await db.queueSOS({ dedupeId: 'a' })
    api.post.mockRejectedValue(fail(0, 'Failed to fetch'))
    await drainOfflineQueue()
    expect(store.get(id)).toMatchObject({ synced: false, retryCount: 1 })
    expect(store.get(id).permanentError).toBeUndefined()

    await drainOfflineQueue() // still inside the waiting period
    expect(api.post).toHaveBeenCalledTimes(1)

    store.get(id).nextRetryAt = Date.now() - 1
    api.post.mockResolvedValue({ id: 5 })
    await drainOfflineQueue()
    expect(store.get(id).synced).toBe(true)
  })

  it('stops after five failed attempts and keeps the report on the phone', async () => {
    const id = await db.queueSOS({ dedupeId: 'a' })
    api.post.mockRejectedValue(fail(503))
    for (let i = 0; i < 7; i++) {
      store.get(id).nextRetryAt = null
      await drainOfflineQueue()
    }
    expect(api.post).toHaveBeenCalledTimes(5)
    expect(store.get(id).synced).toBe(false)
  })

  it('marks a rejected report (400) as a permanent error', async () => {
    const id = await db.queueSOS({ dedupeId: 'a' })
    api.post.mockRejectedValue(fail(400))
    await drainOfflineQueue()
    await drainOfflineQueue()
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(store.get(id)).toMatchObject({ synced: false, permanentError: true })
  })
})
