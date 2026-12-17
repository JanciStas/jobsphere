/**
 * /api/cron/interview-reminders — auth and claim-before-send.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('@/lib/rate-limit', () => ({ withRateLimit: (handler: any) => handler }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const { notifyInterviewReminder } = vi.hoisted(() => ({ notifyInterviewReminder: vi.fn() }))
vi.mock('@/lib/interviews/notifications', () => ({ notifyInterviewReminder }))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    interview: { findMany: vi.fn(), updateMany: vi.fn() },
  },
}))

import { GET } from '../route'
import { runInterviewReminders } from '@/lib/interviews/reminder-runner'
import { prisma } from '@/lib/prisma'

const SECRET = 'test-cron-secret'
const MIN = 60_000
const now = new Date('2026-12-17T10:00:00.000Z')

function cronReq(token?: string) {
  return new Request('http://localhost/api/cron/interview-reminders', {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  })
}

function row(id: string, leadMs: number, over: Record<string, unknown> = {}) {
  return {
    id,
    status: 'SCHEDULED',
    scheduledAt: new Date(now.getTime() + leadMs),
    reminderDayBeforeSentAt: null,
    reminderHourBeforeSentAt: null,
    ...over,
  }
}

describe('interview reminders cron', () => {
  const original = process.env.CRON_SECRET

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CRON_SECRET = SECRET
    vi.mocked(prisma.interview.findMany).mockResolvedValue([])
    vi.mocked(prisma.interview.updateMany).mockResolvedValue({ count: 1 })
  })
  afterEach(() => {
    process.env.CRON_SECRET = original
  })

  it('rejects calls without the cron secret', async () => {
    expect((await GET(cronReq())).status).toBe(401)
    expect((await GET(cronReq('wrong'))).status).toBe(401)
    expect(prisma.interview.findMany).not.toHaveBeenCalled()
  })

  it('is closed when CRON_SECRET is not configured', async () => {
    delete process.env.CRON_SECRET
    expect((await GET(cronReq(SECRET))).status).toBe(401)
  })

  it('runs with the right secret', async () => {
    const res = await GET(cronReq(SECRET))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, claimed: 0 })
  })

  it('queries only scheduled interviews in the next 24 hours', async () => {
    await runInterviewReminders(now)
    const where = vi.mocked(prisma.interview.findMany).mock.calls[0][0]!.where as any
    expect(where.status).toBe('SCHEDULED')
    expect(where.scheduledAt.gt).toEqual(now)
    expect(where.scheduledAt.lte).toEqual(new Date(now.getTime() + 24 * 60 * MIN))
  })

  it('claims each due reminder atomically before sending it', async () => {
    vi.mocked(prisma.interview.findMany).mockResolvedValue([
      row('a', 30 * MIN),
      row('b', 5 * 60 * MIN),
    ] as any)

    const result = await runInterviewReminders(now)

    expect(result).toEqual({ checked: 2, claimed: 2, skipped: 0 })
    expect(prisma.interview.updateMany).toHaveBeenCalledWith({
      where: { id: 'a', status: 'SCHEDULED', reminderHourBeforeSentAt: null },
      data: { reminderHourBeforeSentAt: now },
    })
    expect(prisma.interview.updateMany).toHaveBeenCalledWith({
      where: { id: 'b', status: 'SCHEDULED', reminderDayBeforeSentAt: null },
      data: { reminderDayBeforeSentAt: now },
    })
    expect(notifyInterviewReminder).toHaveBeenCalledWith('a', 'HOUR_BEFORE')
    expect(notifyInterviewReminder).toHaveBeenCalledWith('b', 'DAY_BEFORE')
    // Claim happens before the send.
    const claimOrder = vi.mocked(prisma.interview.updateMany).mock.invocationCallOrder[0]
    const sendOrder = notifyInterviewReminder.mock.invocationCallOrder[0]
    expect(claimOrder).toBeLessThan(sendOrder)
  })

  it('does not send when a parallel run already claimed the reminder', async () => {
    vi.mocked(prisma.interview.findMany).mockResolvedValue([row('a', 30 * MIN)] as any)
    vi.mocked(prisma.interview.updateMany).mockResolvedValue({ count: 0 })

    const result = await runInterviewReminders(now)

    expect(result).toEqual({ checked: 1, claimed: 0, skipped: 1 })
    expect(notifyInterviewReminder).not.toHaveBeenCalled()
  })
})
