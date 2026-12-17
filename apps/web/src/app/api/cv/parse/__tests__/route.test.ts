import { describe, it, expect, vi, beforeEach } from 'vitest'

// Security wrappers are pass-through in unit tests.
vi.mock('@/lib/rate-limit', () => ({ withRateLimit: (h: unknown) => h }))
vi.mock('@/lib/csrf', () => ({ withCsrfProtection: (h: unknown) => h }))
vi.mock('@/lib/auth', () => ({ auth: vi.fn(async () => null) }))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }))
vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/queue', () => ({ addEmbeddingJob: vi.fn() }))
vi.mock('@/lib/api-helpers', () => ({ resolveActiveMembership: vi.fn() }))
vi.mock('@/lib/identity', () => ({
  getOrCreateCandidateForUser: vi.fn(),
  getPersonalCandidateForUser: vi.fn(),
}))
// Use the package SOURCE (as Next does via tsconfig paths), not a possibly stale dist/.
vi.mock('@jobsphere/ai', async () => {
  const actual = await import('../../../../../../../../packages/ai/src/index')
  return { ...actual, parseCvText: vi.fn() }
})

import { POST } from '../route'
import { parseCvText } from '@jobsphere/ai'

const CV_TEXT =
  'Ján Novák\nPracovné skúsenosti\n03/2019 – súčasnosť Senior Java vývojár, ESET\nVzdelanie: Ing., STU'

const makeReq = (body: unknown) =>
  new Request('http://localhost/api/cv/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'accept-language': 'sk-SK' },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('/api/cv/parse — typed failures', () => {
  it('422 unreadable for too-short text, without calling the AI', async () => {
    const res = await POST(makeReq({ rawText: 'Filename: cv\nSize: 12' }))
    expect(res.status).toBe(422)
    expect(await res.json()).toMatchObject({ code: 'cv_unreadable', reason: 'unreadable' })
    expect(parseCvText).not.toHaveBeenCalled()
  })

  it.each([
    ['unreadable', 422, 'cv_unreadable'],
    ['no_ai_provider', 503, 'cv_no_ai_provider'],
    ['ai_failed', 502, 'cv_ai_failed'],
  ] as const)('%s → HTTP %i with reason', async (reason, status, code) => {
    vi.mocked(parseCvText).mockResolvedValueOnce({ ok: false, reason, errors: ['x'] })

    const res = await POST(makeReq({ rawText: CV_TEXT }))

    expect(res.status).toBe(status)
    const body = await res.json()
    expect(body).toMatchObject({ success: false, code, reason })
    // Provider internals are not leaked to the client
    expect(JSON.stringify(body)).not.toContain('"errors"')
  })

  it('returns the parsed CV for anonymous users on success', async () => {
    vi.mocked(parseCvText).mockResolvedValueOnce({
      ok: true,
      cv: { experiences: [], education: [], skills: ['Java'] },
      provider: 'openrouter',
      model: 'google/gemini-2.5-flash-lite',
      truncated: false,
      attempts: 1,
    })

    const res = await POST(makeReq({ rawText: CV_TEXT }))

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      success: true,
      anonymous: true,
      parsed: { skills: ['Java'] },
    })
    expect(vi.mocked(parseCvText).mock.calls[0][1]).toMatchObject({ locale: 'sk' })
  })
})
