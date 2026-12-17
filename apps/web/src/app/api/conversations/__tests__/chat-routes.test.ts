/**
 * Chat API: 401/404 for outsiders (foreign conversations look like missing ones),
 * message validation, and who may answer an interview proposal.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/rate-limit', () => ({
  withRateLimit: (handler: any) => handler,
  rateLimit: vi.fn(async () => ({ success: true, limit: 30, remaining: 29, reset: 0 })),
}))
vi.mock('@/lib/csrf', () => ({ withCsrfProtection: (handler: any) => handler }))

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock('@/lib/auth', () => ({ auth }))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    application: { findUnique: vi.fn() },
    userOrgRole: { findFirst: vi.fn() },
    conversation: { findUnique: vi.fn() },
  },
}))

const service = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  getMessages: vi.fn(),
  respondToInterview: vi.fn(),
  getOrCreateConversation: vi.fn(),
  listConversations: vi.fn(),
}))
vi.mock('@/lib/messaging/service', () => service)

import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/rate-limit'
import { POST as SEND, GET as LIST_MESSAGES } from '../[id]/messages/route'
import { POST as RESPOND } from '../[id]/interviews/[interviewId]/respond/route'
import { POST as OPEN } from '../route'

const p = prisma as any
const CONV = { id: 'c1', applicationId: 'app-1', orgId: 'org-1', candidateUserId: 'cand' }

const json = (body: unknown) =>
  new Request('http://localhost/api/x', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) })
const as = (id: string | null) => auth.mockResolvedValue(id ? { user: { id } } : null)

beforeEach(() => {
  vi.clearAllMocks()
  p.conversation.findUnique.mockResolvedValue(CONV)
  p.application.findUnique.mockResolvedValue({
    id: 'app-1',
    orgId: 'org-1',
    deletedAt: null,
    candidate: { userId: 'cand' },
    job: { orgId: 'org-1', region: 'BA' },
  })
  // Only "recruiter" is a member of org-1.
  p.userOrgRole.findFirst.mockImplementation(async (args: any) =>
    args.where.userId === 'recruiter' && args.where.orgId === 'org-1'
      ? { userId: 'recruiter', orgId: 'org-1', role: 'RECRUITER' }
      : null,
  )
  service.sendMessage.mockResolvedValue({ id: 'm1', body: 'Ahoj' })
  service.getMessages.mockResolvedValue({ messages: [], nextCursor: null, interviews: [] })
  service.respondToInterview.mockResolvedValue({ id: 'sys1', kind: 'SYSTEM' })
})

describe('POST /api/conversations/[id]/messages', () => {
  it('401 anonymous', async () => {
    as(null)
    expect((await SEND(json({ body: 'x' }), ctx({ id: 'c1' }))).status).toBe(401)
  })

  it('candidate of the conversation can send (trimmed body)', async () => {
    as('cand')
    const res = await SEND(json({ body: '  Dobrý deň  ' }), ctx({ id: 'c1' }))
    expect(res.status).toBe(201)
    expect(service.sendMessage).toHaveBeenCalledWith({
      conversation: CONV,
      senderId: 'cand',
      body: 'Dobrý deň',
    })
  })

  it('org member can send', async () => {
    as('recruiter')
    expect((await SEND(json({ body: 'Ahoj' }), ctx({ id: 'c1' }))).status).toBe(201)
  })

  it('other candidate and member of another org get 404, nothing is written', async () => {
    as('other-cand')
    expect((await SEND(json({ body: 'x' }), ctx({ id: 'c1' }))).status).toBe(404)
    as('foreign-recruiter')
    expect((await SEND(json({ body: 'x' }), ctx({ id: 'c1' }))).status).toBe(404)
    expect((await LIST_MESSAGES(new Request('http://l/x'), ctx({ id: 'c1' }))).status).toBe(404)
    expect(service.sendMessage).not.toHaveBeenCalled()
    expect(service.getMessages).not.toHaveBeenCalled()
  })

  it('unknown conversation is 404', async () => {
    as('cand')
    p.conversation.findUnique.mockResolvedValue(null)
    expect((await SEND(json({ body: 'x' }), ctx({ id: 'nope' }))).status).toBe(404)
  })

  it.each([
    [{ body: '' }],
    [{ body: '    ' }],
    [{ body: 'x'.repeat(5001) }],
    [{ body: 5 }],
    [{ body: 'ok', extra: 1 }],
    [null],
  ])('400 for invalid payload %j', async (payload) => {
    as('cand')
    expect((await SEND(json(payload), ctx({ id: 'c1' }))).status).toBe(400)
    expect(service.sendMessage).not.toHaveBeenCalled()
  })

  it('429 when the per-user sending limit is hit', async () => {
    as('cand')
    vi.mocked(rateLimit).mockResolvedValueOnce({
      success: false,
      limit: 30,
      remaining: 0,
      reset: 0,
    })
    expect((await SEND(json({ body: 'x' }), ctx({ id: 'c1' }))).status).toBe(429)
    expect(service.sendMessage).not.toHaveBeenCalled()
  })
})

describe('POST /api/conversations/[id]/interviews/[interviewId]/respond', () => {
  const params = ctx({ id: 'c1', interviewId: 'int-1' })

  it('candidate can confirm', async () => {
    as('cand')
    const res = await RESPOND(json({ action: 'CONFIRM' }), params)
    expect(res.status).toBe(201)
    expect(service.respondToInterview).toHaveBeenCalledWith({
      conversation: CONV,
      candidateUserId: 'cand',
      interviewId: 'int-1',
      action: 'CONFIRM',
      note: undefined,
    })
  })

  it('candidate can ask for another time with a note', async () => {
    as('cand')
    await RESPOND(json({ action: 'RESCHEDULE', note: ' radšej poobede ' }), params)
    expect(service.respondToInterview.mock.calls[0][0].note).toBe('radšej poobede')
  })

  it('org member cannot answer for the candidate (403)', async () => {
    as('recruiter')
    expect((await RESPOND(json({ action: 'CONFIRM' }), params)).status).toBe(403)
    expect(service.respondToInterview).not.toHaveBeenCalled()
  })

  it('outsiders get 404', async () => {
    as('foreign-recruiter')
    expect((await RESPOND(json({ action: 'CONFIRM' }), params)).status).toBe(404)
    as('other-cand')
    expect((await RESPOND(json({ action: 'CONFIRM' }), params)).status).toBe(404)
    expect(service.respondToInterview).not.toHaveBeenCalled()
  })

  it('404 when the interview is not part of this conversation', async () => {
    as('cand')
    service.respondToInterview.mockResolvedValue(null)
    expect((await RESPOND(json({ action: 'CONFIRM' }), params)).status).toBe(404)
  })

  it('400 for unknown action or too long note', async () => {
    as('cand')
    expect((await RESPOND(json({ action: 'DELETE' }), params)).status).toBe(400)
    expect(
      (await RESPOND(json({ action: 'RESCHEDULE', note: 'x'.repeat(1001) }), params)).status,
    ).toBe(400)
  })
})

describe('POST /api/conversations (open)', () => {
  it('409 with a code when the candidate has no account', async () => {
    as('recruiter')
    service.getOrCreateConversation.mockResolvedValue({ ok: false, reason: 'NO_CANDIDATE_ACCOUNT' })
    const res = await OPEN(json({ applicationId: 'app-1' }))
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('NO_CANDIDATE_ACCOUNT')
  })

  it('404 for applications the caller may not see', async () => {
    as('foreign-recruiter')
    service.getOrCreateConversation.mockResolvedValue({ ok: false, reason: 'NOT_FOUND' })
    expect((await OPEN(json({ applicationId: 'app-1' }))).status).toBe(404)
  })

  it('returns the conversation id', async () => {
    as('cand')
    service.getOrCreateConversation.mockResolvedValue({
      ok: true,
      conversationId: 'c1',
      side: 'candidate',
    })
    const res = await OPEN(json({ applicationId: 'app-1' }))
    expect(await res.json()).toEqual({ conversationId: 'c1', side: 'candidate' })
  })
})
