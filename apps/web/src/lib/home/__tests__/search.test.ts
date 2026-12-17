import { describe, it, expect } from 'vitest'
import {
  ANYWHERE,
  REMOTE,
  SK_REGIONS,
  buildJobSearchUrl,
  formatPostedAgo,
  formatSalaryRange,
  isRenderableLogo,
} from '../search'

describe('buildJobSearchUrl', () => {
  it('links to the plain listing when nothing is filled in', () => {
    expect(buildJobSearchUrl('sk', {})).toBe('/sk/jobs')
    expect(buildJobSearchUrl('sk', { keyword: '   ', location: ANYWHERE })).toBe('/sk/jobs')
  })

  it('passes the trimmed keyword as `search`', () => {
    expect(buildJobSearchUrl('en', { keyword: '  Java developer ' })).toBe(
      '/en/jobs?search=Java+developer',
    )
  })

  it('maps a region to its `location` stem (matches city and "… kraj")', () => {
    expect(buildJobSearchUrl('sk', { location: 'KE' })).toBe(
      `/sk/jobs?location=${encodeURIComponent('Košic')}`,
    )
    expect(buildJobSearchUrl('sk', { keyword: 'skladník', location: 'BA' })).toBe(
      `/sk/jobs?search=skladn%C3%ADk&location=Bratislav`,
    )
  })

  it('maps "remote" to workMode=REMOTE, never to a location', () => {
    expect(buildJobSearchUrl('de', { location: REMOTE })).toBe('/de/jobs?workMode=REMOTE')
  })

  it('accepts only the listing’s work modes and job types', () => {
    expect(buildJobSearchUrl('sk', { workMode: 'HYBRID', jobType: 'PART_TIME' })).toBe(
      '/sk/jobs?workMode=HYBRID&jobType=PART_TIME',
    )
    expect(buildJobSearchUrl('sk', { workMode: 'MOON' as never, jobType: 'X' as never })).toBe(
      '/sk/jobs',
    )
  })

  it('ignores an unknown location value and caps the keyword length', () => {
    expect(buildJobSearchUrl('sk', { location: 'https://evil.example' })).toBe('/sk/jobs')
    const url = buildJobSearchUrl('sk', { keyword: 'a'.repeat(500) })
    expect(new URL(url, 'http://x').searchParams.get('search')).toHaveLength(100)
  })

  it('falls back to the default locale for an unknown locale segment', () => {
    expect(buildJobSearchUrl('../admin', {})).toBe('/sk/jobs')
  })

  it('defines all eight Slovak regions with a unique stem', () => {
    expect(SK_REGIONS).toHaveLength(8)
    expect(new Set(SK_REGIONS.map((r) => r.stem)).size).toBe(8)
  })
})

describe('formatSalaryRange', () => {
  const labels = { from: 'od {amount}', upTo: 'do {amount}' }
  const norm = (s: string | null) => s?.replace(/\s/g, ' ')

  it('returns null without any salary', () => {
    expect(formatSalaryRange(null, null, 'EUR', 'sk', labels)).toBeNull()
    expect(formatSalaryRange(0, 0, 'EUR', 'sk', labels)).toBeNull()
  })

  it('formats a range, a lower bound and an upper bound', () => {
    expect(norm(formatSalaryRange(1500, 2500, 'EUR', 'sk', labels))).toBe('1 500 – 2 500 €')
    expect(norm(formatSalaryRange(1500, null, 'EUR', 'sk', labels))).toBe('od 1 500 €')
    expect(norm(formatSalaryRange(null, 3000, 'EUR', 'sk', labels))).toBe('do 3 000 €')
  })

  it('shows a single amount when min equals max and survives a bad currency code', () => {
    expect(norm(formatSalaryRange(2000, 2000, 'EUR', 'sk', labels))).toBe('2 000 €')
    expect(formatSalaryRange(2000, null, 'not-a-currency', 'en', labels)).toContain('2,000')
  })
})

describe('formatPostedAgo', () => {
  const now = new Date('2026-12-17T12:00:00Z')

  it('uses relative days, with today/yesterday wording', () => {
    expect(formatPostedAgo('2026-12-17T08:00:00Z', 'en', now)).toBe('today')
    expect(formatPostedAgo('2026-12-16T08:00:00Z', 'en', now)).toBe('yesterday')
    expect(formatPostedAgo('2026-12-12T12:00:00Z', 'en', now)).toBe('5 days ago')
  })

  it('switches to months for old posts and returns null for invalid dates', () => {
    expect(formatPostedAgo('2026-09-17T12:00:00Z', 'en', now)).toBe('3 months ago')
    expect(formatPostedAgo('garbage', 'en', now)).toBeNull()
    expect(formatPostedAgo(null, 'en', now)).toBeNull()
  })

  it('never shows a future date for clock skew', () => {
    expect(formatPostedAgo('2026-12-18T12:00:00Z', 'en', now)).toBe('today')
  })
})

describe('isRenderableLogo', () => {
  it('accepts local paths and the whitelisted next/image hosts', () => {
    expect(isRenderableLogo('/uploads/logo.png')).toBe(true)
    expect(isRenderableLogo('https://abc.public.blob.vercel-storage.com/l.png')).toBe(true)
    expect(isRenderableLogo('https://jobsphere.com/logo.svg')).toBe(true)
  })

  it('rejects hosts next/image would refuse and unsafe values', () => {
    expect(isRenderableLogo(null)).toBe(false)
    expect(isRenderableLogo('')).toBe(false)
    expect(isRenderableLogo('//evil.example/x.png')).toBe(false)
    expect(isRenderableLogo('https://evil.example/x.png')).toBe(false)
    expect(isRenderableLogo('http://abc.public.blob.vercel-storage.com/l.png')).toBe(false)
    expect(isRenderableLogo('javascript:alert(1)')).toBe(false)
  })
})
