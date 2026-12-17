/**
 * Messages of a conversation.
 * GET  ?before=<messageId> (older page) | ?after=<ISO date> (polling) — ascending.
 * POST { body } — send a plain-text message (trimmed, 1–5000 chars, stored raw).
 * Both sides (candidate, org member) — 404 for everybody else.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { getConversationAccess } from '@/lib/messaging/access'
import { sendMessageSchema } from '@/lib/messaging/constants'
import { getMessages, sendMessage } from '@/lib/messaging/service'
import {
  chatErrorResponse,
  limitSending,
  notFound,
  readParam,
  unauthorized,
  type RouteContext,
} from '@/lib/messaging/http'

export const GET = withRateLimit(
  async (request: Request, context?: RouteContext) => {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return unauthorized()
    const id = await readParam(context, 'id')
    if (!id) return notFound()

    const params = new URL(request.url).searchParams
    const before = params.get('before')
    const afterRaw = params.get('after')
    const after = afterRaw ? new Date(afterRaw) : undefined
    if ((after && Number.isNaN(after.getTime())) || (before && before.length > 64)) {
      return NextResponse.json({ error: 'Invalid cursor' }, { status: 400 })
    }

    try {
      const found = await getConversationAccess(userId, id)
      if (!found) return notFound()
      const result = await getMessages({
        conversationId: id,
        viewerId: userId,
        candidateUserId: found.conversation.candidateUserId,
        applicationId: found.conversation.applicationId,
        before: before ?? undefined,
        after,
      })
      return NextResponse.json(result)
    } catch (error) {
      return chatErrorResponse('list messages', error)
    }
  },
  { preset: 'api', byUser: true },
)

export const POST = withCsrfProtection(
  withRateLimit(
    async (request: Request, context?: RouteContext) => {
      const session = await auth()
      const userId = session?.user?.id
      if (!userId) return unauthorized()
      const id = await readParam(context, 'id')
      if (!id) return notFound()

      const body = await request.json().catch(() => null)
      const parsed = sendMessageSchema.safeParse(body)
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Message must be 1–5000 characters', code: 'INVALID_MESSAGE' },
          { status: 400 },
        )
      }

      try {
        const found = await getConversationAccess(userId, id)
        if (!found) return notFound()
        const limited = await limitSending(userId)
        if (limited) return limited

        const message = await sendMessage({
          conversation: found.conversation,
          senderId: userId,
          body: parsed.data.body,
        })
        return NextResponse.json({ message }, { status: 201 })
      } catch (error) {
        return chatErrorResponse('send message', error)
      }
    },
    { preset: 'api', byUser: true },
  ),
)
