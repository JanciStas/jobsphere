import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  CV_PARSE_FAILURE_REASONS,
  cvParseErrorFromResponse,
  readCvParseFailureReason,
} from '../cv-parse-failure'

describe('cv-parse-failure', () => {
  it('reads only known reasons', () => {
    expect(readCvParseFailureReason({ reason: 'unreadable' })).toBe('unreadable')
    expect(readCvParseFailureReason({ reason: 'something' })).toBeNull()
    expect(readCvParseFailureReason(null)).toBeNull()
  })

  it('builds a translated error from an API response', async () => {
    const res = new Response(JSON.stringify({ reason: 'ai_failed' }), { status: 502 })
    const err = await cvParseErrorFromResponse(res, (r) => `t:${r}`, 'fallback')
    expect(err.message).toBe('t:ai_failed')
  })

  it('falls back when the body has no reason or is not JSON', async () => {
    const err = await cvParseErrorFromResponse(
      new Response('oops', { status: 500 }),
      () => 'x',
      'fb',
    )
    expect(err.message).toBe('fb')
  })

  it.each(['sk', 'cs', 'en', 'de', 'pl'])('%s.json has a message for every reason', (locale) => {
    const messages = JSON.parse(
      readFileSync(join(__dirname, '..', '..', '..', 'messages', `${locale}.json`), 'utf-8'),
    )
    for (const reason of CV_PARSE_FAILURE_REASONS) {
      expect(typeof messages.cvParseErrors?.[reason]).toBe('string')
      expect(messages.cvParseErrors[reason].length).toBeGreaterThan(20)
    }
  })
})
