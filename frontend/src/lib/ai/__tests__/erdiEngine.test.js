import { describe, it, expect } from 'vitest'
import { assessDelay, computeDelayStages, getBaselineFor, getWeatherFactor, getGeoTier, ERDI_RULES_VERSION } from '../erdiEngine'

const MIN = 60_000
const NOW = Date.now()

function minsAgo(n) {
  return new Date(NOW - n * MIN).toISOString()
}

const BASE_REPORT = {
  id: 'test-001',
  ai_priority_score: 75, // HIGH
  rescue_status: 'pending',
  created_at: minsAgo(8),
  barangay: 'Brgy. Centro',
  lat: 14.6,
  lng: 121.0,
}

describe('assessDelay — fixture 1: ON_TRACK', () => {
  const report = { ...BASE_REPORT, rescue_status: 'on_scene', ai_priority_score: 55 }
  const events = [
    { old_status: 'pending',      new_status: 'acknowledged', created_at: minsAgo(14) },
    { old_status: 'acknowledged', new_status: 'en_route',     created_at: minsAgo(10) },
    { old_status: 'en_route',     new_status: 'on_scene',     created_at: minsAgo(2) },
  ]
  const responder = { lat: 14.6, lng: 121.0, last_seen_at: new Date(NOW - 30_000).toISOString() }
  const weather = { riskLevel: 'LOW', rainfall: 0, windSpeed: 0 }

  it('returns ON_TRACK tier', () => {
    const r = assessDelay(report, events, responder, weather)
    expect(r.tier).toBe('ON_TRACK')
  })

  it('includes contract fields', () => {
    const r = assessDelay(report, events, responder, weather)
    expect(r.engineVersion).toBe(ERDI_RULES_VERSION)
    expect(r.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(r.inputRecordIds).toContain('test-001')
    expect(r.limitations).toBeInstanceOf(Array)
    expect(typeof r.requiresHumanReview).toBe('boolean')
  })

  it('staleDataWarning is false when responder GPS is fresh and events exist', () => {
    const r = assessDelay(report, events, responder, weather)
    // weather provided, events provided, GPS fresh → not stale
    expect(r.staleDataWarning).toBe(false)
  })
})

describe('assessDelay — fixture 2: CRITICAL_DELAY', () => {
  // Report created 90 minutes ago, still pending, CRITICAL priority
  const report = {
    ...BASE_REPORT,
    id: 'test-002',
    ai_priority_score: 90,
    rescue_status: 'pending',
    created_at: minsAgo(90),
  }
  const events = [] // no status events at all

  it('returns CRITICAL_DELAY or DELAYED tier', () => {
    const r = assessDelay(report, events, null, { riskLevel: 'HIGH', rainfall: 50, windSpeed: 60 })
    expect(['CRITICAL_DELAY', 'DELAYED']).toContain(r.tier)
  })

  it('requiresHumanReview is true when confidence is low (no events)', () => {
    const r = assessDelay(report, events, null, { riskLevel: 'LOW' })
    // No events → confidence = low → requiresHumanReview = true
    expect(r.requiresHumanReview).toBe(true)
  })

  it('limitations array is non-empty when data is stale', () => {
    const r = assessDelay(report, events, null, null)
    expect(r.limitations.length).toBeGreaterThan(0)
    expect(r.staleDataWarning).toBe(true)
  })
})

describe('assessDelay — fixture 3: stale_data limitations', () => {
  const report = { ...BASE_REPORT, id: 'test-003', rescue_status: 'en_route', created_at: minsAgo(20) }
  const events = [
    { old_status: 'pending',      new_status: 'acknowledged', created_at: minsAgo(18) },
    { old_status: 'acknowledged', new_status: 'en_route',     created_at: minsAgo(15) },
  ]
  const staleResponder = { lat: 14.6, lng: 121.0, last_seen_at: minsAgo(10) } // 10 min old → stale

  it('staleDataWarning true with stale GPS', () => {
    const r = assessDelay(report, events, staleResponder, { riskLevel: 'LOW' })
    expect(r.staleDataWarning).toBe(true)
    expect(r.limitations.length).toBeGreaterThan(0)
  })

  it('staleDataWarning true with null weather', () => {
    const r = assessDelay(report, events, null, null)
    expect(r.staleDataWarning).toBe(true)
  })
})

describe('getBaselineFor', () => {
  it('returns CRITICAL baseline for score >= 80', () => {
    const b = getBaselineFor(85)
    expect(b.ackMs).toBe(5 * MIN)
  })

  it('returns LOW baseline for score < 40', () => {
    const b = getBaselineFor(20)
    expect(b.ackMs).toBe(20 * MIN)
  })
})

describe('getWeatherFactor', () => {
  it('returns 1.6 for EXTREME', () => expect(getWeatherFactor('EXTREME')).toBe(1.60))
  it('returns 1.0 for LOW',     () => expect(getWeatherFactor('LOW')).toBe(1.00))
})

describe('getGeoTier', () => {
  it('returns remote for sitio', () => expect(getGeoTier('Sitio Mabato')).toBe('remote'))
  it('returns coastal for barangay with bay', () => expect(getGeoTier('Brgy Bay View')).toBe('coastal'))
  it('returns urban for Metro Manila coords', () => expect(getGeoTier('Centro', 14.6, 121.05)).toBe('urban'))
})
