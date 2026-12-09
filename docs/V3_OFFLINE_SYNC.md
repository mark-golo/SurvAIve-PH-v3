# SurvAIve PH v3 — Offline Sync Architecture

**Status:** Current as of December 2026 · Phase 2 offline resilience implementation

---

## 1. Overview

SurvAIve PH uses IndexedDB as a durable local store for safety-critical operations that must
survive app restarts and connectivity loss. Two queue types exist:

| Queue | Store | Purpose |
|---|---|---|
| SOS queue | `sos_queue` | Durable SOS submission queue with idempotency keys |
| AI review queue | `ai_review_queue` | Pending AI assessment reviews (admin/responder) |

Both queues use exponential backoff with jitter and distinguish transient failures from
permanent server rejections.

---

## 2. IndexedDB Schema

**Database:** `survAIve-ph` · **Current version:** 5

### Version history

| Version | Change |
|---|---|
| 1 | `profile`, `sos_reports` stores created |
| 2 | `sos_queue` rebuilt with retry fields; mesh stores added |
| 3 | Mesh stores dropped (BLE/Wi-Fi Direct removed) |
| 4 | `source` index added to `sos_queue` for SMS queue queries |
| 5 | `nextRetryAt` index added to `sos_queue`; `ai_review_queue` store created |

### `sos_queue` store (keyPath: `localId`)

| Field | Type | Purpose |
|---|---|---|
| `localId` | auto-int | Local primary key |
| `meshPacketId` | string | Client UUID — idempotency key on server (UNIQUE constraint) |
| `synced` | boolean | false → true on server confirmation |
| `createdAt` | ms | Creation timestamp |
| `retryCount` | int | Incremented on each failed internet attempt (max 5) |
| `lastAttemptAt` | ms | Timestamp of most recent drain attempt |
| `nextRetryAt` | ms | Earliest allowed next attempt (exponential backoff) |
| `permanentError` | boolean | true = 400/403 from server — skip all future retries |
| `permanentErrorCode` | int | HTTP status of the permanent failure |
| `permanentErrorReason` | string | Error message from server |
| `smsStatus` | string | `null` / `pending` / `submitted` / `launched` / `failed` |
| `source` | string | `'sms'` or `null` |
| `serverId` | int | Server-assigned ID after successful sync |
| `syncedAt` | ms | Timestamp of successful sync |

### `ai_review_queue` store (keyPath: `localId`)

| Field | Type | Purpose |
|---|---|---|
| `localId` | auto-int | Local primary key |
| `reportId` | int | Supabase `sos_reports.id` to update |
| `payload` | object | AI review fields to write (status, note, reviewer, timestamp) |
| `state` | string | `'pending'` / `'failed_permanent'` |
| `retryCount` | int | Incremented on each failed attempt (max 5) |
| `lastAttemptAt` | ms | Timestamp of most recent drain attempt |
| `nextRetryAt` | ms | Earliest allowed next attempt (exponential backoff) |
| `createdAt` | ms | Queue insertion timestamp |
| `lastErrorReason` | string | Last failure message |

---

## 3. Retry Strategy

Both queues use the same exponential backoff formula:

```
nextRetryAt = now + (10_000ms × 2^retryCount) + jitter(0–2000ms)
```

| retryCount | Approx delay |
|---|---|
| 1 | 20–22 s |
| 2 | 40–42 s |
| 3 | 80–82 s |
| 4 | 160–162 s |
| 5 | Exceeded max — record skipped |

The drain loop skips records where `nextRetryAt > Date.now()`.

---

## 4. Permanent Error Handling

A **400 Bad Request** or **403 Forbidden** response from the server indicates a permanent
validation or authorization failure that will not resolve on retry. The drain loop immediately
marks such records as permanently failed and stops retrying — unlike transient failures (network
timeout, 5xx) which consume the retry budget gradually.

For the SOS queue: `db.markPermanentError(localId, errorCode, reason)` sets `permanentError: true`.  
For the AI review queue: `db.markAIReviewPermanentError(localId, reason)` sets `state: 'failed_permanent'`.

Permanently failed records remain in IndexedDB (not deleted) so they can be shown in a "Needs
attention" UI state.

---

## 5. Status Language

Use these labels in all user-facing UI — never use "Submitted" or "Delivered" for local state:

| State | Label | When |
|---|---|---|
| Queued locally | "Saved on this device" | Record is in IndexedDB, not yet sent |
| No connectivity | "Waiting for connection" | Network unavailable |
| Drain in progress | "Synchronizing" | Active transmission attempt |
| Server confirmed | "Received by server" | 2xx response received |
| Permanent error | "Needs attention" | 400/403 or max retries exceeded |
| Cache fresh | "Updated" | Latest server data loaded |

---

## 6. SOS Queue Drain Flow

```
drainOfflineQueue() (called on startup + network-restore)
  │
  ├── Skip: permanentError = true
  ├── Skip: retryCount >= 5
  ├── Skip: nextRetryAt > now (backoff not elapsed)
  │
  ├── POST /sos  ─── 2xx → markSOSSynced, purge old records
  │              ─── 409 → markSOSSynced (backend already has it)
  │              ─── 400/403 → markPermanentError (stop retrying)
  │              ─── other → addRetryCount (compute nextRetryAt)
```

---

## 7. AI Review Queue Drain Flow

```
drainPendingReviews() (called on startup + network-restore)
  │
  ├── [one-time] migrate localStorage['survAIve-pending-reviews'] → IndexedDB
  │
  ├── Skip: retryCount >= 5 → markAIReviewPermanentError
  ├── Skip: nextRetryAt > now
  │
  ├── supabase.from('sos_reports').update(payload)
  │       ─── success → markAIReviewSynced (deletes the record)
  │       ─── 400/403 → markAIReviewPermanentError
  │       ─── other → addAIReviewRetry (compute nextRetryAt)
```

---

## 8. Idempotency

The SOS queue uses `meshPacketId` (a client-generated UUID) as an idempotency key. The server
has a UNIQUE constraint on this field. If the server returns 409 Conflict, the client treats it
as a successful sync — this handles the case where the server received the submission but the
acknowledgment was lost.

The AI review queue replaces existing pending entries for the same `reportId` rather than
creating duplicates — a reviewer's latest decision always wins over an earlier queued one.
