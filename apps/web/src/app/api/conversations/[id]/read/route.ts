/**
 * POST — mark the conversation as read up to now for the caller.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { getConversationAccess } from '@/lib/messaging/access'
import { markRead } from '@/lib/messaging/service'
import {
  chatErrorResponse,
  notFound,
  readParam,
  unauthorized,
  type RouteContext,
} from '@/lib/messaging/http'

export const POST = withCsrfProtection(
  withRateLimit(
    async (_request: Request, context?: RouteContext) => {
      const session = await auth()
      const userId = session?.user?.id
      if (!userId) return unauthorized()
      const id = await readParam(context, 'id')
      if (!id) return notFound()
      try {
        const found = await getConversationAccess(userId, id)
        if (!found) return notFound()
        await markRead(id, userId)
        return NextResponse.json({ ok: true })
      } catch (error) {
        return chatErrorResponse('mark read', error)
      }
    },
    { preset: 'api', byUser: true },
  ),
)
