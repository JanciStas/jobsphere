import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
const notify = vi.hoisted(() => ({
  notifyNewMessage: vi.fn(),
  resolveOrgRecipients: vi.fn(),
}))
vi.mock('../notify', () => notify)
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: vi.fn(),
    application: { findUnique: vi.fn() },
    userOrgRole: { findFirst: vi.fn() },
    conversation: { upsert: vi.fn(), update: vi.fn() },
    conversationRead: { upsert: vi.fn() },
    message: { create: vi.fn(), findFirst: vi.fn() },
    interview: { findFirst: vi.fn() },
    user: { findMany: vi.fn() },
    notification: { createMany: vi.fn() },
  },
}))

import { prisma } from '@/lib/prisma'
import {
  getOrCreateConversation,
  MessageValidationError,
  respondToInterview,
  sendMessage,
} from '../service'

const p = prisma as any
const CONV = { id: 'c1', applicationId: 'app-1', orgId: 'org-1', candidateUserId: 'cand' }
const ROW = {
  id: 'm1',
  body: 'x',
  kind: 'TEXT',
  interviewId: null,
  createdAt: new Date('2026-12-17T10:00:00Z'),
  senderId: 'cand',
}

beforeEach(() => {
  vi.clearAllMocks()
  p.$transaction.mockImplementation(async (ops: unknown[]) => [ROW, ...ops.slice(1)])
  p.user.findMany.mockResolvedValue([{ id: 'cand', name: 'Jana', locale: 'sk' }])
})

describe('getOrCreateConversation', () => {
  it('refuses when the candidate has no user account', async () => {
    p.application.findUnique.mockResolvedValue({
      id: 'app-1',
      orgId: 'org-1',
      deletedAt: null,
      candidate: { userId: null },
      job: { orgId: 'org-1', region: 'BA' },
    })
    p.userOrgRole.findFirst.mockResolvedValue({
      userId: 'recruiter',
      orgId: 'org-1',
      role: 'RECRUITER',
    })
    expect(await getOrCreateConversation('recruiter', 'app-1')).toEqual({
      ok: false,
      reason: 'NO_CANDIDATE_ACCOUNT',
    })
    expect(p.conversation.upsert).not.toHaveBeenCalled()
  })

  it('NOT_FOUND for outsiders', async () => {
    p.application.findUnique.mockResolvedValue({
      id: 'app-1',
      orgId: 'org-1',
      deletedAt: null,
      candidate: { userId: 'cand' },
      job: { orgId: 'org-1', region: 'BA' },
    })
    p.userOrgRole.findFirst.mockResolvedValue(null)
    expect(await getOrCreateConversation('stranger', 'app-1')).toEqual({
      ok: false,
      reason: 'NOT_FOUND',
    })
  })
})

describe('sendMessage', () => {
  it('rejects invalid text bodies before touching the database', async () => {
    await expect(
      sendMessage({ conversation: CONV, senderId: 'cand', body: '   ' }),
    ).rejects.toBeInstanceOf(MessageValidationError)
    expect(p.$transaction).not.toHaveBeenCalled()
  })

  it('stores the trimmed raw body, bumps the conversation and notifies', async () => {
    const dto = await sendMessage({ conversation: CONV, senderId: 'cand', body: '  <b>hi</b> ' })
    expect(p.message.create.mock.calls[0][0].data).toMatchObject({
      conversationId: 'c1',
      senderId: 'cand',
      body: '<b>hi</b>',
      kind: 'TEXT',
    })
    expect(notify.notifyNewMessage).toHaveBeenCalledTimes(1)
    expect(dto).toMatchObject({ id: 'm1', mine: true, senderSide: 'candidate' })
  })
})

describe('respondToInterview', () => {
  const input = {
    conversation: CONV,
    candidateUserId: 'cand',
    interviewId: 'int-1',
    action: 'CONFIRM' as const,
  }

  it('null when the interview is not of this application or not scheduled', async () => {
    p.interview.findFirst.mockResolvedValueOnce(null)
    expect(await respondToInterview(input)).toBeNull()
    p.interview.findFirst.mockResolvedValueOnce({ id: 'int-1', status: 'CANCELED' })
    expect(await respondToInterview(input)).toBeNull()
    expect(p.interview.findFirst.mock.calls[0][0].where).toEqual({
      id: 'int-1',
      applicationId: 'app-1',
    })
  })

  it('null when the interview was never proposed in this conversation', async () => {
    p.interview.findFirst.mockResolvedValue({ id: 'int-1', status: 'SCHEDULED' })
    p.message.findFirst.mockResolvedValue(null)
    expect(await respondToInterview(input)).toBeNull()
    expect(p.$transaction).not.toHaveBeenCalled()
  })

  it('null when this proposal was already answered (no duplicate confirmation)', async () => {
    p.interview.findFirst.mockResolvedValue({ id: 'int-1', status: 'SCHEDULED' })
    p.message.findFirst
      .mockResolvedValueOnce({ id: 'proposal', createdAt: new Date('2026-12-17T10:00:00Z') })
      .mockResolvedValueOnce({ id: 'answer' })
    expect(await respondToInterview(input)).toBeNull()
    expect(p.message.findFirst.mock.calls[1][0].where).toMatchObject({
      kind: 'SYSTEM',
      interviewId: 'int-1',
      createdAt: { gt: new Date('2026-12-17T10:00:00Z') },
    })
    expect(p.$transaction).not.toHaveBeenCalled()
  })

  it('posts a SYSTEM message and notifies the recruiter in-app', async () => {
    p.interview.findFirst.mockResolvedValue({ id: 'int-1', status: 'SCHEDULED' })
    p.message.findFirst
      .mockResolvedValueOnce({ id: 'proposal', createdAt: new Date('2026-12-17T10:00:00Z') })
      .mockResolvedValueOnce(null)
    notify.resolveOrgRecipients.mockResolvedValue([{ userId: 'recruiter', portal: 'employer' }])
    p.user.findMany.mockResolvedValue([{ id: 'recruiter', locale: 'sk', name: 'R' }])

    await respondToInterview({ ...input, action: 'RESCHEDULE', note: 'poobede' })

    const data = p.message.create.mock.calls[0][0].data
    expect(data.kind).toBe('SYSTEM')
    expect(data.interviewId).toBe('int-1')
    expect(JSON.parse(data.body)).toEqual({
      event: 'INTERVIEW_RESPONSE',
      action: 'RESCHEDULE',
      note: 'poobede',
    })
    const notification = p.notification.createMany.mock.calls[0][0].data[0]
    expect(notification).toMatchObject({
      userId: 'recruiter',
      type: 'INTERVIEW_RESPONSE',
      title: 'Kandidát žiada iný termín pohovoru',
      body: 'poobede',
    })
  })
})
