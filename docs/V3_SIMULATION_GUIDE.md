# SurvAIve PH v3 — Disaster Simulation Guide

**Purpose:** Manual runbook for pilot rehearsal. Never dispatch real responders or send real SMS during a simulation.

---

## 1. Prerequisites

- Supabase project with `simulation` schema or a test municipality (e.g. `"Test Municipality"`)
- At least one admin account, one responder account, and one victim account
- Dev server running: `cd frontend && npm run dev`

## 2. Isolated test municipality

All seed records should use a municipality name that cannot match any real LGU:
```
municipality = 'SIMULATION_BARANGAY_TEST'
```

This prevents any real admin from seeing the records. After the simulation, delete all records with this municipality via:
```sql
DELETE FROM sos_reports    WHERE municipality = 'SIMULATION_BARANGAY_TEST';
DELETE FROM victims        WHERE municipality = 'SIMULATION_BARANGAY_TEST';
DELETE FROM activity_logs  WHERE details->>'municipality' = 'SIMULATION_BARANGAY_TEST';
```

---

## 3. Seed data

### 3.1 SOS reports (run in Supabase SQL editor)

```sql
-- 10 SOS reports across all agency types
INSERT INTO sos_reports (municipality, barangay, lat, lng, status, rescue_status, service_type, notes, ai_priority_score, is_verified, people_count, created_at)
VALUES
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Centro',    14.60, 121.00, 'trapped',   'pending',      ARRAY['mdrrmo'], 'Flash flood, 3 families stranded on rooftop',   85, true,  12, NOW() - INTERVAL '45 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Sitio Mabato',    14.58, 120.98, 'trapped',   'pending',      ARRAY['mdrrmo'], 'Landslide blocked road, 5 persons isolated',     80, true,   5, NOW() - INTERVAL '30 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Riverside', 14.61, 121.01, 'injured',   'acknowledged', ARRAY['hospital'], 'Elderly woman, possible fracture, cannot walk', 75, true,   1, NOW() - INTERVAL '20 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. San Juan',  14.62, 121.02, 'stranded',  'en_route',     ARRAY['bfp'],    'Structure fire, occupants evacuated nearby',      70, true,   4, NOW() - INTERVAL '15 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Isla',      14.56, 120.95, 'trapped',   'pending',      ARRAY['pcg'],    'Boat capsized, 2 fishermen in water',             90, false,  2, NOW() - INTERVAL '10 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Del Monte', 14.63, 121.03, 'missing',   'pending',      ARRAY['pnp'],    'Child (8yo) missing after flooding',              78, true,   1, NOW() - INTERVAL '25 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Silangan',  14.59, 121.00, 'stranded',  'pending',      ARRAY['mdrrmo'], 'Road submerged, 20 vehicles stuck',               65, false, 20, NOW() - INTERVAL '50 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Bagumbayan',14.64, 121.04, 'injured',   'on_scene',     ARRAY['hospital'], 'Accident, broken leg, responder on scene',       60, true,   2, NOW() - INTERVAL '40 minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Lumang',    14.55, 120.94, 'stranded',  'pending',      ARRAY['mdrrmo'], 'Power outage + flooding, 1 family with infant',   72, true,   3, NOW() - INTERVAL '5  minutes'),
  ('SIMULATION_BARANGAY_TEST', 'Brgy. Lawa',      14.65, 121.05, 'trapped',   'pending',      ARRAY['mdrrmo'], 'Structural collapse, 2 persons under debris',    95, true,   2, NOW() - INTERVAL '3  minutes');
```

### 3.2 Responders (unavailable scenario)

```sql
-- Mark all simulation responders off-duty to test queue overflow
UPDATE responders SET duty_status = 'off_duty'
WHERE scope_municipality = 'SIMULATION_BARANGAY_TEST';
```

### 3.3 Full evacuation center

```sql
-- Set an evacuation center to full capacity
UPDATE evacuation_centers
SET current_occupancy = capacity
WHERE municipality = 'SIMULATION_BARANGAY_TEST'
LIMIT 1;
```

---

## 4. Simulation checklist

**Before starting**
- [ ] All scenario records use `municipality = 'SIMULATION_BARANGAY_TEST'`
- [ ] No real SMS provider credentials loaded (set `SMS_API_KEY=DISABLED` in test `.env.local`)
- [ ] Responder devices are using test accounts, not personal accounts

**During simulation**
- [ ] Admin logs into CommandCenter — verify 10 SOS reports visible, filtered to test municipality
- [ ] Responder acknowledges SOS → en_route → on_scene → rescued (full lifecycle)
- [ ] Victim submits a new SOS while offline (disable WiFi) → reconnect → verify server received exactly one record
- [ ] Admin confirms evacuation check-in and check-out for 3 persons
- [ ] Admin opens SystemHealth page — verify all statuses green

**After simulation**
- [ ] Delete all test records (see SQL in Section 2)
- [ ] Confirm no test data appears in production AdminAnalytics
- [ ] Confirm no SMS was sent (check SMS provider dashboard)

---

## 5. Notes

- Do not share simulation screenshots in production comms channels — blurred test data can be mistaken for real incident reports.
- If a simulation SOS accidentally gets an SMS sent, contact the SMS provider immediately to prevent escalation.
