/**
 * Who hears about a new chat message, and the immediate "first message" e-mail.
 *
 * Org side (when the candidate writes): application.assignedTo, else job.assignedRecruiterId,
 * else the job creator, else every ORG_ADMIN — each only while still an active member —
 * plus every org user who already wrote in the conversation.
 * Candidate side (when the org writes): the candidate's user account.
 * The sender is never a recipient.
 *
 * Every recipient gets a ConversationRead row (that row is what makes a conversation count
 * towards their unread badge and digest). The first message a recipient is told about
 * (lastEmailedAt still null) is e-mailed immediately; later ones go out in the digest
 * (/api/cron/message-digests).
 */

import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { sendEmail } from '@/lib/email'
import { makeSnippet, parseSystemPayload, type ChatPortal } from './constants'
import { getChatTranslator, type ChatTranslator } from './i18n'
import { conversationUrl, renderChatEmail } from './email-template'

export interface Recipient {
  userId: string
  portal: ChatPortal
}

function portalForRole(role: string | null | undefined): ChatPortal {
  return role === 'AGENCY' ? 'agency' : 'employer'
}

/** Org-side recipients of a conversation (active members only). */
export async function resolveOrgRecipients(input: {
  conversationId: string
  applicationId: string
  orgId: string
  candidateUserId: string
}): Promise<Recipient[]> {
  const application = await prisma.application.findUnique({
    where: { id: input.applicationId },
    select: {
      assignedTo: true,
      job: { select: { assignedRecruiterId: true, createdBy: true } },
    },
  })

  const writers = await prisma.message.findMany({
    where: { conversationId: input.conversationId, senderId: { not: input.candidateUserId } },
    distinct: ['senderId'],
    select: { senderId: true },
  })

  const chain = [
    application?.assignedTo,
    application?.job?.assignedRecruiterId,
    application?.job?.createdBy,
  ].filter((id): id is string => Boolean(id))
  const writerIds = writers.map((w) => w.senderId)

  const members = await prisma.userOrgRole.findMany({
    where: {
      orgId: input.orgId,
      deletedAt: null,
      OR: [{ userId: { in: [...chain, ...writerIds] } }, { role: 'ORG_ADMIN' }],
    },
    select: { userId: true, role: true },
  })
  const roleOf = new Map(members.map((m) => [m.userId, m.role]))

  const primary = chain.find((id) => roleOf.has(id))
  const ids = new Set<string>()
  if (primary) {
    ids.add(primary)
  } else {
    for (const m of members) if (m.role === 'ORG_ADMIN') ids.add(m.userId)
  }
  for (const id of writerIds) if (roleOf.has(id)) ids.add(id)

  return Array.from(ids).map((userId) => ({ userId, portal: portalForRole(roleOf.get(userId)) }))
}

export async function resolveRecipients(input: {
  conversationId: string
  applicationId: string
  orgId: string
  candidateUserId: string
  senderId: string
}): Promise<Recipient[]> {
  const all: Recipient[] =
    input.senderId === input.candidateUserId
      ? await resolveOrgRecipients(input)
      : [{ userId: input.candidateUserId, portal: 'candidate' }]
  return all.filter((r) => r.userId !== input.senderId)
}

/** Plain-text preview of a message for e-mails and the conversation list. */
export function messagePreview(
  message: { kind: string; body: string },
  t: ChatTranslator,
  max?: number,
): string {
  if (message.kind === 'INTERVIEW_PROPOSAL') return t('preview.interviewProposal')
  if (message.kind === 'SYSTEM') {
    const payload = parseSystemPayload(message.body)
    if (payload?.action === 'CONFIRM') return t('preview.interviewConfirmed')
    if (payload?.action === 'RESCHEDULE') return t('preview.interviewReschedule')
    return t('preview.system')
  }
  return makeSnippet(message.body, max)
}

function oneLine(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').trim()
}

/**
 * Registers recipients and sends the immediate first-message e-mail where due.
 * Best effort: never throws (a failed e-mail must not fail the send).
 */
export async function notifyNewMessage(input: {
  conversationId: string
  applicationId: string
  orgId: string
  candidateUserId: string
  message: { id: string; senderId: string; kind: string; body: string }
}): Promise<void> {
  try {
    const recipients = await resolveRecipients({ ...input, senderId: input.message.senderId })
    if (recipients.length === 0) return

    // Participation rows first: they drive unread badges even when no e-mail goes out.
    for (const r of recipients) {
      await prisma.conversationRead.upsert({
        where: {
          conversationId_userId: { conversationId: input.conversationId, userId: r.userId },
        },
        create: { conversationId: input.conversationId, userId: r.userId },
        update: {},
      })
    }

    // Interview proposals are announced by the interview e-mails themselves.
    if (input.message.kind === 'INTERVIEW_PROPOSAL') return

    const users = await prisma.user.findMany({
      where: { id: { in: recipients.map((r) => r.userId) }, deletedAt: null },
      select: { id: true, email: true, locale: true, messageDigestMinutes: true },
    })
    const due = users.filter((u) => u.email && u.messageDigestMinutes > 0)
    if (due.length === 0) return

    const context = await prisma.application.findUnique({
      where: { id: input.applicationId },
      select: {
        job: { select: { title: true, organization: { select: { name: true } } } },
        candidate: {
          select: {
            user: { select: { name: true } },
            contacts: { take: 1, select: { fullName: true } },
          },
        },
      },
    })
    const sender = await prisma.user.findUnique({
      where: { id: input.message.senderId },
      select: { name: true },
    })
    const fromCandidate = input.message.senderId === input.candidateUserId
    const orgName = context?.job?.organization?.name ?? ''
    const jobTitle = context?.job?.title ?? ''
    const candidateName =
      context?.candidate?.user?.name ?? context?.candidate?.contacts?.[0]?.fullName ?? sender?.name

    for (const user of due) {
      // Atomic claim: only the first message after a null lastEmailedAt sends a mail.
      const claimed = await prisma.conversationRead.updateMany({
        where: { conversationId: input.conversationId, userId: user.id, lastEmailedAt: null },
        data: { lastEmailedAt: new Date() },
      })
      if (claimed.count !== 1) continue

      const recipient = recipients.find((r) => r.userId === user.id)!
      const { locale, t } = await getChatTranslator(user.locale)
      const from = oneLine(
        (fromCandidate ? candidateName : orgName || sender?.name) || t('email.someone'),
      )
      const url = conversationUrl(locale, recipient.portal, input.conversationId)
      const { html, text } = renderChatEmail({
        heading: t('email.newMessageHeading', { name: from }),
        intro: t('email.newMessageIntro', { name: from, job: jobTitle }),
        items: [
          {
            title: from,
            subtitle: jobTitle,
            snippet: messagePreview(input.message, t),
            url,
          },
        ],
        ctaLabel: t('email.openConversation'),
        ctaUrl: url,
        footer: t('email.footer'),
      })
      await sendEmail({
        to: user.email,
        subject: oneLine(t('email.newMessageSubject', { name: from })),
        html,
        text,
        throwOnError: false,
      })
    }
  } catch (error) {
    logger.error('Chat notification failed', {
      conversationId: input.conversationId,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
