/**
 * Chat conversations.
 * GET  ?portal=candidate|employer|agency — the caller's conversations with unread counts.
 * POST { applicationId } — open (get or create) the conversation of an application.
 *      404 for applications the caller may not see; 409 when the candidate has no account.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { CHAT_PORTALS, createConversationSchema, type ChatPortal } from '@/lib/messaging/constants'
import { getOrCreateConversation, listConversations } from '@/lib/messaging/service'
import { chatErrorResponse, notFound, unauthorized } from '@/lib/messaging/http'

export const GET = withRateLimit(
  async (request: Request) => {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return unauthorized()

    const portal = new URL(request.url).searchParams.get('portal') ?? 'candidate'
    if (!(CHAT_PORTALS as readonly string[]).includes(portal)) {
      return NextResponse.json({ error: 'Invalid portal' }, { status: 400 })
    }
    try {
      const conversations = await listConversations(userId, portal as ChatPortal)
      return NextResponse.json({ conversations })
    } catch (error) {
      return chatErrorResponse('list conversations', error)
    }
  },
  { preset: 'api', byUser: true },
)

export const POST = withCsrfProtection(
  withRateLimit(
    async (request: Request) => {
      const session = await auth()
      const userId = session?.user?.id
      if (!userId) return unauthorized()

      const body = await request.json().catch(() => null)
      const parsed = createConversationSchema.safeParse(body)
      if (!parsed.success) {
        return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
      }
      try {
        const result = await getOrCreateConversation(userId, parsed.data.applicationId)
        if (!result.ok) {
          if (result.reason === 'NO_CANDIDATE_ACCOUNT') {
            return NextResponse.json(
              { error: 'Candidate has no account', code: 'NO_CANDIDATE_ACCOUNT' },
              { status: 409 },
            )
          }
          return notFound()
        }
        return NextResponse.json({ conversationId: result.conversationId, side: result.side })
      } catch (error) {
        return chatErrorResponse('open conversation', error)
      }
    },
    { preset: 'api', byUser: true },
  ),
)
