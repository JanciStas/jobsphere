/**
 * Which interview reminders are due right now.
 *
 * Pure on purpose: the cron route (every 10 minutes) feeds it the candidate rows
 * and claims each result atomically before sending. All arithmetic is on absolute
 * instants (milliseconds), so a DST change between now and the interview cannot
 * shift a reminder — "24 hours before" is 24 real hours.
 *
 *  - DAY_BEFORE:  the interview is at most 24 h away but more than 2 h away
 *                 (a day-before mail that arrives 1 h before is just noise; the
 *                 hour-before reminder covers that window).
 *  - HOUR_BEFORE: the interview is at most 60 min away and still in the future.
 *
 * Each kind is sent once; the `...SentAt` column is the record of that.
 */

export type ReminderKind = 'DAY_BEFORE' | 'HOUR_BEFORE'

export interface ReminderCandidate {
  id: string
  status: string
  scheduledAt: Date
  reminderDayBeforeSentAt: Date | null
  reminderHourBeforeSentAt: Date | null
}

export interface DueReminder {
  interviewId: string
  kind: ReminderKind
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE

export const DAY_BEFORE_WINDOW_MS = 24 * HOUR
export const DAY_BEFORE_MIN_LEAD_MS = 2 * HOUR
export const HOUR_BEFORE_WINDOW_MS = 60 * MINUTE

export function dueReminders(now: Date, interviews: ReminderCandidate[]): DueReminder[] {
  const nowMs = now.getTime()
  const due: DueReminder[] = []

  for (const interview of interviews) {
    if (interview.status !== 'SCHEDULED') continue
    const lead = interview.scheduledAt.getTime() - nowMs
    if (!(lead > 0)) continue

    if (lead <= HOUR_BEFORE_WINDOW_MS) {
      if (!interview.reminderHourBeforeSentAt) {
        due.push({ interviewId: interview.id, kind: 'HOUR_BEFORE' })
      }
    } else if (lead > DAY_BEFORE_MIN_LEAD_MS && lead <= DAY_BEFORE_WINDOW_MS) {
      if (!interview.reminderDayBeforeSentAt) {
        due.push({ interviewId: interview.id, kind: 'DAY_BEFORE' })
      }
    }
  }

  return due
}
