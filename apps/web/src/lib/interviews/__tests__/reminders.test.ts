import { describe, it, expect } from 'vitest'
import { dueReminders, type ReminderCandidate } from '../reminders'

const MIN = 60_000
const HOUR = 60 * MIN

function iv(now: Date, leadMs: number, over: Partial<ReminderCandidate> = {}): ReminderCandidate {
  return {
    id: 'i1',
    status: 'SCHEDULED',
    scheduledAt: new Date(now.getTime() + leadMs),
    reminderDayBeforeSentAt: null,
    reminderHourBeforeSentAt: null,
    ...over,
  }
}

const now = new Date('2026-12-17T10:00:00.000Z')

describe('dueReminders', () => {
  it('sends the day-before reminder inside 24 h but more than 2 h away', () => {
    expect(dueReminders(now, [iv(now, 24 * HOUR)])).toEqual([
      { interviewId: 'i1', kind: 'DAY_BEFORE' },
    ])
    expect(dueReminders(now, [iv(now, 2 * HOUR + 1)])).toEqual([
      { interviewId: 'i1', kind: 'DAY_BEFORE' },
    ])
  })

  it('does not send the day-before reminder too early or too late', () => {
    expect(dueReminders(now, [iv(now, 24 * HOUR + 1)])).toEqual([])
    expect(dueReminders(now, [iv(now, 2 * HOUR)])).toEqual([])
    expect(dueReminders(now, [iv(now, 90 * MIN)])).toEqual([])
  })

  it('sends the hour-before reminder within 60 minutes', () => {
    expect(dueReminders(now, [iv(now, 60 * MIN)])).toEqual([
      { interviewId: 'i1', kind: 'HOUR_BEFORE' },
    ])
    expect(dueReminders(now, [iv(now, 1)])).toEqual([{ interviewId: 'i1', kind: 'HOUR_BEFORE' }])
    expect(dueReminders(now, [iv(now, 60 * MIN + 1)])).toEqual([])
  })

  it('never reminds about past or current interviews', () => {
    expect(dueReminders(now, [iv(now, 0)])).toEqual([])
    expect(dueReminders(now, [iv(now, -5 * MIN)])).toEqual([])
  })

  it('skips canceled and done interviews', () => {
    expect(dueReminders(now, [iv(now, 30 * MIN, { status: 'CANCELED' })])).toEqual([])
    expect(dueReminders(now, [iv(now, 5 * HOUR, { status: 'DONE' })])).toEqual([])
  })

  it('does not resend a reminder that was already sent', () => {
    const sent = new Date(now.getTime() - HOUR)
    expect(dueReminders(now, [iv(now, 5 * HOUR, { reminderDayBeforeSentAt: sent })])).toEqual([])
    expect(dueReminders(now, [iv(now, 30 * MIN, { reminderHourBeforeSentAt: sent })])).toEqual([])
    // The day-before flag does not suppress the hour-before reminder.
    expect(dueReminders(now, [iv(now, 30 * MIN, { reminderDayBeforeSentAt: sent })])).toEqual([
      { interviewId: 'i1', kind: 'HOUR_BEFORE' },
    ])
  })

  it('uses real elapsed time across a DST change', () => {
    // Europe/Bratislava falls back on 2026-10-25 at 03:00 CEST -> 02:00 CET.
    // Interview at 09:00 local (08:00Z) on 25 Oct; 24 real hours before is 08:00Z on 24 Oct
    // (10:00 local CEST) — not 09:00 local the previous day.
    const interviewAt = new Date('2026-10-25T08:00:00.000Z')
    const rows = [{ ...iv(now, 0), scheduledAt: interviewAt }]
    expect(dueReminders(new Date('2026-10-24T07:59:00.000Z'), rows)).toEqual([])
    expect(dueReminders(new Date('2026-10-24T08:00:00.000Z'), rows)).toEqual([
      { interviewId: 'i1', kind: 'DAY_BEFORE' },
    ])
  })

  it('handles several interviews at once', () => {
    const rows = [
      iv(now, 30 * MIN, { id: 'a' }),
      iv(now, 10 * HOUR, { id: 'b' }),
      iv(now, 3 * 24 * HOUR, { id: 'c' }),
    ]
    expect(dueReminders(now, rows)).toEqual([
      { interviewId: 'a', kind: 'HOUR_BEFORE' },
      { interviewId: 'b', kind: 'DAY_BEFORE' },
    ])
  })
})
