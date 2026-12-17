import { describe, it, expect } from 'vitest'
import {
  getInterviewPhase,
  startsIn,
  mapsSearchUrl,
  safeMeetingUrl,
  telHref,
  DEFAULT_INTERVIEW_DURATION_MIN,
  JOIN_WINDOW_MIN,
} from '../phase'

const start = new Date('2026-12-17T10:00:00.000Z')
const at = (minutesFromStart: number) => new Date(start.getTime() + minutesFromStart * 60_000)

describe('getInterviewPhase', () => {
  it('is "upcoming" more than 15 minutes before the start', () => {
    expect(getInterviewPhase(at(-16), start, 30)).toBe('upcoming')
    expect(getInterviewPhase(at(-60 * 24), start, 30)).toBe('upcoming')
  })

  it('is "soon" from 15 minutes before the start', () => {
    expect(JOIN_WINDOW_MIN).toBe(15)
    expect(getInterviewPhase(at(-15), start, 30)).toBe('soon')
    expect(getInterviewPhase(at(-1), start, 30)).toBe('soon')
  })

  it('is "live" from the start until the end', () => {
    expect(getInterviewPhase(at(0), start, 30)).toBe('live')
    expect(getInterviewPhase(at(29), start, 30)).toBe('live')
  })

  it('is "ended" at and after scheduledAt + duration', () => {
    expect(getInterviewPhase(at(30), start, 30)).toBe('ended')
    expect(getInterviewPhase(at(500), start, 30)).toBe('ended')
  })

  it('defaults the duration to 60 minutes', () => {
    expect(DEFAULT_INTERVIEW_DURATION_MIN).toBe(60)
    expect(getInterviewPhase(at(59), start, null)).toBe('live')
    expect(getInterviewPhase(at(60), start, undefined)).toBe('ended')
    expect(getInterviewPhase(at(59), start, 0)).toBe('live')
  })

  it('accepts ISO strings', () => {
    expect(getInterviewPhase(at(-5).toISOString(), start.toISOString(), 30)).toBe('soon')
  })
})

describe('startsIn', () => {
  it('uses minutes under an hour (rounded up)', () => {
    expect(startsIn(at(-14.2), start)).toEqual({ unit: 'minute', value: 15 })
    expect(startsIn(at(-59), start)).toEqual({ unit: 'minute', value: 59 })
  })
  it('uses hours under a day', () => {
    expect(startsIn(at(-60), start)).toEqual({ unit: 'hour', value: 1 })
    expect(startsIn(at(-150), start)).toEqual({ unit: 'hour', value: 2 })
  })
  it('uses days beyond', () => {
    expect(startsIn(at(-60 * 24 * 3), start)).toEqual({ unit: 'day', value: 3 })
  })
  it('is null once started', () => {
    expect(startsIn(at(0), start)).toBeNull()
  })
})

describe('link helpers', () => {
  it('builds a Google Maps search link with an encoded address', () => {
    expect(mapsSearchUrl('Hlavná 1, Košice & spol')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Hlavn%C3%A1%201%2C%20Ko%C5%A1ice%20%26%20spol',
    )
    expect(mapsSearchUrl('   ')).toBeNull()
    expect(mapsSearchUrl(null)).toBeNull()
  })

  it('only lets http(s) meeting URLs through', () => {
    expect(safeMeetingUrl('https://meet.google.com/abc-defg-hij')).toBe(
      'https://meet.google.com/abc-defg-hij',
    )
    expect(safeMeetingUrl('javascript:alert(1)')).toBeNull()
    expect(safeMeetingUrl('data:text/html,x')).toBeNull()
    expect(safeMeetingUrl('not a url')).toBeNull()
    expect(safeMeetingUrl('')).toBeNull()
    expect(safeMeetingUrl(null)).toBeNull()
  })

  it('builds a tel: link from a phone number', () => {
    expect(telHref('+421 905 123 456')).toBe('tel:+421905123456')
    expect(telHref('(0905) 123-456')).toBe('tel:0905123456')
    expect(telHref('n/a')).toBeNull()
    expect(telHref(null)).toBeNull()
  })
})
