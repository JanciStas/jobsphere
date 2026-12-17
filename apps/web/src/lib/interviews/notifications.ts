/**
 * Interview e-mails and in-app notifications.
 *
 * Creating, moving or cancelling an interview used to change a stage and write an
 * activity row — nobody was told. This module tells the candidate and every
 * internal attendee (creator + invited colleagues), each in their own language,
 * with an .ics invite attached so the slot lands in their calendar.
 *
 * Rules that matter:
 *  - Best-effort. Every exported function resolves, never rejects: a failed mail
 *    must not turn a successfully saved interview into a 500.
 *  - Internal `notes` never reach the candidate.
 *  - Every user-supplied value is HTML-escaped; links are emitted only for
 *    http(s) URLs (a `javascript:` meeting "URL" passes z.string().url()).
 *  - Internal recipients are re-checked against the interview's organisation —
 *    `invitedUserIds` is free input and must not leak candidate data to an
 *    arbitrary account.
 *  - Logs carry ids only, never addresses or names.
 */

import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { escapeHtml, sendEmail } from '@/lib/email'
import { notify } from '@/lib/notifications'
import { buildInterviewIcs, interviewSequence, safeHttpUrl, type IcsMethod } from './ics'

export type InterviewEventKind =
  | 'scheduled'
  | 'updated'
  | 'canceled'
  | 'reminderDay'
  | 'reminderHour'

export interface NotifyOptions {
  /** The user who caused the event; they get the e-mail but no in-app notification. */
  actorUserId?: string
}

export const INTERVIEW_TIME_ZONE = 'Europe/Bratislava'
const SUPPORTED_LOCALES = ['sk', 'en', 'de', 'cs', 'pl'] as const
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]
const DEFAULT_LOCALE: SupportedLocale = 'sk'

type Messages = { [key: string]: string | Messages }

// ---------------------------------------------------------------------------
// Translation
// ---------------------------------------------------------------------------

export function normalizeLocale(value: string | null | undefined): SupportedLocale {
  const short = (value ?? '').toLowerCase().slice(0, 2)
  return (SUPPORTED_LOCALES as readonly string[]).includes(short)
    ? (short as SupportedLocale)
    : DEFAULT_LOCALE
}

const catalogCache = new Map<SupportedLocale, Messages>()

async function loadCatalog(locale: SupportedLocale): Promise<Messages> {
  const cached = catalogCache.get(locale)
  if (cached) return cached
  const all = (await import(`../../../messages/${locale}.json`)).default as Messages
  const ns = (all.interviewEmails ?? {}) as Messages
  catalogCache.set(locale, ns)
  return ns
}

export type Translate = (key: string, values?: Record<string, string | number>) => string

function lookup(messages: Messages, key: string): string | undefined {
  let node: string | Messages | undefined = messages
  for (const part of key.split('.')) {
    if (!node || typeof node === 'string') return undefined
    node = node[part]
  }
  return typeof node === 'string' ? node : undefined
}

export async function getInterviewTranslator(locale: string): Promise<Translate> {
  const loc = normalizeLocale(locale)
  const primary = await loadCatalog(loc)
  const fallback = loc === DEFAULT_LOCALE ? primary : await loadCatalog(DEFAULT_LOCALE)
  return (key, values) => {
    const template = lookup(primary, key) ?? lookup(fallback, key) ?? key
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      values && name in values ? String(values[name]) : match,
    )
  }
}

// ---------------------------------------------------------------------------
// Rendering (pure)
// ---------------------------------------------------------------------------

export interface InterviewEmailInput {
  kind: InterviewEventKind
  audience: 'candidate' | 'internal'
  locale: string
  recipientName?: string | null
  company: string
  jobTitle: string
  candidateName: string
  type: string
  scheduledAt: Date
  durationMin?: number | null
  location?: string | null
  meetingUrl?: string | null
  /** Who the candidate asks for at reception (ONSITE). */
  receptionName?: string | null
  candidatePhone?: string | null
  /** Internal notes — rendered for the internal audience only. */
  notes?: string | null
}

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

export function formatInterviewDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(normalizeLocale(locale), {
    timeZone: INTERVIEW_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function googleMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}

/** Subjects are a mail header — keep them single-line whatever the input. */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

export function renderInterviewEmail(input: InterviewEmailInput, t: Translate): RenderedEmail {
  const e = escapeHtml
  const isCandidate = input.audience === 'candidate'
  const vars = {
    company: input.company,
    jobTitle: input.jobTitle,
    candidate: input.candidateName,
  }
  // Escaped copies for HTML — the message templates themselves are trusted.
  const htmlVars = {
    company: `<strong>${e(input.company)}</strong>`,
    jobTitle: `<strong>${e(input.jobTitle)}</strong>`,
    candidate: `<strong>${e(input.candidateName)}</strong>`,
  }
  const when = formatInterviewDate(input.scheduledAt, input.locale)
  const meetingUrl = safeHttpUrl(input.meetingUrl)
  const location = input.location?.trim() || null
  const canceled = input.kind === 'canceled'

  const subject = oneLine(t(`subject.${input.kind}`, vars))
  const greeting = input.recipientName
    ? t('greetingNamed', { name: input.recipientName })
    : t('greeting')
  const introKey = `${isCandidate ? 'introCandidate' : 'introInternal'}.${input.kind}`

  const html: string[] = []
  const text: string[] = []

  html.push(`<p>${e(greeting)}</p>`)
  text.push(greeting, '')
  html.push(`<p>${t(introKey, htmlVars)}</p>`)
  text.push(t(introKey, vars), '')

  // Details table
  const rows: Array<[string, string, string]> = [] // label, html, text
  rows.push([
    t('labels.when'),
    `${e(when)} <span style="color:#6b7280">(${e(t('labels.timezone'))})</span>`,
    `${when} (${t('labels.timezone')})`,
  ])
  if (input.durationMin) {
    const d = t('labels.durationValue', { minutes: input.durationMin })
    rows.push([t('labels.duration'), e(d), d])
  }
  const typeLabel = t(`types.${input.type}`)
  rows.push([t('labels.type'), e(typeLabel), typeLabel])
  if (!isCandidate) {
    rows.push([t('labels.candidate'), e(input.candidateName), input.candidateName])
  }
  if (!canceled && input.type === 'VIDEO' && meetingUrl) {
    rows.push([
      t('labels.meetingLink'),
      `<a href="${e(meetingUrl)}">${e(meetingUrl)}</a>`,
      meetingUrl,
    ])
  }
  if (!canceled && input.type === 'ONSITE' && location) {
    const maps = googleMapsUrl(location)
    rows.push([
      t('labels.address'),
      `${e(location)}<br><a href="${e(maps)}">${e(t('onsite.map'))}</a>`,
      `${location} — ${maps}`,
    ])
  }
  if (!canceled && input.type === 'PHONE' && !isCandidate && input.candidatePhone) {
    rows.push([t('labels.phone'), e(input.candidatePhone), input.candidatePhone])
  }

  html.push(
    '<table style="border-collapse:collapse;margin:16px 0">' +
      rows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:4px 16px 4px 0;color:#6b7280;vertical-align:top">${e(label)}</td><td style="padding:4px 0">${value}</td></tr>`,
        )
        .join('') +
      '</table>',
  )
  for (const [label, , value] of rows) text.push(`${label}: ${value}`)
  text.push('')

  // Type-specific guidance for the candidate
  if (isCandidate && !canceled) {
    if (input.type === 'VIDEO') {
      if (meetingUrl) {
        html.push(
          `<p><a href="${e(meetingUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">${e(t('video.join'))}</a></p>`,
        )
      }
      const items = ['camera', 'internet', 'quiet', 'headphones', 'early', 'cv'].map((k) =>
        t(`video.${k}`),
      )
      html.push(
        `<p><strong>${e(t('video.checklistTitle'))}</strong></p><ul>${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`,
      )
      text.push(t('video.checklistTitle'), ...items.map((i) => `- ${i}`), '')
    } else if (input.type === 'ONSITE') {
      const bring = [t('onsite.bringId'), t('onsite.bringCv')]
      const reception = input.receptionName
        ? t('onsite.reception', { name: input.receptionName })
        : t('onsite.receptionGeneric')
      const arrive = t('onsite.arrive')
      html.push(
        `<p><strong>${e(t('onsite.bringTitle'))}</strong></p><ul>${bring.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`,
        `<p>${e(reception)}<br>${e(arrive)}</p>`,
      )
      text.push(t('onsite.bringTitle'), ...bring.map((i) => `- ${i}`), reception, arrive, '')
    } else if (input.type === 'PHONE') {
      const call = input.candidatePhone
        ? t('phone.callYou', { phone: input.candidatePhone })
        : t('phone.callYouNoNumber')
      const quiet = t('phone.quiet')
      html.push(`<p>${e(call)}<br>${e(quiet)}</p>`)
      text.push(call, quiet, '')
    }
  }

  if (!isCandidate && input.notes) {
    html.push(
      `<p><strong>${e(t('labels.notes'))}:</strong><br>${e(input.notes).replace(/\n/g, '<br>')}</p>`,
    )
    text.push(`${t('labels.notes')}:`, input.notes, '')
  }

  const calendarNote = t('calendarNote')
  html.push(`<p style="color:#6b7280">${e(calendarNote)}</p>`)
  text.push(calendarNote, '')

  const signoff = t('signoff')
  const sender = isCandidate ? input.company : 'JobSphere'
  html.push(`<p>${e(signoff)},<br>${e(sender)}</p>`)
  text.push(`${signoff},`, sender, '')

  const footer = t('footer')
  html.push(`<p style="color:#9ca3af;font-size:12px">${e(footer)}</p>`)
  text.push(footer)

  return {
    subject,
    html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;line-height:1.6;color:#111827"><div style="max-width:600px;margin:0 auto;padding:20px">${html.join('\n')}</div></body></html>`,
    text: text.join('\n'),
  }
}

// ---------------------------------------------------------------------------
// Delivery
// ---------------------------------------------------------------------------

const SENDER_EMAIL_FALLBACK = 'noreply@jobsphere.app'

function senderAddress(): string {
  const from = process.env.EMAIL_FROM || SENDER_EMAIL_FALLBACK
  const match = from.match(/<([^>]+)>/)
  return (match ? match[1] : from).trim()
}

function icsMethod(kind: InterviewEventKind): IcsMethod {
  return kind === 'canceled' ? 'CANCEL' : 'REQUEST'
}

async function loadInterview(interviewId: string) {
  return prisma.interview.findUnique({
    where: { id: interviewId },
    include: {
      application: {
        select: {
          id: true,
          job: { select: { title: true, organization: { select: { name: true } } } },
          candidate: {
            select: {
              userId: true,
              user: { select: { id: true, email: true, name: true, locale: true, phone: true } },
              contacts: {
                select: { fullName: true, email: true, phone: true, primaryLocale: true },
                take: 1,
              },
            },
          },
        },
      },
    },
  })
}

interface Recipient {
  audience: 'candidate' | 'internal'
  userId: string | null
  email: string | null
  name: string | null
  locale: string
}

/**
 * Sends one interview event to everyone concerned. Never throws.
 */
export async function notifyInterviewEvent(
  kind: InterviewEventKind,
  interviewId: string,
  opts: NotifyOptions = {},
): Promise<{ sent: number; failed: number }> {
  const summary = { sent: 0, failed: 0 }
  try {
    const interview = await loadInterview(interviewId)
    if (!interview) return summary

    const app = interview.application
    const company = app.job.organization?.name ?? ''
    const jobTitle = app.job.title
    const contact = app.candidate.contacts[0]
    const candidateUser = app.candidate.user
    const candidateEmail = candidateUser?.email || contact?.email || null
    const candidatePhone = contact?.phone || candidateUser?.phone || null

    const attendeeIds = Array.from(
      new Set([interview.createdBy, ...(interview.invitedUserIds ?? [])].filter(Boolean)),
    )
    const internalUsers = attendeeIds.length
      ? await prisma.user.findMany({
          where: {
            id: { in: attendeeIds },
            organizations: { some: { orgId: interview.orgId, deletedAt: null } },
          },
          select: { id: true, email: true, name: true, locale: true },
        })
      : []
    const creator = internalUsers.find((u) => u.id === interview.createdBy)

    const recipients: Recipient[] = []
    if (candidateEmail || candidateUser) {
      recipients.push({
        audience: 'candidate',
        userId: candidateUser?.id ?? null,
        email: candidateEmail,
        name: contact?.fullName || candidateUser?.name || null,
        locale: candidateUser?.locale || contact?.primaryLocale || DEFAULT_LOCALE,
      })
    }
    for (const u of internalUsers) {
      // The candidate's own account is never treated as an internal attendee.
      if (candidateUser && u.id === candidateUser.id) continue
      recipients.push({
        audience: 'internal',
        userId: u.id,
        email: u.email,
        name: u.name,
        locale: u.locale || DEFAULT_LOCALE,
      })
    }

    const sequence = interviewSequence(interview.createdAt, interview.updatedAt)

    for (const r of recipients) {
      try {
        const t = await getInterviewTranslator(r.locale)
        const candidateName = contact?.fullName || candidateUser?.name || t('candidateFallback')
        const rendered = renderInterviewEmail(
          {
            kind,
            audience: r.audience,
            locale: r.locale,
            recipientName: r.name,
            company,
            jobTitle,
            candidateName,
            type: interview.type,
            scheduledAt: interview.scheduledAt,
            durationMin: interview.durationMin,
            location: interview.location,
            meetingUrl: interview.meetingUrl,
            receptionName: creator?.name ?? null,
            candidatePhone,
            notes: r.audience === 'internal' ? interview.notes : null,
          },
          t,
        )

        if (r.userId && r.userId !== opts.actorUserId) {
          await notify({
            userId: r.userId,
            type: 'INTERVIEW_SCHEDULED',
            title: t(`notificationTitle.${kind}`),
            body: t('notificationBody', {
              who: r.audience === 'candidate' ? company : candidateName,
              jobTitle,
              when: formatInterviewDate(interview.scheduledAt, r.locale),
            }),
            data: {
              interviewId: interview.id,
              applicationId: app.id,
              event: kind,
            },
          })
        }

        if (!r.email) continue

        const ics = buildInterviewIcs(
          {
            id: interview.id,
            start: interview.scheduledAt,
            durationMin: interview.durationMin,
            summary:
              r.audience === 'candidate'
                ? t('icsSummaryCandidate', { jobTitle, company })
                : t('icsSummaryInternal', { candidate: candidateName, jobTitle }),
            description: rendered.text,
            location: interview.type === 'VIDEO' ? null : interview.location,
            url: interview.type === 'VIDEO' ? interview.meetingUrl : null,
            sequence,
            canceled: interview.status === 'CANCELED' || kind === 'canceled',
            organizer: { name: company || 'JobSphere', email: senderAddress() },
            attendee: { name: r.name, email: r.email },
          },
          icsMethod(kind),
        )

        const result = await sendEmail({
          to: r.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          throwOnError: false,
          attachments: [
            {
              filename: 'interview.ics',
              content: ics,
              contentType: `text/calendar; charset=utf-8; method=${icsMethod(kind)}`,
            },
          ],
        })
        if (result.success) summary.sent++
        else summary.failed++
      } catch (error) {
        summary.failed++
        logger.warn('Interview e-mail failed', {
          interviewId,
          event: kind,
          audience: r.audience,
          error: error instanceof Error ? error.name : 'unknown',
        })
      }
    }
  } catch (error) {
    logger.warn('Interview notification failed', {
      interviewId,
      event: kind,
      error: error instanceof Error ? error.name : 'unknown',
    })
  }
  return summary
}

export function notifyInterviewScheduled(interviewId: string, opts?: NotifyOptions) {
  return notifyInterviewEvent('scheduled', interviewId, opts)
}

export function notifyInterviewUpdated(interviewId: string, opts?: NotifyOptions) {
  return notifyInterviewEvent('updated', interviewId, opts)
}

export function notifyInterviewCanceled(interviewId: string, opts?: NotifyOptions) {
  return notifyInterviewEvent('canceled', interviewId, opts)
}

export function notifyInterviewReminder(interviewId: string, kind: 'DAY_BEFORE' | 'HOUR_BEFORE') {
  return notifyInterviewEvent(kind === 'DAY_BEFORE' ? 'reminderDay' : 'reminderHour', interviewId)
}

/**
 * Whether a PATCH changed anything the attendees need to hear about.
 */
export function interviewChangedMaterially(
  before: {
    scheduledAt: Date
    durationMin: number | null
    type: string
    location: string | null
    meetingUrl: string | null
  },
  after: typeof before,
): boolean {
  return (
    before.scheduledAt.getTime() !== after.scheduledAt.getTime() ||
    (before.durationMin ?? null) !== (after.durationMin ?? null) ||
    before.type !== after.type ||
    (before.location ?? null) !== (after.location ?? null) ||
    (before.meetingUrl ?? null) !== (after.meetingUrl ?? null)
  )
}
