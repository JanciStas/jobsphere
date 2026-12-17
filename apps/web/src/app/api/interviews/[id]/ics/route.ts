/**
 * GET /api/interviews/[id]/ics — download an interview as an iCalendar file.
 *
 * Who may download it:
 *  - an active member of the organisation that owns the interview, or
 *  - the candidate whose application it is (Candidate.userId = caller).
 * Anyone else gets 404, the same as for an id that does not exist, so the route
 * cannot be used to probe which interview ids are real.
 *
 * Internal notes are never part of the file.
 */

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import {
  canViewApplication,
  scopeFromMembership,
  MEMBER_SCOPE_SELECT,
} from '@/lib/auth/member-scope'
import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { withRateLimit } from '@/lib/rate-limit'
import { buildInterviewIcs, interviewSequence } from '@/lib/interviews/ics'
import { getInterviewTranslator } from '@/lib/interviews/notifications'

export const runtime = 'nodejs'

type RouteContext = { params?: Record<string, string> | Promise<Record<string, string>> }

async function readId(context?: RouteContext): Promise<string | null> {
  const params = await context?.params
  const id = params?.id
  return typeof id === 'string' && id.length > 0 && id.length <= 64 ? id : null
}

const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 })

export const GET = withRateLimit(
  async (_req: Request, context?: RouteContext) => {
    try {
      const session = await auth()
      if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      const userId = session.user.id

      const id = await readId(context)
      if (!id) return notFound()

      const interview = await prisma.interview.findUnique({
        where: { id },
        include: {
          application: {
            select: {
              orgId: true,
              job: {
                select: {
                  id: true,
                  title: true,
                  orgId: true,
                  region: true,
                  organization: { select: { name: true } },
                },
              },
              candidate: {
                select: { userId: true, contacts: { select: { fullName: true }, take: 1 } },
              },
            },
          },
        },
      })
      if (!interview) return notFound()

      const isCandidateOwner = interview.application.candidate.userId === userId
      let isOrgMember = false
      if (!isCandidateOwner) {
        const membership = await prisma.userOrgRole.findFirst({
          where: {
            userId,
            orgId: interview.orgId,
            deletedAt: null,
            organization: { deletedAt: null },
          },
          select: MEMBER_SCOPE_SELECT,
        })
        // Regional recruiters only get interviews for jobs in their kraje.
        isOrgMember =
          !!membership &&
          canViewApplication(scopeFromMembership(membership), {
            orgId: interview.application.orgId,
            job: interview.application.job,
          })
      }
      if (!isCandidateOwner && !isOrgMember) return notFound()

      const me = await prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      })
      const t = await getInterviewTranslator(me?.locale ?? 'sk')
      const company = interview.application.job.organization?.name ?? ''
      const jobTitle = interview.application.job.title
      const candidateName =
        interview.application.candidate.contacts[0]?.fullName || t('candidateFallback')

      const isVideo = interview.type === 'VIDEO'
      const ics = buildInterviewIcs(
        {
          id: interview.id,
          start: interview.scheduledAt,
          durationMin: interview.durationMin,
          summary: isOrgMember
            ? t('icsSummaryInternal', { candidate: candidateName, jobTitle })
            : t('icsSummaryCandidate', { jobTitle, company }),
          description: t(`types.${interview.type}`),
          location: isVideo ? null : interview.location,
          url: isVideo ? interview.meetingUrl : null,
          sequence: interviewSequence(interview.createdAt, interview.updatedAt),
          canceled: interview.status === 'CANCELED',
        },
        'PUBLISH',
      )

      return new NextResponse(ics, {
        status: 200,
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename="interview-${interview.id}.ics"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    } catch (error) {
      logger.error('Interview ics download failed', {
        error: error instanceof Error ? error.name : 'unknown',
      })
      return NextResponse.json({ error: 'Failed to build calendar file' }, { status: 500 })
    }
  },
  { preset: 'api', byUser: true },
)
