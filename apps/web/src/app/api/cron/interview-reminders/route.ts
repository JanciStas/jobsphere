/**
 * Interview reminders (Vercel Cron, every 10 minutes).
 *
 * Picks SCHEDULED interviews in the next 24 hours, asks `dueReminders` which
 * reminder each one is owed, and sends it to the candidate and the internal
 * attendees. Each reminder is claimed with a conditional update
 * (`...SentAt IS NULL` → now) *before* sending, so two overlapping runs can never
 * both send it: only the run whose update matched a row proceeds.
 *
 * Claim-then-send means a crash between the two loses that one reminder rather
 * than duplicating it — for a courtesy e-mail, the right side to fail on.
 */

import { NextResponse } from 'next/server'
import { requireCronAuth, CronAuthError } from '@/lib/jobs/cron-auth'
import { withRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { runInterviewReminders } from '@/lib/interviews/reminder-runner'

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
      const result = await runInterviewReminders()
      if (result.claimed > 0) logger.info('Interview reminders sent', { ...result })
      return NextResponse.json({ ok: true, ...result })
    } catch (error) {
      logger.error('Interview reminder cron failed', {
        error: error instanceof Error ? error.name : 'unknown',
      })
      return NextResponse.json({ ok: false, error: 'Reminder run failed' }, { status: 500 })
    }
  },
  { preset: 'strict' },
)
