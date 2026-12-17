/**
 * iCalendar (RFC 5545) output for a single interview.
 *
 * Two flavours of the same VEVENT:
 *  - METHOD:REQUEST / METHOD:CANCEL — attached to the invitation e-mails, so mail
 *    clients offer "add to calendar" and later update or remove the same event
 *    (same UID, higher SEQUENCE).
 *  - METHOD:PUBLISH — the plain download from /api/interviews/[id]/ics.
 *
 * Every value that reaches the file is user-supplied at some point (job title,
 * address, meeting link), so TEXT values are escaped per RFC 5545 §3.3.11 and
 * CR/LF can never start a new property. Lines are folded at 75 octets (§3.1)
 * without splitting a UTF-8 sequence — Slovak diacritics are two bytes each.
 */

export type IcsMethod = 'REQUEST' | 'PUBLISH' | 'CANCEL'

export interface IcsEventInput {
  /** Interview id — the UID is derived from it so updates replace the same event. */
  id: string
  start: Date
  /** Minutes; defaults to 60 when the interview has no duration. */
  durationMin?: number | null
  summary: string
  description?: string | null
  location?: string | null
  url?: string | null
  /** Monotonic revision counter (RFC 5545 SEQUENCE). */
  sequence?: number
  canceled?: boolean
  organizer?: { name?: string | null; email: string } | null
  attendee?: { name?: string | null; email: string } | null
  /** Override for tests; defaults to now. */
  stamp?: Date
}

const DEFAULT_DURATION_MIN = 60
const UID_DOMAIN = 'jobsphere.eu'

/** UTC basic format: 20261217T090000Z */
export function formatIcsDate(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma and newlines. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

/** Strips control characters (incl. CR/LF) from a value that is not TEXT-escaped. */
function stripControls(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]/g, '')
}

/** Quoted parameter value (CN=...) — DQUOTE is not allowed inside, so drop it. */
function paramValue(value: string): string {
  return `"${stripControls(value).replace(/"/g, '')}"`
}

/** Only http(s) URLs are ever written as URL properties or links. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

/**
 * Folds a content line to at most 75 octets per physical line; continuation lines
 * start with a single space (which counts toward their 75).
 */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return line

  const parts: string[] = []
  let current = ''
  let currentBytes = 0
  let limit = 75
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (currentBytes + bytes > limit) {
      parts.push(current)
      current = ''
      currentBytes = 0
      limit = 74 // the leading space takes one octet
    }
    current += char
    currentBytes += bytes
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export function buildInterviewIcs(input: IcsEventInput, method: IcsMethod): string {
  const start = input.start
  const end = new Date(start.getTime() + (input.durationMin || DEFAULT_DURATION_MIN) * 60_000)
  const url = safeHttpUrl(input.url)
  const canceled = method === 'CANCEL' || input.canceled === true
  const location = input.location?.trim() || url

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//JobSphere//Interviews//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${method}`,
    'BEGIN:VEVENT',
    `UID:interview-${stripControls(input.id)}@${UID_DOMAIN}`,
    `DTSTAMP:${formatIcsDate(input.stamp ?? new Date())}`,
    `DTSTART:${formatIcsDate(start)}`,
    `DTEND:${formatIcsDate(end)}`,
    `SEQUENCE:${Math.max(0, Math.floor(input.sequence ?? 0))}`,
    `SUMMARY:${escapeIcsText(input.summary)}`,
  ]
  if (location) lines.push(`LOCATION:${escapeIcsText(location)}`)
  if (url) lines.push(`URL:${stripControls(url)}`)
  if (input.description) lines.push(`DESCRIPTION:${escapeIcsText(input.description)}`)
  if (input.organizer?.email) {
    const cn = input.organizer.name ? `;CN=${paramValue(input.organizer.name)}` : ''
    lines.push(`ORGANIZER${cn}:mailto:${stripControls(input.organizer.email)}`)
  }
  if (method !== 'PUBLISH' && input.attendee?.email) {
    const cn = input.attendee.name ? `;CN=${paramValue(input.attendee.name)}` : ''
    lines.push(
      `ATTENDEE${cn};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE:mailto:${stripControls(input.attendee.email)}`,
    )
  }
  lines.push(`STATUS:${canceled ? 'CANCELLED' : 'CONFIRMED'}`)
  lines.push('TRANSP:OPAQUE')
  if (!canceled) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder',
      'TRIGGER:-PT30M',
      'END:VALARM',
    )
  }
  lines.push('END:VEVENT', 'END:VCALENDAR')

  return lines.map(foldLine).join('\r\n') + '\r\n'
}

/**
 * SEQUENCE for an interview: seconds since it was created, taken at its last
 * update — grows with every edit and stays well inside a 32-bit integer.
 */
export function interviewSequence(createdAt: Date, updatedAt: Date): number {
  return Math.max(0, Math.floor((updatedAt.getTime() - createdAt.getTime()) / 1000))
}
