import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { sendEmail, getInvitationEmail } from '@/lib/email'

/** Org roles an ORG_ADMIN may hand out from the team screen. */
export const TEAM_ROLES = ['ORG_ADMIN', 'RECRUITER', 'SUB_HR', 'HIRING_MANAGER', 'AGENCY'] as const
export type TeamRole = (typeof TEAM_ROLES)[number]

/** Slovak role names for e-mails (the UI uses the `teamRegions.roles` messages). */
const ROLE_LABELS_SK: Record<string, string> = {
  ORG_ADMIN: 'Hlavný náborár',
  RECRUITER: 'Náborár',
  SUB_HR: 'Náborár',
  HIRING_MANAGER: 'Hiring manager',
  AGENCY: 'Agentúra',
}

export function roleLabelSk(role: string): string {
  return ROLE_LABELS_SK[role] ?? role
}

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Issues a fresh set-password link for an invited member and revokes older ones.
 *
 * The token is stored the way POST /api/auth/reset-password looks it up (SHA-256
 * hash, type PASSWORD_RESET). The invite route used to store a plaintext UUID
 * without a type, which that endpoint can never match — every invite link was
 * "invalid or expired" from the moment it was sent.
 */
export async function issueInviteLink(email: string, locale = 'sk'): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex')
  const hashed = crypto.createHash('sha256').update(token).digest('hex')

  await prisma.verificationToken.deleteMany({
    where: { identifier: email, type: 'PASSWORD_RESET' },
  })
  await prisma.verificationToken.create({
    data: {
      identifier: email,
      token: hashed,
      type: 'PASSWORD_RESET',
      expires: new Date(Date.now() + INVITE_TTL_MS),
    },
  })

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  return `${appUrl}/${locale}/reset-password?token=${token}`
}

/**
 * Sends the invitation ("set your password") or the "you were added to {org}"
 * e-mail. Never throws: returns whether the e-mail actually left, so the caller
 * can warn the admin instead of silently reporting success.
 */
export async function sendTeamInviteEmail(input: {
  to: string
  orgName: string
  role: string
  isNewUser: boolean
  actionUrl: string
}): Promise<boolean> {
  try {
    const result = await sendEmail({
      to: input.to,
      subject: input.isNewUser
        ? `Pozvánka do tímu ${input.orgName} na JobSphere`
        : `Boli ste pridaný do tímu ${input.orgName}`,
      html: getInvitationEmail({
        isNewUser: input.isNewUser,
        orgName: input.orgName,
        role: roleLabelSk(input.role),
        actionUrl: input.actionUrl,
      }),
    })
    return result.success
  } catch (error) {
    logger.error('Failed to send team invitation e-mail', { error })
    return false
  }
}

/**
 * A member still "waiting on the invitation": never signed in with a password
 * (`lastLoginAt` is only stamped by the credentials provider) and no linked
 * OAuth account either.
 */
export function isInvitePending(user: {
  lastLoginAt: Date | string | null
  _count?: { accounts: number }
}): boolean {
  return user.lastLoginAt == null && (user._count?.accounts ?? 0) === 0
}
