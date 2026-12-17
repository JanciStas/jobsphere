/**
 * Messaging (candidate <-> company / agency chat): shared, client-safe constants and
 * pure helpers. No Prisma or server imports here — the chat UI imports this file.
 */

import { z } from 'zod'

export const MESSAGE_MAX_LENGTH = 5000
export const SNIPPET_MAX_LENGTH = 200

/** Allowed values of User.messageDigestMinutes (0 = never e-mail). */
export const DIGEST_MINUTE_OPTIONS = [0, 15, 30, 60, 180] as const
export type DigestMinutes = (typeof DIGEST_MINUTE_OPTIONS)[number]

export const MESSAGE_KINDS = ['TEXT', 'INTERVIEW_PROPOSAL', 'SYSTEM'] as const
export type MessageKind = (typeof MESSAGE_KINDS)[number]

/** Which portal a conversation list is requested for. */
export const CHAT_PORTALS = ['candidate', 'employer', 'agency'] as const
export type ChatPortal = (typeof CHAT_PORTALS)[number]

/** Path of the messages page of a portal, without the locale prefix. */
export function messagesPath(portal: ChatPortal): string {
  if (portal === 'candidate') return '/dashboard/messages'
  if (portal === 'agency') return '/agency/messages'
  return '/employer/messages'
}

/** Message body: plain text, trimmed, 1–5000 characters. Stored raw, escaped on render. */
export const messageBodySchema = z
  .string()
  .transform((s) => s.trim())
  .pipe(z.string().min(1).max(MESSAGE_MAX_LENGTH))

export const sendMessageSchema = z.object({ body: messageBodySchema }).strict()

export const createConversationSchema = z
  .object({ applicationId: z.string().min(1).max(64) })
  .strict()

export const digestPreferenceSchema = z
  .object({
    messageDigestMinutes: z
      .number()
      .int()
      .refine((n) => (DIGEST_MINUTE_OPTIONS as readonly number[]).includes(n), {
        message: 'Unsupported digest interval',
      }),
  })
  .strict()

export const INTERVIEW_RESPONSE_ACTIONS = ['CONFIRM', 'RESCHEDULE'] as const
export type InterviewResponseAction = (typeof INTERVIEW_RESPONSE_ACTIONS)[number]

export const interviewResponseSchema = z
  .object({
    action: z.enum(INTERVIEW_RESPONSE_ACTIONS),
    note: z
      .string()
      .transform((s) => s.trim())
      .pipe(z.string().max(1000))
      .optional(),
  })
  .strict()

export const interviewProposalSchema = z.object({ interviewId: z.string().min(1).max(64) }).strict()

/** Payload stored (as JSON) in the body of a SYSTEM message — no schema change needed. */
export interface InterviewResponsePayload {
  event: 'INTERVIEW_RESPONSE'
  action: InterviewResponseAction
  note?: string
}

export function serializeInterviewResponse(action: InterviewResponseAction, note?: string): string {
  const payload: InterviewResponsePayload = { event: 'INTERVIEW_RESPONSE', action }
  if (note) payload.note = note
  return JSON.stringify(payload)
}

/** Parses a SYSTEM message body; anything unrecognized yields null (rendered generically). */
export function parseSystemPayload(body: string): InterviewResponsePayload | null {
  try {
    const value = JSON.parse(body) as Partial<InterviewResponsePayload> | null
    if (
      value &&
      value.event === 'INTERVIEW_RESPONSE' &&
      (INTERVIEW_RESPONSE_ACTIONS as readonly string[]).includes(value.action as string)
    ) {
      return {
        event: 'INTERVIEW_RESPONSE',
        action: value.action as InterviewResponseAction,
        ...(typeof value.note === 'string' && value.note ? { note: value.note } : {}),
      }
    }
  } catch {
    // not JSON
  }
  return null
}

/** Single-line plain-text snippet (whitespace collapsed), at most `max` characters. */
export function makeSnippet(text: string, max = SNIPPET_MAX_LENGTH): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  return `${flat.slice(0, max - 1).trimEnd()}…`
}

export type TextSegment = { type: 'text'; value: string } | { type: 'link'; value: string }

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi
const TRAILING_PUNCTUATION = /[.,;:!?)\]}]+$/

/**
 * Splits plain text into text and link segments. Only http(s) URLs become links; the
 * renderer outputs segments as React text nodes / <a> elements, so nothing is ever
 * injected as HTML. Trailing punctuation (".", ")", …) stays outside the link.
 */
export function linkifySegments(text: string): TextSegment[] {
  const segments: TextSegment[] = []
  let last = 0
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0
    let url = match[0]
    const trailing = url.match(TRAILING_PUNCTUATION)?.[0] ?? ''
    if (trailing) url = url.slice(0, url.length - trailing.length)
    if (!isSafeHttpUrl(url)) continue
    if (start > last) segments.push({ type: 'text', value: text.slice(last, start) })
    segments.push({ type: 'link', value: url })
    last = start + url.length
  }
  if (last < text.length) segments.push({ type: 'text', value: text.slice(last) })
  return segments
}

function isSafeHttpUrl(candidate: string): boolean {
  try {
    const url = new URL(candidate)
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname)
  } catch {
    return false
  }
}
