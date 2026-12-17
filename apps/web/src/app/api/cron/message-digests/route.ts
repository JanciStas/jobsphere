/**
 * Chat message digests, every 5 minutes (vercel.json).
 *
 * Users who were already e-mailed about a conversation hear about further unread
 * messages at most once per their `messageDigestMinutes` — one e-mail for all of them.
 */

import { NextResponse } from 'next/server'
import { runMessageDigests } from '@/lib/messaging/digest'
import { isChatSchemaMissing } from '@/lib/messaging/http'
import { requireCronAuth, CronAuthError } from '@/lib/jobs/cron-auth'
import { withRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

export const runtime = 'nodejs'
export const maxDuration = 300

export const GET = withRateLimit(
  async (request: Request) => {
    try {
      requireCronAuth(request)
    } catch (error) {
      if (error instanceof CronAuthError) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      throw error
    }

    try {
      const result = await runMessageDigests()
      return NextResponse.json({ ok: true, ...result })
    } catch (error) {
      if (isChatSchemaMissing(error)) {
        return NextResponse.json({ ok: true, skipped: 'messaging tables missing' })
      }
      logger.error('Message digest cron route failed', { error })
      return NextResponse.json({ ok: false, error: 'Message digest run failed' }, { status: 500 })
    }
  },
  { preset: 'strict' },
)
