import { describe, it, expect } from 'vitest'
import {
  digestPreferenceSchema,
  linkifySegments,
  makeSnippet,
  messageBodySchema,
  parseSystemPayload,
  serializeInterviewResponse,
} from '../constants'

describe('message body validation', () => {
  it('trims and accepts 1–5000 characters', () => {
    expect(messageBodySchema.parse('  ahoj \n')).toBe('ahoj')
    expect(messageBodySchema.safeParse('x'.repeat(5000)).success).toBe(true)
  })

  it('rejects empty, whitespace-only, too long and non-string bodies', () => {
    expect(messageBodySchema.safeParse('').success).toBe(false)
    expect(messageBodySchema.safeParse('   \n\t ').success).toBe(false)
    expect(messageBodySchema.safeParse('x'.repeat(5001)).success).toBe(false)
    expect(messageBodySchema.safeParse(42).success).toBe(false)
  })

  it('length is checked after trimming', () => {
    expect(messageBodySchema.safeParse(`  ${'x'.repeat(5000)}  `).success).toBe(true)
  })

  it('keeps HTML as raw text (escaping happens on render)', () => {
    expect(messageBodySchema.parse('<script>alert(1)</script>')).toBe('<script>alert(1)</script>')
  })
})

describe('digest preference', () => {
  it.each([0, 15, 30, 60, 180])('accepts %i', (n) => {
    expect(digestPreferenceSchema.safeParse({ messageDigestMinutes: n }).success).toBe(true)
  })
  it.each([5, -1, 31, 1.5, '30'])('rejects %s', (n) => {
    expect(digestPreferenceSchema.safeParse({ messageDigestMinutes: n }).success).toBe(false)
  })
})

describe('linkifySegments', () => {
  it('links http(s) URLs and keeps the rest as text', () => {
    expect(linkifySegments('Pozri https://example.com/a?b=1 a http://x.sk.')).toEqual([
      { type: 'text', value: 'Pozri ' },
      { type: 'link', value: 'https://example.com/a?b=1' },
      { type: 'text', value: ' a ' },
      { type: 'link', value: 'http://x.sk' },
      { type: 'text', value: '.' },
    ])
  })

  it('never links other schemes', () => {
    const segments = linkifySegments('javascript:alert(1) data:text/html,x ftp://a.b')
    expect(segments.every((s) => s.type === 'text')).toBe(true)
  })

  it('does not swallow quotes or angle brackets into the URL', () => {
    const segments = linkifySegments('<a href="https://evil.example">x</a>')
    const link = segments.find((s) => s.type === 'link')
    expect(link?.value).toBe('https://evil.example')
  })

  it('plain text yields one text segment', () => {
    expect(linkifySegments('ahoj')).toEqual([{ type: 'text', value: 'ahoj' }])
  })
})

describe('snippets and system payloads', () => {
  it('collapses whitespace and cuts at 200 characters', () => {
    expect(makeSnippet('a\n\n b')).toBe('a b')
    const long = makeSnippet('x'.repeat(500))
    expect(long.length).toBe(200)
    expect(long.endsWith('…')).toBe(true)
  })

  it('round-trips an interview response', () => {
    expect(parseSystemPayload(serializeInterviewResponse('RESCHEDULE', 'po 14:00'))).toEqual({
      event: 'INTERVIEW_RESPONSE',
      action: 'RESCHEDULE',
      note: 'po 14:00',
    })
    expect(parseSystemPayload('not json')).toBeNull()
    expect(parseSystemPayload('{"event":"INTERVIEW_RESPONSE","action":"DROP"}')).toBeNull()
  })
})
