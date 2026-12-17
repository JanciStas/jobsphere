/**
 * Interview PATCH/DELETE → attendee notifications.
 *
 *  - a change to time/type/place/link sends an "updated" notice, a note edit does not;
 *  - cancelling (PATCH status or DELETE) sends a "canceled" notice exactly once;
 *  - moving the slot resets the reminder flags so the new slot gets reminders;
 *  - a throwing notifier never turns a saved change into an error.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/csrf', () => ({ withCsrfProtection: (handler: any) => handler }))
vi.mock('@/lib/rate-limit', () => ({ withRateLimit: (handler: any) => handler }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const { auth, notifyInterviewUpdated, notifyInterviewCanceled } = vi.hoisted(() => ({
  auth: vi.fn(),
  notifyInterviewUpdated: vi.fn(),
  notifyInterviewCanceled: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ auth }))
vi.mock('@/lib/interviews/notifications', async () => {
  const actual = await vi.importActual<typeof import('@/lib/interviews/notifications')>(
    '@/lib/interviews/notifications',
  )
  return {
    interviewChangedMaterially: actual.interviewChangedMaterially,
    notifyInterviewUpdated,
    notifyInterviewCanceled,
  }
})

vi.mock('@/lib/prisma', () => ({
  prisma: {
    interview: { findFirst: vi.fn(), update: vi.fn() },
    userOrgRole: { findFirst: vi.fn() },
    branch: { findUnique: vi.fn() },
    applicationActivity: { create: vi.fn() },
  },
}))

import { PATCH, DELETE } from '../route'
import { prisma } from '@/lib/prisma'

const ctx = { params: { id: 'app-1', interviewId: 'int-1' } }
const req = (body: unknown) => ({ json: async () => body }) as any

const existing = {
  id: 'int-1',
  applicationId: 'app-1',
  orgId: 'org-1',
  status: 'SCHEDULED',
  type: 'VIDEO',
  scheduledAt: new Date('2026-12-20T09:00:00.000Z'),
  durationMin: 45,
  location: null,
  meetingUrl: 'https://meet.example.com/a',
}

describe('PATCH/DELETE interview notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.mockResolvedValue({ user: { id: 'user-1' } })
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(existing as any)
    vi.mocked(prisma.userOrgRole.findFirst).mockResolvedValue({ orgId: 'org-1' } as any)
    vi.mocked(prisma.applicationActivity.create).mockResolvedValue({} as any)
    vi.mocked(prisma.interview.update).mockImplementation(
      async (args: any) => ({ ...existing, ...args.data }) as any,
    )
  })

  it('notifies about a rescheduled interview and resets its reminders', async () => {
    const res = await PATCH(req({ scheduledAt: '2026-12-21T09:00:00.000Z' }), ctx)
    expect(res.status).toBe(200)
    expect(notifyInterviewUpdated).toHaveBeenCalledWith('int-1', { actorUserId: 'user-1' })
    const data = vi.mocked(prisma.interview.update).mock.calls[0][0].data as any
    expect(data.reminderDayBeforeSentAt).toBeNull()
    expect(data.reminderHourBeforeSentAt).toBeNull()
  })

  it('notifies about a changed meeting link', async () => {
    await PATCH(req({ meetingUrl: 'https://meet.example.com/b' }), ctx)
    expect(notifyInterviewUpdated).toHaveBeenCalledTimes(1)
  })

  it('stays quiet for a note edit and keeps the reminder flags', async () => {
    await PATCH(req({ notes: 'internal' }), ctx)
    expect(notifyInterviewUpdated).not.toHaveBeenCalled()
    expect(notifyInterviewCanceled).not.toHaveBeenCalled()
    const data = vi.mocked(prisma.interview.update).mock.calls[0][0].data as any
    expect('reminderDayBeforeSentAt' in data).toBe(false)
  })

  it('stays quiet when an interview is marked DONE', async () => {
    await PATCH(req({ status: 'DONE', scheduledAt: '2026-12-21T09:00:00.000Z' }), ctx)
    expect(notifyInterviewUpdated).not.toHaveBeenCalled()
  })

  it('sends a cancellation when PATCH cancels', async () => {
    await PATCH(req({ status: 'CANCELED' }), ctx)
    expect(notifyInterviewCanceled).toHaveBeenCalledWith('int-1', { actorUserId: 'user-1' })
    expect(notifyInterviewUpdated).not.toHaveBeenCalled()
  })

  it('sends a cancellation on DELETE, but not for an already cancelled interview', async () => {
    await DELETE(req({}), ctx)
    expect(notifyInterviewCanceled).toHaveBeenCalledTimes(1)

    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      ...existing,
      status: 'CANCELED',
    } as any)
    await DELETE(req({}), ctx)
    expect(notifyInterviewCanceled).toHaveBeenCalledTimes(1)
  })

  it('does not notify a non-member (404)', async () => {
    vi.mocked(prisma.userOrgRole.findFirst).mockResolvedValue(null as any)
    const res = await PATCH(req({ scheduledAt: '2026-12-21T09:00:00.000Z' }), ctx)
    expect(res.status).toBe(404)
    expect(notifyInterviewUpdated).not.toHaveBeenCalled()
  })

  it('still answers 200 when the notifier throws', async () => {
    notifyInterviewUpdated.mockRejectedValueOnce(new Error('smtp down'))
    const res = await PATCH(req({ scheduledAt: '2026-12-21T09:00:00.000Z' }), ctx)
    expect(res.status).toBe(200)
  })
})
