/**
 * GET — header data of one conversation (other party, job, which side the caller is on).
 * 404 for unknown and foreign conversations alike.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { withRateLimit } from '@/lib/rate-limit'
import { getConversationAccess } from '@/lib/messaging/access'
import { getConversationSummary } from '@/lib/messaging/service'
import {
  chatErrorResponse,
  notFound,
  readParam,
  unauthorized,
  type RouteContext,
} from '@/lib/messaging/http'

export const GET = withRateLimit(
  async (_request: Request, context?: RouteContext) => {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return unauthorized()
    const id = await readParam(context, 'id')
    if (!id) return notFound()
    try {
      const found = await getConversationAccess(userId, id)
      if (!found) return notFound()
      const conversation = await getConversationSummary(id, userId, found.access.side)
      return NextResponse.json({ conversation })
    } catch (error) {
      return chatErrorResponse('conversation summary', error)
    }
  },
  { preset: 'api', byUser: true },
)
