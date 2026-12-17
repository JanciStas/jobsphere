/**
 * CV extraction tests — providers are mocked (no real API calls).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CZ_CV, EN_CV, MESSY_CV, SCANNED_CV, SK_CV } from './fixtures/cv-texts'

const { openRouterCreate, anthropicCreate, anthropicCtor } = vi.hoisted(() => ({
  openRouterCreate: vi.fn(),
  anthropicCreate: vi.fn(),
  anthropicCtor: vi.fn(),
}))

vi.mock('openai', () => ({
  default: class {
    chat = { completions: { create: openRouterCreate } }
  },
}))

vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create: anthropicCreate }
    constructor(opts: unknown) {
      anthropicCtor(opts)
    }
  },
}))

import {
  parseCvText,
  extractCvFromText,
  truncateCvText,
  isReadableCvText,
  MAX_CV_TEXT_CHARS,
} from '../src/cv-parser'
import { extractJsonObject, normalizeCvDate, coerceExtractedCv } from '../src/cv-schema'
import { DEFAULT_ANTHROPIC_CV_MODEL, DEFAULT_OPENROUTER_CV_MODEL } from '../src/models'
import { CVParseException } from '../src/cv-errors'

const openRouterReply = (content: string | null) => ({ choices: [{ message: { content } }] })
const anthropicReply = (text: string, stop_reason = 'end_turn') => ({
  content: [
    { type: 'thinking', thinking: '' },
    { type: 'text', text },
  ],
  stop_reason,
})

const SK_JSON = {
  personal: {
    fullName: 'Ján Novák',
    email: 'Jan.Novak@example.sk',
    phone: '+421 905 123 456',
    location: 'Bratislava, Slovensko',
    linkedIn: null,
    github: 'null',
    portfolio: 'N/A',
  },
  summary: 'Backend vývojár so zameraním na Java a Kotlin.',
  experiences: [
    {
      title: 'Senior Java vývojár',
      company: 'ESET, spol. s r.o.',
      startDate: '03/2019',
      endDate: 'súčasnosť',
      current: false,
      achievements: [],
      skills: ['Spring Boot', 'Kafka'],
    },
    { title: 'Java vývojár', company: 'Slovnaft, a.s.', startDate: '09.2016', endDate: '02/2019' },
    { title: null, company: null },
  ],
  education: [
    {
      degree: 'Ing. – Aplikovaná informatika',
      institution: 'Slovenská technická univerzita v Bratislave',
      startDate: 2011,
      endDate: '2016',
    },
    { degree: 'maturita', institution: 'Gymnázium Jura Hronca', endDate: '2011' },
  ],
  skills: ['Java', 'java', ' Kotlin ', 'Spring Boot', '', 'turistika', 'Docker'],
  interests: ['turistika', 'šach'],
  languages: [
    { name: 'slovenčina', level: 'materinský jazyk' },
    { name: 'angličtina', level: 'C1' },
    { name: 'nemčina', level: 'A2' },
  ],
}

const silentLogger = () => ({ info: vi.fn(), warn: vi.fn() })

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.OPENROUTER_CV_MODEL
  delete process.env.ANTHROPIC_CV_MODEL
})

afterEach(() => {
  delete process.env.OPENROUTER_CV_MODEL
  delete process.env.ANTHROPIC_CV_MODEL
})

describe('extractJsonObject', () => {
  it('strips ```json fences', () => {
    expect(extractJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 })
  })

  it('tolerates leading prose and trailing text', () => {
    expect(extractJsonObject('Here is the JSON:\n{"a":{"b":"}"}}\nHope this helps!')).toEqual({
      a: { b: '}' },
    })
  })

  it('throws on invalid / missing JSON', () => {
    expect(() => extractJsonObject('Sorry, I cannot help')).toThrow(/No JSON/)
    expect(() => extractJsonObject('{"a": 1,,}')).toThrow(/Invalid JSON/)
    expect(() => extractJsonObject('{"a": 1')).toThrow(/Unterminated/)
  })
})

describe('normalizeCvDate', () => {
  it.each([
    ['03/2019', '2019-03'],
    ['3.2019', '2019-03'],
    ['2019-3', '2019-03'],
    ['01.03.2019', '2019-03'],
    ['marec 2019', '2019-03'],
    ['März 2019', '2019-03'],
    ['červenec 2020', '2020-07'],
    ['červen 2020', '2020-06'],
    ['Jan 2021', '2021-01'],
    ['2016', '2016'],
    [2011, '2011'],
    ['súčasnosť', 'present'],
    ['dosud', 'present'],
    ['bis heute', 'present'],
    ['obecnie', 'present'],
    ['Present', 'present'],
    ['someday', undefined],
    ['13/2019', undefined],
    [null, undefined],
  ])('%s → %s', (input, expected) => {
    expect(normalizeCvDate(input)).toBe(expected)
  })
})

describe('coerceExtractedCv (schema + cleaning)', () => {
  it('cleans the Slovak fixture output', () => {
    const cv = coerceExtractedCv(SK_JSON, SK_CV)

    expect(cv.personal).toEqual({
      fullName: 'Ján Novák',
      email: 'jan.novak@example.sk',
      phone: '+421 905 123 456',
      location: 'Bratislava, Slovensko',
    })
    expect(cv.experiences).toHaveLength(2) // empty entry dropped
    expect(cv.experiences[0]).toMatchObject({
      startDate: '2019-03',
      endDate: 'present',
      current: true,
    })
    expect(cv.experiences[1]).toMatchObject({ startDate: '2016-09', endDate: '2019-02' })
    expect(cv.education[0]).toMatchObject({ startDate: '2011', endDate: '2016' })
    // deduped (case-insensitive), trimmed, empty removed, hobby moved out of skills
    expect(cv.skills).toEqual(['Java', 'Kotlin', 'Spring Boot', 'Docker'])
    expect(cv.interests).toEqual(['turistika', 'šach'])
    expect(cv.languages).toEqual([
      { name: 'slovenčina', level: 'NATIVE' },
      { name: 'angličtina', level: 'FLUENT' },
      { name: 'nemčina', level: 'BASIC' },
    ])
  })

  it('drops contact data that is not in the CV text (no invented data)', () => {
    const cv = coerceExtractedCv(
      {
        personal: {
          fullName: 'John Smith',
          email: 'made.up@example.org',
          phone: '+1 555 0100 999',
        },
        experiences: [],
        education: [],
        skills: ['TypeScript'],
      },
      EN_CV,
    )
    expect(cv.personal).toEqual({ fullName: 'John Smith' })
  })

  it('rejects invalid emails and phones', () => {
    const cv = coerceExtractedCv({
      personal: { email: 'not-an-email', phone: '12' },
      skills: 'React, react, Vue',
    })
    expect(cv.personal).toBeUndefined()
    expect(cv.skills).toEqual(['React', 'Vue'])
    expect(cv.experiences).toEqual([])
    expect(cv.education).toEqual([])
  })

  it('throws on a non-object top level', () => {
    expect(() => coerceExtractedCv([1, 2])).toThrow()
    expect(() => coerceExtractedCv('text')).toThrow()
  })
})

describe('truncateCvText', () => {
  it('leaves normal CVs untouched', () => {
    expect(truncateCvText(SK_CV)).toEqual({ text: SK_CV.trim(), truncated: false })
  })

  it('keeps head and tail of very long CVs', () => {
    const head = 'HEAD Ján Novák kontakt\n'
    const tail = '\nTAIL Jazykové znalosti: angličtina C1'
    const long = head + 'x'.repeat(MAX_CV_TEXT_CHARS * 2) + tail

    const result = truncateCvText(long)

    expect(result.truncated).toBe(true)
    expect(result.text.length).toBeLessThanOrEqual(MAX_CV_TEXT_CHARS)
    expect(result.text.startsWith('HEAD Ján Novák')).toBe(true)
    expect(result.text.endsWith('angličtina C1')).toBe(true)
    expect(result.text).toContain('omitted')
  })

  it('sends the truncated text to the provider', async () => {
    openRouterCreate.mockResolvedValueOnce(openRouterReply(JSON.stringify(SK_JSON)))
    const long = SK_CV + '\n' + 'Projekt detail. '.repeat(10_000)

    const result = await parseCvText(long, { openRouterApiKey: 'or-key' })

    expect(result.ok && result.truncated).toBe(true)
    const sent = openRouterCreate.mock.calls[0][0].messages[1].content as string
    expect(sent.length).toBeLessThan(MAX_CV_TEXT_CHARS + 6000) // CV budget + prompt
  })
})

describe('isReadableCvText', () => {
  it('rejects empty / scanned output', () => {
    expect(isReadableCvText('')).toBe(false)
    expect(isReadableCvText(SCANNED_CV)).toBe(false)
    expect(isReadableCvText('1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22')).toBe(false)
  })

  it('accepts real CV text', () => {
    for (const text of [SK_CV, CZ_CV, EN_CV, MESSY_CV]) expect(isReadableCvText(text)).toBe(true)
  })
})

describe('parseCvText', () => {
  it('parses a Slovak CV via OpenRouter with the current default model', async () => {
    openRouterCreate.mockResolvedValueOnce(openRouterReply(JSON.stringify(SK_JSON)))

    const result = await parseCvText(SK_CV, { openRouterApiKey: 'or-key', locale: 'sk' })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('openrouter')
    expect(result.model).toBe(DEFAULT_OPENROUTER_CV_MODEL)
    expect(DEFAULT_OPENROUTER_CV_MODEL).toBe('google/gemini-2.5-flash-lite')
    expect(result.cv.personal?.fullName).toBe('Ján Novák')
    const req = openRouterCreate.mock.calls[0][0]
    expect(req.model).toBe('google/gemini-2.5-flash-lite')
    expect(req.messages[1].content).toContain('<cv>')
    expect(req.messages[1].content).toContain('súčasnosť') // Slovak date terms in prompt
    expect(anthropicCreate).not.toHaveBeenCalled()
  })

  it('handles fenced JSON with trailing text (Czech CV)', async () => {
    const cz = {
      personal: {
        fullName: 'Petra Svobodová',
        email: 'petra.svobodova@example.cz',
        phone: '777 123 456',
      },
      experiences: [
        {
          title: 'Projektová manažerka',
          company: 'Kiwi.com',
          startDate: 'červenec 2020',
          endDate: 'dosud',
        },
      ],
      education: [
        { degree: 'Mgr. – Ekonomie', institution: 'Masarykova univerzita', endDate: '2017' },
      ],
      skills: ['Jira', 'Scrum'],
      languages: [{ name: 'angličtina', level: 'plynule' }],
    }
    openRouterCreate.mockResolvedValueOnce(
      openRouterReply('```json\n' + JSON.stringify(cz) + '\n```\nNote: parsed carefully.'),
    )

    const result = await parseCvText(CZ_CV, { openRouterApiKey: 'or-key' })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.cv.experiences[0]).toMatchObject({
      startDate: '2020-07',
      endDate: 'present',
      current: true,
    })
    expect(result.cv.languages).toEqual([{ name: 'angličtina', level: 'FLUENT' }])
  })

  it('retries once with Anthropic when OpenRouter returns invalid JSON (English CV)', async () => {
    openRouterCreate.mockResolvedValueOnce(openRouterReply('{"personal": {"fullName": "John'))
    anthropicCreate.mockResolvedValueOnce(
      anthropicReply(
        JSON.stringify({
          personal: { fullName: 'John Smith', email: 'john.smith@example.com' },
          experiences: [
            {
              title: 'Software Engineer',
              company: 'Acme Ltd',
              startDate: 'Jan 2021',
              endDate: 'Present',
            },
          ],
          education: [],
          skills: ['TypeScript'],
        }),
      ),
    )
    const logger = silentLogger()

    const result = await parseCvText(EN_CV, {
      openRouterApiKey: 'or-key',
      apiKey: 'sk-ant-test',
      logger,
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('anthropic')
    expect(result.attempts).toBe(2)
    expect(result.model).toBe(DEFAULT_ANTHROPIC_CV_MODEL)
    const [body, options] = anthropicCreate.mock.calls[0]
    expect(body.model).toBe('claude-opus-5-5')
    expect(body.model).not.toMatch(/\d{8}$/) // no dated snapshot ids
    expect(body.fallbacks).toBe('default')
    expect(options.headers['anthropic-beta']).toBe('server-side-fallback-2026-07-01')
    expect(logger.warn).toHaveBeenCalledWith(
      'CV extraction attempt failed',
      expect.objectContaining({ provider: 'openrouter', kind: 'invalid_json' }),
    )
  })

  it('never logs CV text or PII', async () => {
    openRouterCreate.mockResolvedValueOnce(openRouterReply('not json at all'))
    anthropicCreate.mockResolvedValueOnce(anthropicReply(JSON.stringify(SK_JSON)))
    const logger = silentLogger()

    await parseCvText(SK_CV, { openRouterApiKey: 'k', apiKey: 'k', logger })

    const logged = JSON.stringify([...logger.info.mock.calls, ...logger.warn.mock.calls])
    for (const pii of ['Novák', 'jan.novak', '905 123', 'ESET', 'not json at all']) {
      expect(logged).not.toContain(pii)
    }
  })

  it('retries the same provider once when it is the only one configured', async () => {
    anthropicCreate
      .mockResolvedValueOnce(anthropicReply('I could not find JSON'))
      .mockResolvedValueOnce(anthropicReply(JSON.stringify(SK_JSON)))

    const result = await parseCvText(SK_CV, { apiKey: 'sk-ant-test' })

    expect(result.ok).toBe(true)
    expect(anthropicCreate).toHaveBeenCalledTimes(2)
  })

  it('cleans a messy CV (dedupe, phone, hobbies)', async () => {
    openRouterCreate.mockResolvedValueOnce(
      openRouterReply(
        JSON.stringify({
          personal: {
            fullName: 'Martin Kováč',
            email: 'MARTIN.KOVAC@EXAMPLE.COM',
            phone: 'tel: 0903/111 222',
          },
          experiences: [
            { title: 'Developer', company: 'Websupport', startDate: '2018', endDate: '2022' },
          ],
          education: [],
          skills: ['php', 'PHP', 'Laravel', 'laravel', 'MySQL', 'futbal'],
          interests: ['futbal', 'čítanie'],
        }),
      ),
    )

    const result = await parseCvText(MESSY_CV, { openRouterApiKey: 'k' })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.cv.personal).toMatchObject({
      email: 'martin.kovac@example.com',
      phone: '0903/111 222',
    })
    expect(result.cv.skills).toEqual(['php', 'Laravel', 'MySQL'])
    expect(result.cv.interests).toEqual(['futbal', 'čítanie'])
  })

  it('honours model env overrides', async () => {
    process.env.OPENROUTER_CV_MODEL = 'google/gemini-2.5-flash'
    process.env.ANTHROPIC_CV_MODEL = 'claude-sonnet-4-6'
    openRouterCreate.mockRejectedValueOnce(Object.assign(new Error('boom'), { status: 500 }))
    anthropicCreate.mockResolvedValueOnce(anthropicReply(JSON.stringify(SK_JSON)))

    const result = await parseCvText(SK_CV, { openRouterApiKey: 'k', apiKey: 'k' })

    expect(openRouterCreate.mock.calls[0][0].model).toBe('google/gemini-2.5-flash')
    expect(result.ok && result.model).toBe('claude-sonnet-4-6')
    // Older model → no server-side fallback param
    expect(anthropicCreate.mock.calls[0][0].fallbacks).toBeUndefined()
  })

  describe('failure reasons', () => {
    it('unreadable: scanned / empty text, no AI call', async () => {
      const result = await parseCvText(SCANNED_CV, { openRouterApiKey: 'k', apiKey: 'k' })
      expect(result).toEqual({ ok: false, reason: 'unreadable', errors: ['CV text too short'] })
      expect(openRouterCreate).not.toHaveBeenCalled()
      expect(anthropicCreate).not.toHaveBeenCalled()
    })

    it('no_ai_provider: no keys configured', async () => {
      const result = await parseCvText(SK_CV, {})
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.reason).toBe('no_ai_provider')
    })

    it('ai_failed: every provider errors', async () => {
      openRouterCreate.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 429 }))
      anthropicCreate.mockRejectedValueOnce(Object.assign(new Error('y'), { status: 529 }))

      const result = await parseCvText(SK_CV, { openRouterApiKey: 'k', apiKey: 'k' })

      expect(result).toEqual({
        ok: false,
        reason: 'ai_failed',
        errors: ['OpenRouter: rate limit exceeded', 'Anthropic: HTTP 529'],
      })
    })

    it('ai_failed: invalid JSON from both providers', async () => {
      openRouterCreate.mockResolvedValueOnce(openRouterReply('{broken'))
      anthropicCreate.mockResolvedValueOnce(anthropicReply('still {broken'))

      const result = await parseCvText(SK_CV, { openRouterApiKey: 'k', apiKey: 'k' })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.reason).toBe('ai_failed')
    })

    it('ai_failed: Anthropic refusal is not treated as success', async () => {
      anthropicCreate.mockResolvedValueOnce(anthropicReply('', 'refusal'))

      const result = await parseCvText(SK_CV, { apiKey: 'k' })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.errors).toEqual(['Anthropic: request refused'])
    })

    it('unreadable: model finds no CV content', async () => {
      const empty = JSON.stringify({ personal: {}, experiences: [], education: [], skills: [] })
      openRouterCreate.mockResolvedValueOnce(openRouterReply(empty))
      anthropicCreate.mockResolvedValueOnce(anthropicReply(empty))

      const result = await parseCvText(
        'Faktúra č. 2024001, dodávateľ: Firma s.r.o., suma spolu 120 EUR, splatnosť 30 dní.',
        { openRouterApiKey: 'k', apiKey: 'k' },
      )

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.reason).toBe('unreadable')
    })
  })
})

describe('extractCvFromText (deprecated throwing wrapper)', () => {
  it('returns the CV on success', async () => {
    openRouterCreate.mockResolvedValueOnce(openRouterReply(JSON.stringify(SK_JSON)))
    const cv = await extractCvFromText(SK_CV, { openRouterApiKey: 'k' })
    expect(cv.skills).toContain('Java')
  })

  it('throws CVParseException on failure', async () => {
    await expect(extractCvFromText(SK_CV, {})).rejects.toBeInstanceOf(CVParseException)
  })
})
