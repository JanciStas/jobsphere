import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { hash } from 'bcryptjs'
import { logger } from '@/lib/logger'
import { withRateLimit } from '@/lib/rate-limit'
import { withCsrfProtection } from '@/lib/csrf'
import { createAuditLog } from '@/lib/audit-log'
import { SK_REGION_CODES, normalizeRegionCodes } from '@/lib/regions'
import {
  TEAM_ROLES,
  issueInviteLink,
  sendTeamInviteEmail,
  isInvitePending,
} from '@/lib/team-invite'

export const runtime = 'nodejs'

const inviteMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  // ORG_ADMIN = "Hlavný náborár" (manages the team, sees everything).
  // RECRUITER / SUB_HR = "Náborár", limited to `regions` (empty = every region).
  role: z.enum(TEAM_ROLES),
  regions: z.array(z.enum(SK_REGION_CODES)).max(SK_REGION_CODES.length).optional(),
})

const memberInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      avatar: true,
      lastLoginAt: true,
      _count: { select: { accounts: true } },
    },
  },
} as const

type MemberRow = {
  userId: string
  orgId: string
  role: string
  regions: string[]
  createdAt: Date
  user: {
    id: string
    name: string | null
    email: string
    avatar: string | null
    lastLoginAt: Date | null
    _count: { accounts: number }
  }
}

/** Response shape: never leaks lastLoginAt / account counts, only the derived flag. */
function presentMember(m: MemberRow) {
  return {
    userId: m.userId,
    orgId: m.orgId,
    role: m.role,
    regions: m.role === 'ORG_ADMIN' ? [] : normalizeRegionCodes(m.regions),
    createdAt: m.createdAt,
    invitePending: isInvitePending(m.user),
    user: { id: m.user.id, name: m.user.name, email: m.user.email, avatar: m.user.avatar },
  }
}

export const GET = withRateLimit(
  async function GET(request: Request) {
    try {
      const session = await auth()
      if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }

      // Parse pagination params
      const { searchParams } = new URL(request.url)
      const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
      const limit = Math.min(
        100,
        Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50),
      )
      const skip = (page - 1) * limit

      // Get user's organization
      const userOrgRole = await prisma.userOrgRole.findFirst({
        where: {
          userId: session.user.id,
          deletedAt: null,
          ...(session.user.activeOrgId ? { orgId: session.user.activeOrgId } : {}),
        },
      })

      if (!userOrgRole) {
        return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
      }

      // Get paginated team members and total count in parallel
      const where = {
        orgId: userOrgRole.orgId,
        deletedAt: null,
      }

      const members = (await prisma.userOrgRole.findMany({
        where,
        include: memberInclude,
        orderBy: {
          createdAt: 'desc',
        },
        take: limit,
        skip,
      })) as unknown as MemberRow[]
      const total = await prisma.userOrgRole.count({ where })

      return NextResponse.json({
        members: members.map(presentMember),
        currentUserRole: userOrgRole.role,
        currentUserRegions:
          userOrgRole.role === 'ORG_ADMIN' ? [] : normalizeRegionCodes(userOrgRole.regions),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      })
    } catch (error) {
      logger.error('Error fetching team members:', error)
      return NextResponse.json({ error: 'Failed to fetch team members' }, { status: 500 })
    }
  },
  { preset: 'api' },
)

export const POST = withCsrfProtection(
  withRateLimit(
    async function POST(request: Request) {
      try {
        const session = await auth()
        if (!session?.user?.id) {
          return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        // Get user's organization and verify admin role
        const userOrgRole = await prisma.userOrgRole.findFirst({
          where: {
            userId: session.user.id,
            role: 'ORG_ADMIN',
            deletedAt: null,
            ...(session.user.activeOrgId ? { orgId: session.user.activeOrgId } : {}),
          },
          include: {
            organization: { select: { name: true } },
          },
        })

        if (!userOrgRole) {
          return NextResponse.json(
            { error: 'Forbidden - Only organization admins can invite members' },
            { status: 403 },
          )
        }

        const parsed = inviteMemberSchema.safeParse(await request.json())
        if (!parsed.success) {
          return NextResponse.json(
            { error: 'Invalid request data', details: parsed.error.errors },
            { status: 400 },
          )
        }
        const { email, role } = parsed.data
        // The main recruiter sees every region; storing a list would only mislead.
        const regions = role === 'ORG_ADMIN' ? [] : normalizeRegionCodes(parsed.data.regions)

        const orgName = userOrgRole.organization?.name || 'your organization'

        // Existing account → only the membership is added and the "you were added"
        // e-mail goes out; no second user, no password link.
        let user = await prisma.user.findUnique({ where: { email } })
        const isNewUser = !user
        let removedMember = false

        if (user) {
          const existingMember = await prisma.userOrgRole.findUnique({
            where: { userId_orgId: { userId: user.id, orgId: userOrgRole.orgId } },
          })
          removedMember = !!existingMember?.deletedAt
          if (existingMember && !existingMember.deletedAt) {
            return NextResponse.json(
              { error: 'User is already a member of this organization', code: 'ALREADY_MEMBER' },
              { status: 400 },
            )
          }
        } else {
          // The account still needs a password hash; the invitee replaces this
          // random one through the set-password link below.
          const tempPassword = crypto.randomBytes(16).toString('hex')
          user = await prisma.user.create({
            data: {
              email,
              password: await hash(tempPassword, 12),
              name: email.split('@')[0],
            },
          })
        }

        // (userId, orgId) is the primary key, so a previously removed member cannot
        // be created again — reinstate the soft-deleted row with the new role.
        const newMember = (removedMember
          ? await prisma.userOrgRole.update({
              where: { userId_orgId: { userId: user.id, orgId: userOrgRole.orgId } },
              data: { role, regions, deletedAt: null },
              include: memberInclude,
            })
          : await prisma.userOrgRole.create({
              data: { userId: user.id, orgId: userOrgRole.orgId, role, regions },
              include: memberInclude,
            })) as unknown as MemberRow

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
        const actionUrl = isNewUser ? await issueInviteLink(email) : `${appUrl}/sk/login`
        const emailSent = await sendTeamInviteEmail({
          to: email,
          orgName,
          role,
          isNewUser,
          actionUrl,
        })

        await createAuditLog({
          userId: session.user.id,
          orgId: userOrgRole.orgId,
          action: isNewUser ? 'USER_CREATED' : 'UPDATE',
          resource: 'USER',
          resourceId: user.id,
          metadata: { event: 'TEAM_MEMBER_INVITED', role, regions, emailSent },
        })

        return NextResponse.json({
          member: newMember ? presentMember(newMember) : null,
          isNewUser,
          emailSent,
          message: emailSent
            ? 'Member invited successfully'
            : 'Member added, but the invitation e-mail could not be sent — check the e-mail (Resend) configuration.',
        })
      } catch (error) {
        logger.error('Error inviting team member:', error)
        return NextResponse.json({ error: 'Failed to invite team member' }, { status: 500 })
      }
    },
    { preset: 'strict', byUser: true },
  ),
)
