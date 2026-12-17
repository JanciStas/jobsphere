/**
 * Pure helpers behind the interview action buttons (components/interviews/interview-actions.tsx).
 * No React / Prisma, so they run on both sides of the server/client boundary and in unit tests.
 */

/** `Interview.durationMin` is optional; the schedule dialog defaults to an hour. */
export const DEFAULT_INTERVIEW_DURATION_MIN = 60

/** "Join" is highlighted from this many minutes before the start. */
export const JOIN_WINDOW_MIN = 15

const MINUTE = 60_000

/**
 *  - upcoming: more than JOIN_WINDOW_MIN minutes before the start
 *  - soon:     inside the join window, before the start
 *  - live:     between the start and the end (scheduledAt + duration)
 *  - ended:    at or after the end
 */
export type InterviewPhase = 'upcoming' | 'soon' | 'live' | 'ended'

function toMs(value: Date | string | number): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime()
}

export function interviewEnd(
  scheduledAt: Date | string | number,
  durationMin?: number | null,
): Date {
  const minutes = durationMin && durationMin > 0 ? durationMin : DEFAULT_INTERVIEW_DURATION_MIN
  return new Date(toMs(scheduledAt) + minutes * MINUTE)
}

export function getInterviewPhase(
  now: Date | string | number,
  scheduledAt: Date | string | number,
  durationMin?: number | null,
): InterviewPhase {
  const nowMs = toMs(now)
  const startMs = toMs(scheduledAt)
  if (nowMs >= interviewEnd(startMs, durationMin).getTime()) return 'ended'
  if (nowMs >= startMs) return 'live'
  if (nowMs >= startMs - JOIN_WINDOW_MIN * MINUTE) return 'soon'
  return 'upcoming'
}

/** Time left until the start in the most readable unit, or null once it has started. */
export function startsIn(
  now: Date | string | number,
  scheduledAt: Date | string | number,
): { unit: 'minute' | 'hour' | 'day'; value: number } | null {
  const diffMin = (toMs(scheduledAt) - toMs(now)) / MINUTE
  if (diffMin <= 0) return null
  if (diffMin < 60) return { unit: 'minute', value: Math.ceil(diffMin) }
  if (diffMin < 60 * 24) return { unit: 'hour', value: Math.floor(diffMin / 60) }
  return { unit: 'day', value: Math.floor(diffMin / (60 * 24)) }
}

/** Google Maps search link for a free-text address. */
export function mapsSearchUrl(location?: string | null): string | null {
  const query = location?.trim()
  if (!query) return null
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

/**
 * The meeting link is recruiter-entered and only validated as "a URL" by the API, which also
 * accepts `javascript:` / `data:` URLs. Render it as a link only when it is http(s).
 */
export function safeMeetingUrl(url?: string | null): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

/** `tel:` link from a human-formatted phone number (digits and a leading +). */
export function telHref(phone?: string | null): string | null {
  if (!phone) return null
  const trimmed = phone.trim()
  const digits = trimmed.replace(/[^\d]/g, '')
  if (digits.length < 3) return null
  return `tel:${trimmed.startsWith('+') ? '+' : ''}${digits}`
}
