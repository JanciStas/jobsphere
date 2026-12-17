/**
 * POST { action: 'CONFIRM' | 'RESCHEDULE', note? } — the candidate answers an interview
 * proposed in the chat. Stored as a SYSTEM message; the recruiter gets an in-app
 * notification. Only the candidate of the conversation may answer (org members: 403,
 * everybody else: 404). The interview must have been proposed in this conversation and
 * still be SCHEDULED.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { getConversationAccess } from '@/lib/messaging/access'
import { interviewResponseSchema } from '@/lib/messaging/constants'
import { respondToInterview } from '@/lib/messaging/service'
import {
  chatErrorResponse,
  limitSending,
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
      const interviewId = await readParam(context, 'interviewId')
      if (!id || !interviewId) return notFound()

      const body = await request.json().catch(() => null)
      const parsed = interviewResponseSchema.safeParse(body)
      if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

      try {
        const found = await getConversationAccess(userId, id)
        if (!found) return notFound()
        if (found.access.side !== 'candidate') {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
        const limited = await limitSending(userId)
        if (limited) return limited

        const message = await respondToInterview({
          conversation: found.conversation,
          candidateUserId: userId,
          interviewId,
          action: parsed.data.action,
          note: parsed.data.note,
        })
        if (!message) return notFound()
        return NextResponse.json({ message }, { status: 201 })
      } catch (error) {
        return chatErrorResponse('interview response', error)
      }
    },
    { preset: 'api', byUser: true },
  ),
)
