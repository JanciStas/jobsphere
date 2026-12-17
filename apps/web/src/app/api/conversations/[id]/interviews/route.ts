/**
 * POST { interviewId } — post an interview proposal card into the conversation.
 * Org side only (the interview itself is created by POST /api/applications/[id]/interviews);
 * the interview must belong to this conversation's application.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { getConversationAccess } from '@/lib/messaging/access'
import { interviewProposalSchema } from '@/lib/messaging/constants'
import { loadInterviews, postInterviewProposal } from '@/lib/messaging/service'
import {
  chatErrorResponse,
  notFound,
  readParam,
  unauthorized,
  type RouteContext,
} from '@/lib/messaging/http'

export const POST = withCsrfProtection(
  withRateLimit(
    async (request: Request, context?: RouteContext) => {
      const session = await auth()
      const userId = session?.user?.id
      if (!userId) return unauthorized()
      const id = await readParam(context, 'id')
      if (!id) return notFound()

      const body = await request.json().catch(() => null)
      const parsed = interviewProposalSchema.safeParse(body)
      if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

      try {
        const found = await getConversationAccess(userId, id)
        if (!found) return notFound()
        if (found.access.side !== 'org') {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
        const message = await postInterviewProposal({
          conversation: found.conversation,
          senderId: userId,
          interviewId: parsed.data.interviewId,
        })
        if (!message) return notFound()
        const interviews = await loadInterviews(id, found.conversation.applicationId, [
          parsed.data.interviewId,
        ])
        return NextResponse.json({ message, interviews }, { status: 201 })
      } catch (error) {
        return chatErrorResponse('interview proposal', error)
      }
    },
    { preset: 'api', byUser: true },
  ),
)
