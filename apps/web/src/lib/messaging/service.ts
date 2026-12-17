/**
 * Messaging service: conversations, messages, read state. Callers (API routes) have
 * already authorized the caller via ./access — functions taking a conversationId trust it.
 */

import { Prisma } from '@prisma/client'
import {
  applicationScopeWhere,
  scopeFromMembership,
  MEMBER_SCOPE_SELECT,
} from '@/lib/auth/member-scope'
import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { canAccessApplicationChat, type ChatSide } from './access'
import { getChatTranslator } from './i18n'
import {
  makeSnippet,
  messageBodySchema,
  parseSystemPayload,
  serializeInterviewResponse,
  type ChatPortal,
  type InterviewResponseAction,
  type MessageKind,
} from './constants'
import { notifyNewMessage, resolveOrgRecipients } from './notify'

// ---------------------------------------------------------------- conversations

export type GetOrCreateResult =
  | { ok: true; conversationId: string; side: ChatSide }
  | { ok: false; reason: 'NOT_FOUND' | 'NO_CANDIDATE_ACCOUNT' }

/** One conversation per application, created on first open. */
export async function getOrCreateConversation(
  userId: string,
  applicationId: string,
): Promise<GetOrCreateResult> {
  const access = await canAccessApplicationChat(userId, applicationId)
  if (!access) return { ok: false, reason: 'NOT_FOUND' }
  if (!access.candidateUserId) return { ok: false, reason: 'NO_CANDIDATE_ACCOUNT' }

  const conversation = await prisma.conversation.upsert({
    where: { applicationId },
    create: { applicationId, orgId: access.orgId, candidateUserId: access.candidateUserId },
    update: {},
    select: { id: true },
  })
  // The opener participates from now on (unread badge for replies).
  await prisma.conversationRead.upsert({
    where: { conversationId_userId: { conversationId: conversation.id, userId } },
    create: { conversationId: conversation.id, userId },
    update: {},
  })
  return { ok: true, conversationId: conversation.id, side: access.side }
}

// ---------------------------------------------------------------- unread counts

/**
 * Unread = messages not sent by the user, newer than their lastReadAt, in conversations
 * they participate in (have a ConversationRead row) and still have access to.
 */
export async function unreadCounts(
  userId: string,
  conversationIds?: string[],
): Promise<Map<string, number>> {
  if (conversationIds && conversationIds.length === 0) return new Map()
  const filter = conversationIds
    ? Prisma.sql`AND c."id" = ANY(${conversationIds}::text[])`
    : Prisma.empty
  const rows = await prisma.$queryRaw<Array<{ id: string; n: number }>>`
    SELECT c."id" AS id, COUNT(m."id")::int AS n
    FROM "ConversationRead" r
    JOIN "Conversation" c ON c."id" = r."conversationId"
    JOIN "Message" m ON m."conversationId" = c."id"
    WHERE r."userId" = ${userId}
      AND m."senderId" <> ${userId}
      AND (r."lastReadAt" IS NULL OR m."createdAt" > r."lastReadAt")
      AND (
        c."candidateUserId" = ${userId}
        OR EXISTS (
          SELECT 1 FROM "UserOrgRole" u
          JOIN "Organization" og ON og."id" = u."orgId" AND og."deletedAt" IS NULL
          JOIN "Application" ap ON ap."id" = c."applicationId"
          JOIN "Job" jb ON jb."id" = ap."jobId"
          WHERE u."userId" = ${userId} AND u."orgId" = c."orgId" AND u."deletedAt" IS NULL
            -- regional recruiters: same rule as lib/auth/member-scope.ts
            AND (
              u."role" = 'ORG_ADMIN'
              OR cardinality(COALESCE(u."regions", ARRAY[]::text[])) = 0
              OR UPPER(TRIM(jb."region")) = ANY(u."regions")
            )
            -- AGENCY with assignedJobs: only those jobs (2026-11-A1)
            AND (
              u."role" <> 'AGENCY'
              OR cardinality(COALESCE(u."assignedJobs", ARRAY[]::text[])) = 0
              OR jb."id" = ANY(u."assignedJobs")
            )
        )
      )
      ${filter}
    GROUP BY c."id"`
  return new Map(rows.map((r) => [r.id, Number(r.n)]))
}

export async function unreadTotal(userId: string): Promise<number> {
  let total = 0
  for (const n of (await unreadCounts(userId)).values()) total += n
  return total
}

// ---------------------------------------------------------------- listing

export interface ConversationListItem {
  id: string
  applicationId: string
  jobTitle: string
  /** The other party: organization name for the candidate, candidate name for the org. */
  title: string
  orgLogo: string | null
  lastMessage: { kind: string; body: string; createdAt: string; mine: boolean } | null
  lastMessageAt: string
  unread: number
}

/**
 * Conversation filters for the orgs a portal shows (agency portal = AGENCY memberships),
 * each narrowed to the member's regions (regional recruiters see only their kraje).
 */
async function portalOrgFilters(
  userId: string,
  portal: ChatPortal,
): Promise<Prisma.ConversationWhereInput[]> {
  const memberships = await prisma.userOrgRole.findMany({
    where: { userId, deletedAt: null, organization: { deletedAt: null } },
    select: MEMBER_SCOPE_SELECT,
  })
  return memberships
    .filter((m) => (portal === 'agency' ? m.role === 'AGENCY' : m.role !== 'AGENCY'))
    .map((m) => ({
      orgId: m.orgId,
      application: applicationScopeWhere(scopeFromMembership(m)),
    }))
}

export async function listConversations(
  userId: string,
  portal: ChatPortal,
): Promise<ConversationListItem[]> {
  let where: Prisma.ConversationWhereInput
  if (portal === 'candidate') {
    where = { candidateUserId: userId }
  } else {
    const filters = await portalOrgFilters(userId, portal)
    if (filters.length === 0) return []
    where = { OR: filters }
  }

  const rows = await prisma.conversation.findMany({
    where: { AND: [where, { application: { deletedAt: null } }] },
    orderBy: { lastMessageAt: 'desc' },
    take: 100,
    select: {
      id: true,
      applicationId: true,
      lastMessageAt: true,
      application: {
        select: {
          job: {
            select: { title: true, organization: { select: { name: true, logo: true } } },
          },
          candidate: {
            select: {
              user: { select: { name: true } },
              contacts: { take: 1, select: { fullName: true, email: true } },
            },
          },
        },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { kind: true, body: true, createdAt: true, senderId: true },
      },
    },
  })

  const counts = await unreadCounts(
    userId,
    rows.map((r) => r.id),
  )

  return rows.map((r) => {
    const job = r.application.job
    const candidate = r.application.candidate
    const candidateName =
      candidate?.user?.name ?? candidate?.contacts?.[0]?.fullName ?? candidate?.contacts?.[0]?.email
    const last = r.messages[0]
    return {
      id: r.id,
      applicationId: r.applicationId,
      jobTitle: job?.title ?? '',
      title: (portal === 'candidate' ? job?.organization?.name : candidateName) ?? '',
      orgLogo: portal === 'candidate' ? (job?.organization?.logo ?? null) : null,
      lastMessage: last
        ? {
            kind: last.kind,
            body: last.body.slice(0, 300),
            createdAt: last.createdAt.toISOString(),
            mine: last.senderId === userId,
          }
        : null,
      lastMessageAt: r.lastMessageAt.toISOString(),
      unread: counts.get(r.id) ?? 0,
    }
  })
}

/** Header data of one conversation (caller already authorized). */
export async function getConversationSummary(
  conversationId: string,
  userId: string,
  side: ChatSide,
): Promise<Omit<ConversationListItem, 'lastMessage' | 'unread'> & { side: ChatSide }> {
  const r = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    select: {
      id: true,
      applicationId: true,
      lastMessageAt: true,
      application: {
        select: {
          job: {
            select: { title: true, organization: { select: { name: true, logo: true } } },
          },
          candidate: {
            select: {
              user: { select: { name: true } },
              contacts: { take: 1, select: { fullName: true, email: true } },
            },
          },
        },
      },
    },
  })
  const job = r.application.job
  const candidate = r.application.candidate
  const candidateName =
    candidate?.user?.name ?? candidate?.contacts?.[0]?.fullName ?? candidate?.contacts?.[0]?.email
  return {
    id: r.id,
    applicationId: r.applicationId,
    jobTitle: job?.title ?? '',
    title: (side === 'candidate' ? job?.organization?.name : candidateName) ?? '',
    orgLogo: side === 'candidate' ? (job?.organization?.logo ?? null) : null,
    lastMessageAt: r.lastMessageAt.toISOString(),
    side,
  }
}

// ---------------------------------------------------------------- messages

export interface InterviewDto {
  id: string
  type: string
  scheduledAt: string
  durationMin: number | null
  location: string | null
  meetingUrl: string | null
  status: string
  response: { action: InterviewResponseAction; note?: string; at: string } | null
}

export interface MessageDto {
  id: string
  body: string
  kind: string
  interviewId: string | null
  createdAt: string
  mine: boolean
  senderName: string | null
  senderSide: ChatSide
}

type MessageRow = {
  id: string
  body: string
  kind: string
  interviewId: string | null
  createdAt: Date
  senderId: string
}

async function toDtos(
  rows: MessageRow[],
  viewerId: string,
  candidateUserId: string,
): Promise<MessageDto[]> {
  const senderIds = Array.from(new Set(rows.map((m) => m.senderId)))
  const senders = senderIds.length
    ? await prisma.user.findMany({
        where: { id: { in: senderIds } },
        select: { id: true, name: true },
      })
    : []
  const nameOf = new Map(senders.map((s) => [s.id, s.name]))
  return rows.map((m) => ({
    id: m.id,
    body: m.body,
    kind: m.kind,
    interviewId: m.interviewId,
    createdAt: m.createdAt.toISOString(),
    mine: m.senderId === viewerId,
    senderName: nameOf.get(m.senderId) ?? null,
    senderSide: m.senderId === candidateUserId ? 'candidate' : 'org',
  }))
}

const MESSAGE_SELECT = {
  id: true,
  body: true,
  kind: true,
  interviewId: true,
  createdAt: true,
  senderId: true,
} as const

/**
 * Messages of a conversation, ascending.
 *  - `before` (message id): one page of older messages (pagination upward);
 *  - `after` (ISO date): everything newer (polling);
 *  - neither: the latest page.
 */
export async function getMessages(input: {
  conversationId: string
  viewerId: string
  candidateUserId: string
  applicationId: string
  before?: string
  after?: Date
  limit?: number
}): Promise<{ messages: MessageDto[]; nextCursor: string | null; interviews: InterviewDto[] }> {
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100)
  let rows: MessageRow[]
  let nextCursor: string | null = null

  if (input.after) {
    rows = await prisma.message.findMany({
      where: { conversationId: input.conversationId, createdAt: { gt: input.after } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 200,
      select: MESSAGE_SELECT,
    })
  } else {
    const page = await prisma.message.findMany({
      where: { conversationId: input.conversationId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(input.before ? { cursor: { id: input.before }, skip: 1 } : {}),
      select: MESSAGE_SELECT,
    })
    if (page.length > limit) {
      page.pop()
      nextCursor = page[page.length - 1]?.id ?? null
    }
    rows = page.reverse()
  }

  const messages = await toDtos(rows, input.viewerId, input.candidateUserId)
  const interviewIds = Array.from(
    new Set(rows.map((m) => m.interviewId).filter((id): id is string => Boolean(id))),
  )
  const interviews = await loadInterviews(input.conversationId, input.applicationId, interviewIds)
  return { messages, nextCursor, interviews }
}

/** Interview cards: only interviews of this conversation's application, with the latest response. */
export async function loadInterviews(
  conversationId: string,
  applicationId: string,
  interviewIds: string[],
): Promise<InterviewDto[]> {
  if (interviewIds.length === 0) return []
  const [interviews, responses] = await Promise.all([
    prisma.interview.findMany({
      where: { id: { in: interviewIds }, applicationId },
      select: {
        id: true,
        type: true,
        scheduledAt: true,
        durationMin: true,
        location: true,
        meetingUrl: true,
        status: true,
      },
    }),
    prisma.message.findMany({
      where: { conversationId, kind: 'SYSTEM', interviewId: { in: interviewIds } },
      orderBy: { createdAt: 'asc' },
      select: { interviewId: true, body: true, createdAt: true },
    }),
  ])
  const latest = new Map<string, InterviewDto['response']>()
  for (const r of responses) {
    const payload = parseSystemPayload(r.body)
    if (payload && r.interviewId) {
      latest.set(r.interviewId, {
        action: payload.action,
        ...(payload.note ? { note: payload.note } : {}),
        at: r.createdAt.toISOString(),
      })
    }
  }
  return interviews.map((i) => ({
    id: i.id,
    type: i.type,
    scheduledAt: i.scheduledAt.toISOString(),
    durationMin: i.durationMin,
    location: i.location,
    meetingUrl: i.meetingUrl,
    status: i.status,
    response: latest.get(i.id) ?? null,
  }))
}

export class MessageValidationError extends Error {
  constructor() {
    super('Message must be 1–5000 characters of text')
    this.name = 'MessageValidationError'
  }
}

/** Trims and validates a message body; throws MessageValidationError. */
export function validateMessageBody(body: unknown): string {
  const parsed = messageBodySchema.safeParse(body)
  if (!parsed.success) throw new MessageValidationError()
  return parsed.data
}

export async function sendMessage(input: {
  conversation: { id: string; applicationId: string; orgId: string; candidateUserId: string }
  senderId: string
  body: string
  kind?: MessageKind
  interviewId?: string | null
}): Promise<MessageDto> {
  const kind = input.kind ?? 'TEXT'
  // TEXT must be real text; proposal / system bodies are generated server-side.
  const body = kind === 'TEXT' ? validateMessageBody(input.body) : input.body
  const now = new Date()
  const { conversation } = input

  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: input.senderId,
        body,
        kind,
        interviewId: input.interviewId ?? null,
      },
      select: MESSAGE_SELECT,
    }),
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: now },
      select: { id: true },
    }),
    prisma.conversationRead.upsert({
      where: { conversationId_userId: { conversationId: conversation.id, userId: input.senderId } },
      create: { conversationId: conversation.id, userId: input.senderId, lastReadAt: now },
      update: { lastReadAt: now },
    }),
  ])

  await notifyNewMessage({
    conversationId: conversation.id,
    applicationId: conversation.applicationId,
    orgId: conversation.orgId,
    candidateUserId: conversation.candidateUserId,
    message: { id: message.id, senderId: input.senderId, kind, body },
  })

  const [dto] = await toDtos([message], input.senderId, conversation.candidateUserId)
  return dto!
}

export async function markRead(conversationId: string, userId: string): Promise<void> {
  const now = new Date()
  await prisma.conversationRead.upsert({
    where: { conversationId_userId: { conversationId, userId } },
    create: { conversationId, userId, lastReadAt: now },
    update: { lastReadAt: now },
  })
}

// ---------------------------------------------------------------- interviews in chat

/** Posts an INTERVIEW_PROPOSAL for an interview of this conversation's application. */
export async function postInterviewProposal(input: {
  conversation: { id: string; applicationId: string; orgId: string; candidateUserId: string }
  senderId: string
  interviewId: string
}): Promise<MessageDto | null> {
  const interview = await prisma.interview.findFirst({
    where: { id: input.interviewId, applicationId: input.conversation.applicationId },
    select: { id: true },
  })
  if (!interview) return null
  return sendMessage({
    conversation: input.conversation,
    senderId: input.senderId,
    body: '',
    kind: 'INTERVIEW_PROPOSAL',
    interviewId: interview.id,
  })
}

/**
 * Candidate's answer to a proposed interview: a SYSTEM message carrying the response,
 * plus an in-app notification for the org-side recipients (recruiter).
 * Returns null when the interview is not part of this conversation or not answerable.
 */
export async function respondToInterview(input: {
  conversation: { id: string; applicationId: string; orgId: string; candidateUserId: string }
  candidateUserId: string
  interviewId: string
  action: InterviewResponseAction
  note?: string
}): Promise<MessageDto | null> {
  const interview = await prisma.interview.findFirst({
    where: { id: input.interviewId, applicationId: input.conversation.applicationId },
    select: { id: true, status: true, scheduledAt: true },
  })
  if (!interview || interview.status !== 'SCHEDULED') return null
  const proposed = await prisma.message.findFirst({
    where: {
      conversationId: input.conversation.id,
      kind: 'INTERVIEW_PROPOSAL',
      interviewId: interview.id,
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, createdAt: true },
  })
  if (!proposed) return null

  // One answer per proposal: a repeated click (or a replayed request) must not post a
  // second "confirmed" message and notify the recruiter again. A new proposal re-opens it.
  const answered = await prisma.message.findFirst({
    where: {
      conversationId: input.conversation.id,
      kind: 'SYSTEM',
      interviewId: interview.id,
      createdAt: { gt: proposed.createdAt },
    },
    select: { id: true },
  })
  if (answered) return null

  const message = await sendMessage({
    conversation: input.conversation,
    senderId: input.candidateUserId,
    body: serializeInterviewResponse(input.action, input.note || undefined),
    kind: 'SYSTEM',
    interviewId: interview.id,
  })

  try {
    const recipients = await resolveOrgRecipients({
      conversationId: input.conversation.id,
      applicationId: input.conversation.applicationId,
      orgId: input.conversation.orgId,
      candidateUserId: input.conversation.candidateUserId,
    })
    if (recipients.length > 0) {
      const users = await prisma.user.findMany({
        where: { id: { in: recipients.map((r) => r.userId) } },
        select: { id: true, locale: true },
      })
      const localeOf = new Map(users.map((u) => [u.id, u.locale]))
      const titleKey =
        input.action === 'CONFIRM'
          ? 'notification.interviewConfirmed'
          : 'notification.interviewReschedule'
      const data = []
      for (const r of recipients) {
        const { t } = await getChatTranslator(localeOf.get(r.userId))
        data.push({
          userId: r.userId,
          type: 'INTERVIEW_RESPONSE',
          title: t(titleKey),
          body: input.note ? makeSnippet(input.note) : '',
          data: {
            applicationId: input.conversation.applicationId,
            conversationId: input.conversation.id,
            interviewId: interview.id,
            action: input.action,
          },
        })
      }
      await prisma.notification.createMany({ data })
    }
  } catch (error) {
    logger.error('Interview response notification failed', {
      conversationId: input.conversation.id,
      error: error instanceof Error ? error.message : String(error),
    })
  }

  return message
}
