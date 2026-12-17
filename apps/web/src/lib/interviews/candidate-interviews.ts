import { prisma } from '@/lib/prisma'
import { getInterviewPhase } from './phase'
import { toInterviewActionsData } from './serialize'

/** Longest interview the API accepts (durationMin max 600) — anything older has ended. */
const MAX_DURATION_MS = 600 * 60_000

/**
 * Upcoming (or currently running) interviews of ONE application, for the candidate who owns it.
 *
 * Ownership is part of the query itself (`application.candidate.userId`), so an application id
 * belonging to somebody else simply yields nothing (no IDOR). Only the public fields are
 * selected — recruiter notes and invited colleagues never reach the candidate.
 */
export async function getCandidateUpcomingInterviews(
  applicationId: string,
  userId: string,
  now: Date = new Date(),
) {
  if (!applicationId || !userId) return []

  const rows = await prisma.interview.findMany({
    where: {
      applicationId,
      application: { id: applicationId, deletedAt: null, candidate: { userId } },
      // A cancelled upcoming interview is still worth telling the candidate about.
      status: { in: ['SCHEDULED', 'CANCELED'] },
      scheduledAt: { gte: new Date(now.getTime() - MAX_DURATION_MS) },
    },
    select: {
      id: true,
      applicationId: true,
      type: true,
      status: true,
      scheduledAt: true,
      durationMin: true,
      location: true,
      meetingUrl: true,
    },
    orderBy: { scheduledAt: 'asc' },
    take: 20,
  })

  return rows
    .filter((row) => getInterviewPhase(now, row.scheduledAt, row.durationMin) !== 'ended')
    .map(toInterviewActionsData)
}
