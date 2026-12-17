/**
 * GET — total unread chat messages of the caller (navigation badge).
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { withRateLimit } from '@/lib/rate-limit'
import { unreadTotal } from '@/lib/messaging/service'
import { isChatSchemaMissing, chatErrorResponse, unauthorized } from '@/lib/messaging/http'

export const GET = withRateLimit(
  async () => {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return unauthorized()
    try {
      return NextResponse.json({ unread: await unreadTotal(userId) })
    } catch (error) {
      // The badge must not break the navigation while the migration is pending.
      if (isChatSchemaMissing(error)) return NextResponse.json({ unread: 0 })
      return chatErrorResponse('unread count', error)
    }
  },
  { preset: 'api', byUser: true },
)
