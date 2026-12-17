/**
 * Chat e-mail preferences of the caller.
 * GET — { messageDigestMinutes }
 * PUT { messageDigestMinutes: 0 | 15 | 30 | 60 | 180 } (0 = never e-mail)
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { digestPreferenceSchema } from '@/lib/messaging/constants'
import { chatErrorResponse, unauthorized } from '@/lib/messaging/http'

export const GET = withRateLimit(
  async () => {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return unauthorized()
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { messageDigestMinutes: true },
      })
      if (!user) return unauthorized()
      return NextResponse.json({ messageDigestMinutes: user.messageDigestMinutes })
    } catch (error) {
      return chatErrorResponse('load preferences', error)
    }
  },
  { preset: 'api', byUser: true },
)

export const PUT = withCsrfProtection(
  withRateLimit(
    async (request: Request) => {
      const session = await auth()
      const userId = session?.user?.id
      if (!userId) return unauthorized()
      const body = await request.json().catch(() => null)
      const parsed = digestPreferenceSchema.safeParse(body)
      if (!parsed.success) {
        return NextResponse.json({ error: 'Invalid digest interval' }, { status: 400 })
      }
      try {
        await prisma.user.update({
          where: { id: userId },
          data: { messageDigestMinutes: parsed.data.messageDigestMinutes },
        })
        return NextResponse.json({ messageDigestMinutes: parsed.data.messageDigestMinutes })
      } catch (error) {
        return chatErrorResponse('save preferences', error)
      }
    },
    { preset: 'api', byUser: true },
  ),
)
