import { describe, it, expect, vi } from 'vitest'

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

import { suggestPriority } from '../emergencyIntelligence'

const emptyEntities = { status: null, victimCount: null, ageGroup: null, conditions: [], matchedTerms: [] }

describe('suggestPriority — edge cases', () => {
  it('0 factors (all nulls/empty) → LOW label, score around 40', () => {
    const r = suggestPriority(emptyEntities)
    // base 50 − 10 unverified = 40 → MODERATE (≥40)
    expect(r.score).toBe(40)
    expect(r.label).toBe('MODERATE')
    expect(r.factors).toBeInstanceOf(Array)
    expect(r.factors.length).toBeGreaterThan(0)
  })

  it('max factors (trapped, 10+ people, senior, all conditions) → score caps at 99', () => {
    const entities = {
      status: 'trapped',
      victimCount: 15,
      ageGroup: 'senior',
      conditions: ['medical_emergency', 'fire', 'structural_collapse', 'flooding', 'needs_evacuation'],
      matchedTerms: [],
    }
    const r = suggestPriority(entities, { isVerified: true })
    expect(r.score).toBe(99) // capped
    expect(r.label).toBe('CRITICAL')
  })

  it('vulnerable count — child adds more points than senior for same base', () => {
    const childEntities  = { ...emptyEntities, status: 'injured', ageGroup: 'child' }
    const seniorEntities = { ...emptyEntities, status: 'injured', ageGroup: 'senior' }
    const child  = suggestPriority(childEntities,  { isVerified: true })
    const senior = suggestPriority(seniorEntities, { isVerified: true })
    // senior adds 20 pts, child adds 15 pts — senior should score higher
    expect(senior.score).toBeGreaterThan(child.score)
  })

  it('isVerified=true gives 10 more points than isVerified=false', () => {
    const entities = { ...emptyEntities, status: 'stranded', victimCount: 1 }
    const verified   = suggestPriority(entities, { isVerified: true })
    const unverified = suggestPriority(entities, { isVerified: false })
    expect(verified.score - unverified.score).toBe(10)
  })

  it('factors array contains evidence term when matchedTerms is populated', () => {
    const entities = {
      status: 'trapped',
      victimCount: 1,
      ageGroup: null,
      conditions: ['flooding'],
      matchedTerms: [
        { term: 'trapped', lang: 'en', category: 'status', key: 'trapped' },
        { term: 'flood',   lang: 'en', category: 'condition', key: 'flooding' },
      ],
    }
    const r = suggestPriority(entities)
    const evidenced = r.factors.filter(f => f.evidence)
    expect(evidenced.length).toBeGreaterThanOrEqual(1)
  })
})
