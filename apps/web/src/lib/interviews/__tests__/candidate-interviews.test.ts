import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/prisma', () => ({
  prisma: {
    interview: { findMany: vi.fn() },
  },
}))

import { prisma } from '@/lib/prisma'
import { getCandidateUpcomingInterviews } from '../candidate-interviews'

const findMany = prisma.interview.findMany as unknown as ReturnType<typeof vi.fn>
const now = new Date('2026-12-17T10:00:00.000Z')

const row = (over: Record<string, unknown>) => ({
  id: 'i1',
  applicationId: 'a1',
  type: 'VIDEO',
  status: 'SCHEDULED',
  scheduledAt: new Date('2026-12-18T09:00:00.000Z'),
  durationMin: 60,
  location: null,
  meetingUrl: 'https://meet.example.com/x',
  ...over,
})

beforeEach(() => vi.clearAllMocks())

describe('getCandidateUpcomingInterviews', () => {
  it("scopes the query to the caller's own application via Candidate.userId", async () => {
    findMany.mockResolvedValue([])
    await getCandidateUpcomingInterviews('a1', 'user-1', now)

    const args = findMany.mock.calls[0][0]
    expect(args.where.applicationId).toBe('a1')
    expect(args.where.application).toEqual({
      id: 'a1',
      deletedAt: null,
      candidate: { userId: 'user-1' },
    })
    expect(args.where.status).toEqual({ in: ['SCHEDULED', 'CANCELED'] })
  })

  it('never selects internal fields (notes, invitedUserIds, createdBy)', async () => {
    findMany.mockResolvedValue([])
    await getCandidateUpcomingInterviews('a1', 'user-1', now)
    const select = findMany.mock.calls[0][0].select
    expect(select.notes).toBeUndefined()
    expect(select.invitedUserIds).toBeUndefined()
    expect(select.createdBy).toBeUndefined()
    expect(select.orgId).toBeUndefined()
  })

  it('drops interviews that already ended and serializes the rest', async () => {
    findMany.mockResolvedValue([
      row({ id: 'past', scheduledAt: new Date('2026-12-17T08:00:00.000Z'), durationMin: 60 }),
      row({ id: 'live', scheduledAt: new Date('2026-12-17T09:30:00.000Z'), durationMin: 60 }),
      row({ id: 'next' }),
    ])
    const result = await getCandidateUpcomingInterviews('a1', 'user-1', now)
    expect(result.map((r) => r.id)).toEqual(['live', 'next'])
    expect(result[1]).toEqual({
      id: 'next',
      applicationId: 'a1',
      type: 'VIDEO',
      status: 'SCHEDULED',
      scheduledAt: '2026-12-18T09:00:00.000Z',
      durationMin: 60,
      location: null,
      meetingUrl: 'https://meet.example.com/x',
    })
  })

  it('returns nothing for missing ids', async () => {
    expect(await getCandidateUpcomingInterviews('', 'user-1', now)).toEqual([])
    expect(await getCandidateUpcomingInterviews('a1', '', now)).toEqual([])
    expect(findMany).not.toHaveBeenCalled()
  })
})
