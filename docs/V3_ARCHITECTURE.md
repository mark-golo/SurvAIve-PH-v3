# SurvAIve PH v3 — Architecture Reference

**Status:** Current as of December 2026 · Updated alongside Phase 0 roadmap audit

---

## 1. Overview

SurvAIve PH v3 is an online-first emergency response coordination platform for LGU municipalities in the Philippines. Supabase is the authoritative cloud backend. An offline resilience layer preserves safety-critical operations (SOS submissions) when connectivity is unavailable.

---

## 2. Technology Stack (do not change without documented reason)

| Layer | Technology |
|---|---|
| Frontend framework | React 19, JSX, Vite 8 |
| Styling | Tailwind CSS v4 (`@import "tailwindcss"` — no config file) |
| Animation | Framer Motion |
| Routing | React Router v7 — hash-based (`createHashRouter`) for Capacitor |
| State | Zustand v5 (auth/session only; server data lives in component state) |
| Cloud backend | Supabase (PostgreSQL, Auth, Realtime, Edge Functions) |
| Local persistence | IndexedDB via `idb` library (`frontend/src/lib/db.js`) |
| Native wrapper | Capacitor v8 (Android: GPS, network, notifications, preferences) |
| Maps | Leaflet + OpenStreetMap (`react-leaflet`) |
| Routing/ETA | OSRM (road routing) |
| Weather | Open-Meteo |
| AI | Pure JavaScript modules — no external generative AI APIs |

---

## 3. User Roles

| Role | Entry Path | Description |
|---|---|---|
| Victim / Community User | `/#/` → ProfileLogin or Guest | SOS, safety status, tracking |
| Field Responder | `/#/staff-login` | Assigned incidents, navigation, tracking |
| Response Agency | `/#/staff-login` | MDRRMO, Hospital, BFP, PNP, PCG portals |
| LGU Admin | `/#/staff-login` | Command center, analytics, staff management |
| Superadmin *(legacy)* | `/#/staff-login` | DOST/provincial role — legacy, not expanding |

---

## 4. Data Flow

```
React Component
   │  calls
   ▼
api.js (frontend/src/lib/api.js)       ← single API facade
   │
   ├─► Supabase JS client               ← primary path (online)
   │       PostgreSQL, Auth, Realtime
   │
   └─► localFetch() → PHP/XAMPP         ← secondary path (Android hotspot / offline)
           backend/api/router.php
           MySQL (local XAMPP)
```

Components **do not** call Supabase directly for data writes. All writes go through `api.js`. Direct `supabase.from()` calls in components are limited to Realtime subscriptions (CommandCenter) which is intentional.

---

## 5. Offline Architecture

### SOS Queue (safety-critical)

```
User submits SOS (offline)
        │
        ▼
db.queueSOS()  →  IndexedDB `sos_queue` store
        │         (survives app restart)
        │
  [connectivity restored]
        │
        ▼
drainOfflineQueue()  →  api.post('/sos', { mesh_packet_id })
        │               409 Conflict = already synced, treat as success
        ▼
db.markSOSSynced()   →  record.synced = true, record.serverId = …
```

### IndexedDB Schema (db.js, version 4)

| Store | Purpose |
|---|---|
| `sos_queue` | Durable SOS submission queue (keyPath: localId) |
| `sos_reports` | Read cache for incident list |
| `profile` | Cached victim profile |

Mesh networking stores (`mesh_event_log`, `mesh_state`) were created in schema v2 and **dropped in v3** when BLE/Wi-Fi Direct was removed. The `meshPacketId` field was repurposed as the client-side dedup UUID and is intentionally kept.

### Queue Record Fields

| Field | Purpose |
|---|---|
| `localId` | Auto-increment primary key |
| `meshPacketId` | Client-generated UUID — idempotency key (backend has UNIQUE constraint) |
| `synced` | false → true on server confirmation |
| `retryCount` | Increments on each failed attempt (max 5 internet, max 3 SMS) |
| `lastAttemptAt` | Timestamp of most recent drain attempt |
| `smsStatus` | null / pending / submitted / launched / failed |
| `source` | 'sms' or null (indexed since v4) |
| `serverId` | Server-assigned ID after successful sync |

---

## 6. AI Domains

Three approved domains, all implemented as pure-JS offline modules:

| Domain | File(s) | Capabilities |
|---|---|---|
| AI Emergency Intelligence | `emergencyIntelligence.js`, `lexicon.js` | Incident text normalization, entity extraction, service classification, priority scoring (multilingual: English / Filipino / Bisaya) |
| AI Situational Analytics | `situationalAnalytics.js`, `kmeans.js`, `resourcePredictor.js` | Zone clustering, surge detection, risk tagging, evacuation capacity forecasting |
| AI Policy Intelligence | `policyKnowledgeBase.js`, `instructionKnowledgeBase.js` | Locally bundled policy knowledge base, source-backed answers |

Supporting modules: `erdiEngine.js` (ERDI delay calculations), `missionPlanner.js` (greedy mission sequencing), `responderIntelligence.js` + `responderKnowledgeBase.js` (responder briefings), `weatherService.js` (Open-Meteo integration).

---

## 7. Build Variants

| Command | Variant | Entry Point | Target |
|---|---|---|---|
| `npm run build` | web (default) | `main.jsx` | Admin PWA + Vercel deployment |
| `npm run build:victim` | victim | `main-victim.jsx` | Victim Android APK |
| `npm run build:responder` | responder | `main-responder.jsx` | Responder Android APK |
| `npm run build:app` | app | `main-app.jsx` | Combined app APK |

PWA (Workbox service worker) is enabled only on the default web build. Capacitor handles native APK asset bundling.

---

## 8. Legacy / XAMPP Reference Classification

Per roadmap §2.4 — every XAMPP/legacy reference audited and classified:

| Reference | Location | Classification |
|---|---|---|
| XAMPP host config, `localFetch()`, PHP fallback routing | `frontend/src/lib/api.js` | **Active dependency** — Android hotspot fallback for offline operation. Migration path: replace with Supabase Edge Functions once all offline-critical writes are covered. |
| `backend/` PHP API (router, auth, models) | `backend/` | **Active dependency** — used by Android builds for LAN/offline mode. Retire only after Supabase migration is complete. |
| `mesh_packet_id` field name in queue records | `db.js`, `offlineQueue.js`, `api.js` | **Historical naming** — the mesh network was removed; this field was repurposed as the client dedup UUID. The field name is preserved to avoid migrating existing IndexedDB records. |
| `mesh_event_log`, `mesh_state` store creation code | `db.js` v2 block | **Historical** — these stores are dropped in v3 upgrade. The upgrade code must remain for devices upgrading from schema v2. |
| `superadmin` role, `SuperAdminHome.jsx` | `router.jsx`, `SuperAdminHome.jsx` | **Legacy active** — DOST/provincial role; documented as pending reconciliation in roadmap §1.2. Do not expand. |
| `.bg-mesh` CSS class | `index.css` | **Unrelated** — a visual gradient class, not mesh networking. |
