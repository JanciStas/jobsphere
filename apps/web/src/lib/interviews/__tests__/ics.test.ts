import { describe, it, expect } from 'vitest'
import {
  buildInterviewIcs,
  escapeIcsText,
  foldLine,
  formatIcsDate,
  interviewSequence,
  safeHttpUrl,
} from '../ics'

const base = {
  id: 'int-1',
  start: new Date('2026-12-18T09:00:00.000Z'),
  durationMin: 45,
  summary: 'Pohovor: Backend vývojár – Acme',
  stamp: new Date('2026-12-17T08:00:00.000Z'),
}

function unfold(ics: string): string[] {
  return ics.replace(/\r\n /g, '').split('\r\n')
}

describe('ics helpers', () => {
  it('formats UTC basic date-time', () => {
    expect(formatIcsDate(new Date('2026-03-29T01:30:05.123Z'))).toBe('20260329T013005Z')
  })

  it('escapes TEXT values', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne')
  })

  it('folds at 75 octets without splitting multibyte characters', () => {
    const line = 'SUMMARY:' + 'ž'.repeat(100)
    const folded = foldLine(line)
    const physical = folded.split('\r\n')
    expect(physical.length).toBeGreaterThan(1)
    for (const p of physical) {
      expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75)
    }
    expect(physical.slice(1).every((p) => p.startsWith(' '))).toBe(true)
    expect(folded.replace(/\r\n /g, '')).toBe(line)
  })

  it('leaves short lines alone', () => {
    expect(foldLine('VERSION:2.0')).toBe('VERSION:2.0')
  })

  it('accepts only http(s) URLs', () => {
    expect(safeHttpUrl('https://meet.example.com/x')).toBe('https://meet.example.com/x')
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl('not a url')).toBeNull()
    expect(safeHttpUrl(null)).toBeNull()
  })

  it('derives a growing sequence', () => {
    const c = new Date('2026-01-01T00:00:00Z')
    expect(interviewSequence(c, c)).toBe(0)
    expect(interviewSequence(c, new Date('2026-01-01T00:01:00Z'))).toBe(60)
  })
})

describe('buildInterviewIcs', () => {
  it('produces a REQUEST VEVENT with UTC start/end and CRLF endings', () => {
    const ics = buildInterviewIcs(
      {
        ...base,
        location: 'Hlavná 1, Bratislava',
        description: 'Line 1\nLine 2',
        organizer: { name: 'Acme', email: 'noreply@jobsphere.eu' },
        attendee: { name: 'Ján Novák', email: 'jan@example.com' },
      },
      'REQUEST',
    )
    expect(ics.endsWith('\r\n')).toBe(true)
    expect(ics.split('\r\n').every((l) => !l.includes('\n'))).toBe(true)
    const lines = unfold(ics)
    expect(lines).toContain('METHOD:REQUEST')
    expect(lines).toContain('UID:interview-int-1@jobsphere.eu')
    expect(lines).toContain('DTSTAMP:20261217T080000Z')
    expect(lines).toContain('DTSTART:20261218T090000Z')
    expect(lines).toContain('DTEND:20261218T094500Z')
    expect(lines).toContain('LOCATION:Hlavná 1\\, Bratislava')
    expect(lines).toContain('DESCRIPTION:Line 1\\nLine 2')
    expect(lines).toContain('STATUS:CONFIRMED')
    expect(lines.some((l) => l.startsWith('ORGANIZER;CN="Acme":mailto:noreply@jobsphere.eu'))).toBe(
      true,
    )
    expect(lines.some((l) => l.startsWith('ATTENDEE;CN="Ján Novák"'))).toBe(true)
  })

  it('defaults to 60 minutes and uses the meeting URL as location for video', () => {
    const lines = unfold(
      buildInterviewIcs(
        { ...base, durationMin: null, url: 'https://meet.example.com/abc' },
        'PUBLISH',
      ),
    )
    expect(lines).toContain('DTEND:20261218T100000Z')
    expect(lines).toContain('URL:https://meet.example.com/abc')
    expect(lines).toContain('LOCATION:https://meet.example.com/abc')
    expect(lines).toContain('METHOD:PUBLISH')
  })

  it('never emits attendees in PUBLISH and drops unsafe URLs', () => {
    const lines = unfold(
      buildInterviewIcs(
        { ...base, url: 'javascript:alert(1)', attendee: { email: 'x@example.com' } },
        'PUBLISH',
      ),
    )
    expect(lines.some((l) => l.startsWith('ATTENDEE'))).toBe(false)
    expect(lines.some((l) => l.startsWith('URL'))).toBe(false)
  })

  it('cannot be broken by CR/LF injection in values', () => {
    const ics = buildInterviewIcs(
      {
        ...base,
        summary: 'X\r\nATTENDEE:mailto:evil@example.com',
        organizer: { name: 'A"\r\nB', email: 'a@b.c\r\nX:1' },
      },
      'REQUEST',
    )
    const lines = unfold(ics)
    expect(lines.filter((l) => l.startsWith('ATTENDEE'))).toHaveLength(0)
    expect(lines.some((l) => l.startsWith('X:1'))).toBe(false)
  })

  it('produces a CANCEL variant without alarm', () => {
    const lines = unfold(buildInterviewIcs({ ...base, sequence: 5 }, 'CANCEL'))
    expect(lines).toContain('METHOD:CANCEL')
    expect(lines).toContain('STATUS:CANCELLED')
    expect(lines).toContain('SEQUENCE:5')
    expect(lines).not.toContain('BEGIN:VALARM')
  })
})
