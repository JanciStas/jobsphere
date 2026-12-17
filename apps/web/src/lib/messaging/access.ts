/**
 * The single place that decides who may read and write a chat conversation.
 *
 * A conversation belongs to an application. Allowed:
 *   - the candidate: the user account linked to the application's Candidate
 *     (Candidate.userId) — a recruiter-imported candidate without an account cannot chat;
 *   - an active member (UserOrgRole.deletedAt = null, organization not suspended) of the
 *     organization that owns the application (company or agency).
 *
 * Everybody else gets `null`, which callers turn into a 404 — a foreign conversation must
 * be indistinguishable from one that does not exist.
 */

import {
  canViewApplication,
  scopeFromMembership,
  MEMBER_SCOPE_SELECT,
} from '@/lib/auth/member-scope'
import { prisma } from '@/lib/prisma'

export type ChatSide = 'candidate' | 'org'

export interface ChatAccess {
  applicationId: string
  orgId: string
  /** User account of the candidate; null = candidate has no account (chat unavailable). */
  candidateUserId: string | null
  side: ChatSide
  /** Org role of the caller (side = 'org' only). */
  orgRole?: string
}

export async function canAccessApplicationChat(
  userId: string,
  applicationId: string,
): Promise<ChatAccess | null> {
  if (!userId || !applicationId) return null

  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      orgId: true,
      deletedAt: true,
      candidate: { select: { userId: true } },
      job: { select: { id: true, orgId: true, region: true } },
    },
  })
  if (!application || application.deletedAt) return null

  const candidateUserId = application.candidate?.userId ?? null
  const base = { applicationId: application.id, orgId: application.orgId, candidateUserId }

  if (candidateUserId && candidateUserId === userId) {
    return { ...base, side: 'candidate' }
  }

  const membership = await prisma.userOrgRole.findFirst({
    where: {
      userId,
      orgId: application.orgId,
      deletedAt: null,
      organization: { deletedAt: null },
    },
    select: MEMBER_SCOPE_SELECT,
  })
  if (!membership) return null

  // Regional recruiters only reach applications for jobs in their kraje; every chat
  // endpoint goes through here, so they all inherit the restriction.
  if (
    !application.job ||
    !canViewApplication(scopeFromMembership(membership), {
      orgId: application.orgId,
      job: application.job,
    })
  ) {
    return null
  }

  return { ...base, side: 'org', orgRole: membership.role }
}

export interface ConversationRef {
  id: string
  applicationId: string
  orgId: string
  candidateUserId: string
}

/**
 * Loads a conversation and checks the caller against its application.
 * Returns null for unknown ids and for conversations the caller may not see.
 */
export async function getConversationAccess(
  userId: string,
  conversationId: string,
): Promise<{ conversation: ConversationRef; access: ChatAccess } | null> {
  if (!userId || !conversationId) return null
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, applicationId: true, orgId: true, candidateUserId: true },
  })
  if (!conversation) return null

  const access = await canAccessApplicationChat(userId, conversation.applicationId)
  if (!access) return null
  // A candidate only ever sees the conversation that was opened for their own account.
  if (access.side === 'candidate' && conversation.candidateUserId !== userId) return null

  return { conversation, access }
}
