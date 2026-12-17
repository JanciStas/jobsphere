/**
 * Sends the interview reminders that are due now. Used by
 * /api/cron/interview-reminders; see that route for the claim-then-send rationale.
 */

import { prisma } from '@/lib/prisma'
import { dueReminders, DAY_BEFORE_WINDOW_MS } from './reminders'
import { notifyInterviewReminder } from './notifications'

const BATCH_LIMIT = 500

export async function runInterviewReminders(now: Date = new Date()) {
  const rows = await prisma.interview.findMany({
    where: {
      status: 'SCHEDULED',
      scheduledAt: { gt: now, lte: new Date(now.getTime() + DAY_BEFORE_WINDOW_MS) },
      OR: [{ reminderDayBeforeSentAt: null }, { reminderHourBeforeSentAt: null }],
    },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      reminderDayBeforeSentAt: true,
      reminderHourBeforeSentAt: true,
    },
    orderBy: { scheduledAt: 'asc' },
    take: BATCH_LIMIT,
  })

  let claimed = 0
  let skipped = 0
  for (const due of dueReminders(now, rows)) {
    const field = due.kind === 'DAY_BEFORE' ? 'reminderDayBeforeSentAt' : 'reminderHourBeforeSentAt'
    const claim = await prisma.interview.updateMany({
      where: { id: due.interviewId, status: 'SCHEDULED', [field]: null },
      data: { [field]: now },
    })
    if (claim.count !== 1) {
      skipped++
      continue
    }
    claimed++
    await notifyInterviewReminder(due.interviewId, due.kind)
  }

  return { checked: rows.length, claimed, skipped }
}
