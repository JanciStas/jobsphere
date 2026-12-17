import { describe, expect, it } from 'vitest'
import { jobLocationOr } from '../job-location'

describe('jobLocationOr', () => {
  it('returns undefined without a location', () => {
    expect(jobLocationOr(undefined)).toBeUndefined()
    expect(jobLocationOr('  ')).toBeUndefined()
  })

  it('matches a whole kraj for a region code', () => {
    expect(jobLocationOr('KE')).toEqual([
      { region: { equals: 'KE', mode: 'insensitive' } },
      { region: { startsWith: 'Košic', mode: 'insensitive' } },
      { city: { startsWith: 'Košic', mode: 'insensitive' } },
    ])
  })

  it('uses the capital for Banskobystrický kraj', () => {
    expect(jobLocationOr('BB')).toContainEqual({
      city: { startsWith: 'Banská Bystrica', mode: 'insensitive' },
    })
  })

  it('keeps free-text search for anything else (lower-case "ba" is not a code)', () => {
    expect(jobLocationOr('ba')).toEqual([
      { city: { contains: 'ba', mode: 'insensitive' } },
      { region: { contains: 'ba', mode: 'insensitive' } },
    ])
  })
})
