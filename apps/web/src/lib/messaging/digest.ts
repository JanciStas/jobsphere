/**
 * Unread-message digests (cron /api/cron/message-digests, every 5 minutes).
 *
 * After the immediate first-message e-mail, a user hears about further messages at most
 * once per `User.messageDigestMinutes` (0 = never): one e-mail summarizing every
 * conversation with unread messages that arrived since they were last e-mailed about it.
 */

import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { sendEmail } from '@/lib/email'
import type { ChatPortal } from './constants'
import { getChatTranslator } from './i18n'
import { conversationUrl, messagesUrl, renderChatEmail } from './email-template'
import { messagePreview } from './notify'

/** One unread message as seen by one participant (output of the candidate query). */
export interface DigestRow {
  userId: string
  conversationId: string
  digestMinutes: number
  lastReadAt: Date | null
  lastEmailedAt: Date | null
  messageSenderId: string
  messageCreatedAt: Date
}

export interface DigestPick {
  userId: string
  conversations: Array<{ conversationId: string; unreadCount: number }>
}

/**
 * Pure selection. A conversation goes into a user's digest when
 *  - the user wants digests (minutes > 0) and was e-mailed about it before (lastEmailedAt),
 *  - at least `minutes` passed since that e-mail,
 *  - it has unread messages from someone else (newer than lastReadAt),
 *  - at least one of them arrived after the last e-mail.
 */
export function pickDigestRecipients(now: Date, rows: DigestRow[]): DigestPick[] {
  type Acc = { unread: number; newest: number; eligible: boolean }
  const byUser = new Map<string, Map<string, Acc>>()

  for (const row of rows) {
    if (row.messageSenderId === row.userId) continue
    if (row.digestMinutes <= 0 || !row.lastEmailedAt) continue
    if (row.lastReadAt && row.messageCreatedAt <= row.lastReadAt) continue
    if (now.getTime() - row.lastEmailedAt.getTime() < row.digestMinutes * 60_000) continue

    let convs = byUser.get(row.userId)
    if (!convs) byUser.set(row.userId, (convs = new Map()))
    const acc = convs.get(row.conversationId) ?? { unread: 0, newest: 0, eligible: false }
    acc.unread += 1
    acc.newest = Math.max(acc.newest, row.messageCreatedAt.getTime())
    if (row.messageCreatedAt > row.lastEmailedAt) acc.eligible = true
    convs.set(row.conversationId, acc)
  }

  const picks: DigestPick[] = []
  for (const [userId, convs] of byUser) {
    const conversations = Array.from(convs.entries())
      .filter(([, acc]) => acc.eligible)
      .sort((a, b) => b[1].newest - a[1].newest)
      .map(([conversationId, acc]) => ({ conversationId, unreadCount: acc.unread }))
    if (conversations.length > 0) picks.push({ userId, conversations })
  }
  return picks
}

const LOOKBACK_DAYS = 30
const MAX_ROWS = 20_000

/** Unread messages of participants who still have access, newer than the lookback window. */
async function loadDigestRows(now: Date): Promise<DigestRow[]> {
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 60 * 60_000)
  return prisma.$queryRaw<DigestRow[]>`
    SELECT r."userId" AS "userId",
           r."conversationId" AS "conversationId",
           u."messageDigestMinutes" AS "digestMinutes",
           r."lastReadAt" AS "lastReadAt",
           r."lastEmailedAt" AS "lastEmailedAt",
           m."senderId" AS "messageSenderId",
           m."createdAt" AS "messageCreatedAt"
    FROM "ConversationRead" r
    JOIN "User" u ON u."id" = r."userId"
    JOIN "Conversation" c ON c."id" = r."conversationId"
    JOIN "Message" m ON m."conversationId" = r."conversationId"
    WHERE r."lastEmailedAt" IS NOT NULL
      AND u."deletedAt" IS NULL
      AND u."messageDigestMinutes" > 0
      AND m."senderId" <> r."userId"
      AND m."createdAt" > ${since}
      AND (r."lastReadAt" IS NULL OR m."createdAt" > r."lastReadAt")
      AND (
        c."candidateUserId" = r."userId"
        OR EXISTS (
          SELECT 1 FROM "UserOrgRole" o
          JOIN "Organization" og ON og."id" = o."orgId" AND og."deletedAt" IS NULL
          JOIN "Application" ap ON ap."id" = c."applicationId"
          JOIN "Job" jb ON jb."id" = ap."jobId"
          WHERE o."userId" = r."userId" AND o."orgId" = c."orgId" AND o."deletedAt" IS NULL
            -- regional recruiters: same rule as lib/auth/member-scope.ts
            AND (
              o."role" = 'ORG_ADMIN'
              OR cardinality(COALESCE(o."regions", ARRAY[]::text[])) = 0
              OR UPPER(TRIM(jb."region")) = ANY(o."regions")
            )
            -- AGENCY with assignedJobs: only those jobs (2026-11-A1)
            AND (
              o."role" <> 'AGENCY'
              OR cardinality(COALESCE(o."assignedJobs", ARRAY[]::text[])) = 0
              OR jb."id" = ANY(o."assignedJobs")
            )
        )
      )
    ORDER BY m."createdAt" DESC
    LIMIT ${MAX_ROWS}`
}

function oneLine(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').trim()
}

export async function runMessageDigests(now = new Date()): Promise<{
  users: number
  sent: number
  failed: number
}> {
  const picks = pickDigestRecipients(now, await loadDigestRows(now))
  let sent = 0
  let failed = 0

  for (const pick of picks) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: pick.userId },
        select: { id: true, email: true, locale: true },
      })
      if (!user?.email) continue

      const ids = pick.conversations.map((c) => c.conversationId)
      const conversations = await prisma.conversation.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          orgId: true,
          candidateUserId: true,
          application: {
            select: {
              job: { select: { title: true, organization: { select: { name: true } } } },
              candidate: {
                select: {
                  user: { select: { name: true } },
                  contacts: { take: 1, select: { fullName: true } },
                },
              },
            },
          },
          messages: {
            where: { senderId: { not: user.id } },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { kind: true, body: true },
          },
        },
      })
      const memberships = await prisma.userOrgRole.findMany({
        where: { userId: user.id, deletedAt: null },
        select: { orgId: true, role: true },
      })
      const roleIn = new Map(memberships.map((m) => [m.orgId, m.role]))

      const { locale, t } = await getChatTranslator(user.locale)
      const byId = new Map(conversations.map((c) => [c.id, c]))
      let firstPortal: ChatPortal | null = null
      const items = pick.conversations.flatMap(({ conversationId, unreadCount }) => {
        const c = byId.get(conversationId)
        if (!c) return []
        const isCandidate = c.candidateUserId === user.id
        const portal: ChatPortal = isCandidate
          ? 'candidate'
          : roleIn.get(c.orgId) === 'AGENCY'
            ? 'agency'
            : 'employer'
        firstPortal ??= portal
        const job = c.application.job
        const candidate = c.application.candidate
        const who = isCandidate
          ? job?.organization?.name
          : (candidate?.user?.name ?? candidate?.contacts?.[0]?.fullName)
        const last = c.messages[0]
        return [
          {
            title: `${oneLine(who || t('email.someone'))} · ${t('email.unreadCount', { count: unreadCount })}`,
            subtitle: job?.title ?? '',
            snippet: last ? messagePreview(last, t) : '',
            url: conversationUrl(locale, portal, c.id),
          },
        ]
      })
      if (items.length === 0 || !firstPortal) continue

      const total = pick.conversations.reduce((sum, c) => sum + c.unreadCount, 0)
      const { html, text } = renderChatEmail({
        heading: t('email.digestHeading', { count: total }),
        intro: t('email.digestIntro', { conversations: items.length }),
        items,
        ctaLabel: t('email.openMessages'),
        ctaUrl: items.length === 1 ? items[0]!.url : messagesUrl(locale, firstPortal),
        footer: t('email.digestFooter'),
      })
      const result = await sendEmail({
        to: user.email,
        subject: oneLine(t('email.digestSubject', { count: total })),
        html,
        text,
        throwOnError: false,
      })
      if (!result.success) {
        failed++
        continue
      }
      await prisma.conversationRead.updateMany({
        where: { userId: user.id, conversationId: { in: ids } },
        data: { lastEmailedAt: now },
      })
      sent++
    } catch (error) {
      failed++
      logger.error('Message digest failed for a user', {
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return { users: picks.length, sent, failed }
}
