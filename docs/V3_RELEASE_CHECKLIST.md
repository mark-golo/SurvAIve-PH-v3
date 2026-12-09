# SurvAIve PH v3 — Release Checklist

Complete every item before pilot deployment. Items marked ⚠️ are blockers.

---

## Security

- [ ] ⚠️ No `VITE_` prefixed API keys in `.env` files committed to the repository
- [ ] ⚠️ Supabase RLS enabled on all tables (`sos_reports`, `victims`, `evacuation_center_checkins`, `evacuation_center_checkouts`, `response_agencies`)
- [ ] ⚠️ CORS restricted to known origins (`localhost:5173`, `localhost`, production domain) in PHP backend
- [ ] ⚠️ `activity_logs` RLS restricts admin view to own municipality
- [ ] PHP backend validates rescue_status transition server-side (returns 422 for invalid transitions)

## SOS Workflow

- [ ] ⚠️ Submit SOS online → confirm one record in Supabase
- [ ] ⚠️ Submit SOS offline → reconnect → confirm one record (no duplicates)
- [ ] ⚠️ Submit SOS → simulate 400 response → confirm record is marked permanent error, not retried
- [ ] ⚠️ Full status lifecycle: `pending → acknowledged → en_route → on_scene → rescued`
- [ ] Responder cannot skip statuses (e.g. `pending → rescued` is blocked client-side and server-side)
- [ ] Cannot Reach transition works from `en_route` and `on_scene`
- [ ] SMS SOS (from Philippine-format phone number) creates a record with `source_channel = 'sms'`

## Incident Lifecycle

- [ ] ⚠️ Admin can confirm SOS (set `confirmed_by_name`)
- [ ] ⚠️ Admin can dismiss and flag SOS reports
- [ ] Admin can view victim audit trail in Audit Logs
- [ ] After-action reports in Emergency Ops Reports are correct for the simulated incident

## Evacuation Management

- [ ] QR scan check-in works on Android
- [ ] Duplicate check-in (same QR within 5 seconds) is blocked
- [ ] Check-out decrements occupancy correctly
- [ ] Full evacuation center shows as full in admin view

## AI Quality

- [ ] `buildStructuredSOS` output includes `requiresHumanReview: true`
- [ ] ERDI panel shows limitations text when GPS is stale
- [ ] AI test suite passes: `cd frontend && npm test` → 35/35 tests green

## Android / Mobile

- [ ] ⚠️ GPS permission flow works (request → granted → denied gracefully)
- [ ] Safe area insets visible on notch/punch-hole devices
- [ ] Offline mode: SOS queued in IndexedDB when no network
- [ ] App resumes from Doze mode and syncs pending SOS

## UI / Accessibility

- [ ] Light theme and dark theme render correctly on all portal types (admin, responder, victim)
- [ ] All action buttons are ≥ 44×44 px touch target
- [ ] TopBar back button has `aria-label="Go back"`
- [ ] `prefers-reduced-motion` suppresses animations globally
- [ ] No visible console errors in production build

## Performance

- [ ] Lighthouse Performance ≥ 80 on mobile throttle
- [ ] Lighthouse Accessibility ≥ 90
- [ ] Main JS bundle ≤ 300 KB gzipped
- [ ] SituationalAwareness, AdminAnalytics, ResponderAssistant load lazily (only on route visit)

## Data & Operations

- [ ] ⚠️ Supabase backup schedule is confirmed with project owner
- [ ] Admin can view SystemHealth page and all statuses are green before pilot
- [ ] AuditLogs pagination works (25 records per page, Prev/Next controls visible when > 25 records)
- [ ] VictimTable pagination works (25 records per page)

## Sign-off

| Role | Name | Date | Signed |
|---|---|---|---|
| Developer | | | [ ] |
| Project Lead / Capstone Advisor | | | [ ] |
| Pilot Municipality Coordinator | | | [ ] |
