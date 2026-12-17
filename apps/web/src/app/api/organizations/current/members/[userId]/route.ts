import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { z } from 'zod'
import { logger } from '@/lib/logger'
import { createAuditLog } from '@/lib/audit-log'
import { SK_REGION_CODES, normalizeRegionCodes } from '@/lib/regions'
import { TEAM_ROLES } from '@/lib/team-invite'

export const runtime = 'nodejs'

// Role and/or regions (Slovak kraje; empty = every region). ORG_ADMIN never
// keeps a region list — the main recruiter sees the whole organization.
const updateMemberSchema = z
  .object({
    role: z.enum(TEAM_ROLES).optional(),
    regions: z.array(z.enum(SK_REGION_CODES)).max(SK_REGION_CODES.length).optional(),
  })
  .refine((d) => d.role !== undefined || d.regions !== undefined, {
    message: 'Nothing to update',
  })

async function patchHandler(request: Request, context?: { params?: Record<string, string> }) {
  const params = context?.params as { userId: string }
  if (!params?.userId) {
    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 })
  }

  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Scoped to the org the admin is acting in — a user who administers two orgs
    // must not edit members of whichever one Prisma happens to return first.
    const userOrgRole = await prisma.userOrgRole.findFirst({
      where: {
        userId: session.user.id,
        role: 'ORG_ADMIN',
        deletedAt: null,
        ...(session.user.activeOrgId ? { orgId: session.user.activeOrgId } : {}),
      },
    })

    if (!userOrgRole) {
      return NextResponse.json(
        { error: 'Forbidden - Only organization admins can update member roles' },
        { status: 403 },
      )
    }

    // Prevent user from changing their own role
    if (params.userId === session.user.id) {
      return NextResponse.json(
        { error: 'You cannot change your own role', code: 'SELF_CHANGE' },
        { status: 400 },
      )
    }

    const parsed = updateMemberSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: parsed.error.errors },
        { status: 400 },
      )
    }

    // A removed member has no role to change (and bumping their sessionEpoch would
    // sign them out of every other organisation for nothing).
    const target = await prisma.userOrgRole.findFirst({
      where: { userId: params.userId, orgId: userOrgRole.orgId, deletedAt: null },
    })
    if (!target) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    }

    const role = parsed.data.role ?? target.role
    const regions =
      role === 'ORG_ADMIN' ? [] : normalizeRegionCodes(parsed.data.regions ?? target.regions ?? [])

    // The organization must keep at least one main recruiter (ORG_ADMIN).
    if (target.role === 'ORG_ADMIN' && role !== 'ORG_ADMIN') {
      const otherAdmins = await prisma.userOrgRole.count({
        where: {
          orgId: userOrgRole.orgId,
          role: 'ORG_ADMIN',
          deletedAt: null,
          userId: { not: params.userId },
        },
      })
      if (otherAdmins === 0) {
        return NextResponse.json(
          { error: 'The organization must keep at least one main recruiter', code: 'LAST_ADMIN' },
          { status: 400 },
        )
      }
    }

    // Update the member's role and revoke their active sessions (AUTH-001) so the
    // new role takes effect immediately instead of after the JWT naturally expires.
    const [updated] = await prisma.$transaction([
      prisma.userOrgRole.update({
        where: {
          userId_orgId: {
            userId: params.userId,
            orgId: userOrgRole.orgId,
          },
        },
        data: { role, regions },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatar: true,
            },
          },
        },
      }),
      prisma.user.update({
        where: { id: params.userId },
        data: { sessionEpoch: { increment: 1 } },
      }),
    ])

    await createAuditLog({
      userId: session.user.id,
      orgId: userOrgRole.orgId,
      action: 'UPDATE',
      resource: 'USER',
      resourceId: params.userId,
      metadata: { event: 'TEAM_MEMBER_UPDATED', role, regions },
      previous: { role: target.role, regions: target.regions ?? [] },
    })

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.errors },
        { status: 400 },
      )
    }

    logger.error('Error updating member role:', error)
    return NextResponse.json({ error: 'Failed to update member role' }, { status: 500 })
  }
}

async function deleteHandler(request: Request, context?: { params?: Record<string, string> }) {
  const params = context?.params as { userId: string }
  if (!params?.userId) {
    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 })
  }

  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Scoped to the org the admin is acting in (see patchHandler).
    const userOrgRole = await prisma.userOrgRole.findFirst({
      where: {
        userId: session.user.id,
        role: 'ORG_ADMIN',
        deletedAt: null,
        ...(session.user.activeOrgId ? { orgId: session.user.activeOrgId } : {}),
      },
    })

    if (!userOrgRole) {
      return NextResponse.json(
        { error: 'Forbidden - Only organization admins can remove members' },
        { status: 403 },
      )
    }

    // Prevent user from removing themselves
    if (params.userId === session.user.id) {
      return NextResponse.json(
        { error: 'You cannot remove yourself from the organization' },
        { status: 400 },
      )
    }

    // findFirst (not findUnique) so an already-removed member reads as not found.
    const member = await prisma.userOrgRole.findFirst({
      where: { userId: params.userId, orgId: userOrgRole.orgId, deletedAt: null },
    })

    if (!member) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    }

    // Soft delete, and revoke the member's sessions in the same transaction
    // (AUTH-001): their JWT caches the membership list, so without the epoch bump a
    // removed member keeps working until the token expires.
    await prisma.$transaction([
      prisma.userOrgRole.update({
        where: {
          userId_orgId: {
            userId: params.userId,
            orgId: userOrgRole.orgId,
          },
        },
        data: {
          deletedAt: new Date(),
        },
      }),
      prisma.user.update({
        where: { id: params.userId },
        data: { sessionEpoch: { increment: 1 } },
      }),
    ])

    return NextResponse.json({ message: 'Member removed successfully' })
  } catch (error) {
    logger.error('Error removing team member:', error)
    return NextResponse.json({ error: 'Failed to remove team member' }, { status: 500 })
  }
}

// Export handlers with CSRF protection + strict rate limiting (sensitive
// org-membership mutations)
export const PATCH = withCsrfProtection(withRateLimit(patchHandler, { preset: 'strict' }))
export const DELETE = withCsrfProtection(withRateLimit(deleteHandler, { preset: 'strict' }))
