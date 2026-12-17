import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { createAuditLog } from '@/lib/audit-log'
import { issueInviteLink, sendTeamInviteEmail, isInvitePending } from '@/lib/team-invite'

export const runtime = 'nodejs'

/**
 * "Poslať pozvánku znova" — re-issues the set-password link of a member who has
 * never signed in. ORG_ADMIN of the acting org only; older links are revoked.
 */
async function resendHandler(_request: Request, context?: { params?: Record<string, string> }) {
  const targetUserId = context?.params?.userId
  if (!targetUserId) {
    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 })
  }

  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const admin = await prisma.userOrgRole.findFirst({
      where: {
        userId: session.user.id,
        role: 'ORG_ADMIN',
        deletedAt: null,
        ...(session.user.activeOrgId ? { orgId: session.user.activeOrgId } : {}),
      },
      include: { organization: { select: { name: true } } },
    })
    if (!admin) {
      return NextResponse.json(
        { error: 'Forbidden - Only organization admins can resend invitations' },
        { status: 403 },
      )
    }

    const member = await prisma.userOrgRole.findFirst({
      where: { userId: targetUserId, orgId: admin.orgId, deletedAt: null },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            lastLoginAt: true,
            _count: { select: { accounts: true } },
          },
        },
      },
    })
    if (!member) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    }
    // Someone who already signed in must use "forgot password" themselves — an
    // admin cannot mint password links for active accounts.
    if (!isInvitePending(member.user)) {
      return NextResponse.json(
        { error: 'This member has already accepted the invitation', code: 'ALREADY_ACCEPTED' },
        { status: 409 },
      )
    }

    const actionUrl = await issueInviteLink(member.user.email)
    const emailSent = await sendTeamInviteEmail({
      to: member.user.email,
      orgName: admin.organization?.name || 'your organization',
      role: member.role,
      isNewUser: true,
      actionUrl,
    })

    await createAuditLog({
      userId: session.user.id,
      orgId: admin.orgId,
      action: 'UPDATE',
      resource: 'USER',
      resourceId: member.user.id,
      metadata: { event: 'TEAM_INVITE_RESENT', emailSent },
    })

    return NextResponse.json({ emailSent })
  } catch (error) {
    logger.error('Error resending team invitation:', error)
    return NextResponse.json({ error: 'Failed to resend invitation' }, { status: 500 })
  }
}

export const POST = withCsrfProtection(withRateLimit(resendHandler, { preset: 'strict' }))
