import { describe, it, expect, vi } from 'vitest'

// Mock api.js to avoid loading Supabase in a Node test environment.
// calcPriorityScore is a pure function — we inline the same logic so the
// test exercises the full emergencyIntelligence module without network deps.
vi.mock('../../api', () => ({
  calcPriorityScore(body) {
    let score = 50
    const s = (body.status ?? '').toLowerCase()
    if      (s === 'trapped')  score += 30
    else if (s === 'injured')  score += 20
    else if (s === 'missing')  score += 15
    else if (s === 'stranded') score += 10

    const n = Number(body.people_count) || 1
    if      (n >= 10) score += 25
    else if (n >= 5)  score += 15
    else if (n >= 2)  score += 5

    const age = body.victim_age_group ?? 'adult'
    if      (age === 'senior') score += 20
    else if (age === 'child')  score += 15

    const conds = typeof body.special_conditions === 'string'
      ? body.special_conditions.split(',').filter(Boolean)
      : []
    if (conds.includes('medical_emergency'))   score += 20
    if (conds.includes('fire'))                score += 15
    if (conds.includes('structural_collapse')) score += 10
    if (conds.includes('flooding'))            score += 10
    if (conds.includes('needs_evacuation'))    score += 15

    if (!body.is_verified) score -= 10
    return Math.min(score, 99)
  },
}))

import { buildStructuredSOS, classifyIncident, extractEntities, suggestPriority } from '../emergencyIntelligence'

describe('classifyIncident', () => {
  it('detects flood (English)', () => {
    const r = classifyIncident('We are trapped due to flooding near our house')
    expect(r.serviceTypes).toContain('mdrrmo')
    expect(r.confidence).toBeGreaterThan(0)
  })

  it('detects fire (Tagalog)', () => {
    const r = classifyIncident('Sunog po dito sa aming bahay, 3 katao nandito')
    expect(r.serviceTypes).toContain('bfp')
  })

  it('detects medical emergency (Bisaya)', () => {
    const r = classifyIncident('Atake sa kasingkasing ang akong lolo, nagkinahanglan og tabang')
    expect(r.serviceTypes).toContain('hospital')
  })

  it('returns empty serviceTypes for empty string', () => {
    const r = classifyIncident('')
    expect(r.serviceTypes).toHaveLength(0)
    expect(r.confidence).toBe(0)
  })

  it('returns empty serviceTypes for gibberish', () => {
    const r = classifyIncident('xqzjbk lmwpf vtrdq')
    expect(r.serviceTypes).toHaveLength(0)
  })
})

describe('extractEntities', () => {
  it('extracts victim count from English digit', () => {
    const r = extractEntities('5 people are stranded')
    expect(r.victimCount).toBe(5)
    expect(r.status).toBe('stranded')
  })

  it('extracts trapped status from Tagalog', () => {
    const r = extractEntities('nakulong po kami sa loob ng bahay')
    // nakulong/nakulong → trapped variant
    expect(r.status).toBeTruthy()
  })

  it('extracts child vulnerability', () => {
    const r = extractEntities('there is a child trapped in the car')
    expect(r.ageGroup).toBe('child')
  })
})

describe('buildStructuredSOS', () => {
  it('fixture 1 — English flood report returns required shape', () => {
    const r = buildStructuredSOS('We are trapped due to flooding, 3 people including an elderly person')
    expect(r.form).toBeDefined()
    expect(r.priority).toBeDefined()
    expect(r.classification).toBeDefined()
    expect(r.entities).toBeDefined()
    expect(r.missingFields).toBeInstanceOf(Array)
    // Contract fields
    expect(r.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(r.engineVersion).toBe('emergency-intelligence-v1')
    expect(r.requiresHumanReview).toBe(true)
    expect(r.limitations).toBeInstanceOf(Array)
    expect(typeof r.confidence).toBe('number')
  })

  it('fixture 2 — Tagalog fire report classifies bfp', () => {
    const r = buildStructuredSOS('Sunog po sa aming kalye, 2 pamilya ang apektado')
    expect(r.classification.serviceTypes).toContain('bfp')
    expect(r.requiresHumanReview).toBe(true)
  })

  it('fixture 3 — Bisaya medical report sets requiresHumanReview', () => {
    const r = buildStructuredSOS('Nag-atake sa puso ang akong amahan, 1 ka tawo ang nanginahanglan og tabang')
    expect(r.requiresHumanReview).toBe(true)
    expect(r.engineVersion).toBe('emergency-intelligence-v1')
  })

  it('fixture 4 — empty string has limitations and low confidence', () => {
    const r = buildStructuredSOS('')
    expect(r.limitations.length).toBeGreaterThan(0)
    expect(r.confidence).toBe(0)
    expect(r.requiresHumanReview).toBe(true)
  })

  it('fixture 5 — gibberish produces limitations for all missing fields', () => {
    const r = buildStructuredSOS('xqzjbk lmwpf vtrdq')
    expect(r.missingFields.length).toBeGreaterThanOrEqual(2)
    expect(r.limitations).toEqual(r.missingFields.map(f => f.prompt))
  })
})

describe('suggestPriority', () => {
  it('gives HIGH or CRITICAL for trapped status', () => {
    const entities = { status: 'trapped', victimCount: 5, ageGroup: 'adult', conditions: [], matchedTerms: [] }
    const r = suggestPriority(entities)
    expect(['HIGH', 'CRITICAL']).toContain(r.label)
    expect(r.score).toBeGreaterThanOrEqual(60)
  })

  it('gives lower score for stranded 1 adult no conditions', () => {
    const entities = { status: 'stranded', victimCount: 1, ageGroup: 'adult', conditions: [], matchedTerms: [] }
    const r = suggestPriority(entities)
    expect(r.score).toBeLessThan(90)
  })
})
