# SurvAIve PH v3 — AI Specification

All AI modules run **fully offline** in the browser/app. No API calls are made.
Every output is deterministic given the same input.

---

## Intelligence contract

Every AI module that returns an assessment adds the following fields to its output.
These fields are **additive** — existing callers that do not read them are unaffected.

| Field | Type | Description |
|---|---|---|
| `generatedAt` | ISO 8601 string | When the assessment was produced |
| `engineVersion` | string | `{engineId}-{version}`, e.g. `erdi-rules-v1` |
| `inputRecordIds` | string[] | IDs of the records used as input |
| `limitations` | string[] | Human-readable notes about missing or stale inputs |
| `requiresHumanReview` | boolean | Whether a person must review before acting |
| `confidence` | `'high'` \| `'medium'` \| `'low'` \| number (0–1) | Confidence in the output |

The contract is defined in `frontend/src/lib/ai/aiContract.js`.

---

## Modules

### emergencyIntelligence.js — `emergency-intelligence-v1`

**Purpose:** Prefill the SOS report form from free-text victim input.

**Key exports:**
- `classifyIncident(text)` → `{ serviceTypes, primary, subtype, confidence, matchedTerms }`
- `extractEntities(text)` → `{ status, victimCount, ageGroup, vulnerabilities, conditions, landmarks, matchedTerms }`
- `suggestPriority(entities, options)` → `{ score, label, factors }`
- `buildStructuredSOS(text, options)` → SOS form prefill + contract fields

**`requiresHumanReview`:** Always `true`. SOS is safety-critical — victims must review and confirm all AI-prefilled fields before submission.

**`confidence`:** Float 0–1 derived from `classifyIncident`. A score of 0 means no service type was matched.

**`limitations`:** One entry per missing field (`service_type`, `people_count`, `landmark`). UI surfaces these as follow-up prompts.

**Supported languages:** English, Filipino/Tagalog, Bisaya/Cebuano.

---

### erdiEngine.js — `erdi-rules-v1`

**Purpose:** Assess whether the emergency response is on track, delayed, or critically delayed, using timing data from `sos_status_events`.

**Key export:**
- `assessDelay(report, events, responder, weatherRisk, agencyContext)` → assessment object

**Delay tiers:** `ON_TRACK` | `MINOR_DELAY` | `DELAYED` | `CRITICAL_DELAY`

**Baselines (Philippine MDRRMO targets):**

| Priority | Dispatch (pending→ack) | Mobilise (ack→en_route) | Travel (en_route→on_scene) |
|---|---|---|---|
| CRITICAL (≥80) | 5 min | 10 min | 25 min |
| HIGH (≥60) | 10 min | 20 min | 40 min |
| MODERATE (≥40) | 15 min | 30 min | 60 min |
| LOW (<40) | 20 min | 45 min | 90 min |

Baselines are multiplied by weather factor (up to ×1.6 for EXTREME) and geo factor (up to ×1.5 for remote).

**`requiresHumanReview`:** `true` when `confidence === 'low'` (no status events or stale GPS).

**`staleDataWarning`:** `true` when GPS is stale, no events exist, or weather data is null.

**Confidence:**
- `high` — fresh GPS + events present + weather data
- `medium` — missing GPS only
- `low` — no events, or GPS stale > 5 min

**Reassessment triggers:** `rescue_status_change`, `responder_gps_update`, `weather_update`, or every 5 minutes.

---

### responderIntelligence.js — `responder-intelligence-v1`

**Purpose:** Summarise an SOS record for the responding officer's briefing panel.

**Key export:**
- `summarizeSOS(sos, responder)` → summary object + contract fields

**`requiresHumanReview`:** `true` when `missingInfo.length > 0` (location, victim count, or service type unconfirmed).

**`confidence`:** `1.0` (all info present) | `0.6` (1 missing field) | `0.3` (2+ missing fields).

---

## Test coverage

Regression tests live in `frontend/src/lib/ai/__tests__/`. Run with:

```
cd frontend && npm test
```

| Test file | Fixtures |
|---|---|
| `emergencyIntelligence.test.js` | English flood, Tagalog fire, Bisaya cardiac, empty string, gibberish |
| `erdiEngine.test.js` | ON_TRACK, CRITICAL_DELAY, stale_data |
| `suggestPriority.test.js` | 0 factors, max factors (capped at 99), child vs senior, verified vs unverified, evidence linking |

---

## Limitations

- **No real-time learning.** Rules are hand-crafted; retrain by editing `lexicon.js` and bumping the engine version.
- **Language coverage is partial.** Tagalog and Bisaya lexicons cover common emergency vocabulary but will miss dialect variants and code-switching.
- **GPS accuracy depends on the device.** Responder ETA estimates degrade when GPS is unavailable or stale.
- **Weather data is externally sourced.** If `weatherRisk` is null, the weather factor defaults to 1.0 and `staleDataWarning` is set.
- **No machine learning.** All confidence values are heuristic, not model-based.
