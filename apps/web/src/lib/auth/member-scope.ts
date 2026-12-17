import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { resolveActiveMembership } from '@/lib/api-helpers'
import { normalizeRegionCodes, toRegionCode, type RegionCode } from '@/lib/regions'

/**
 * Team hierarchy (Filip feedback, finding 2026-11-A1):
 *
 * - ORG_ADMIN ("Hlavný náborár") — every job and applicant of the org, manages the team.
 * - RECRUITER / SUB_HR ("Náborár") — creates, edits and closes jobs, and works with
 *   applicants, but only in `UserOrgRole.regions` (empty = every region).
 * - HIRING_MANAGER / AGENCY — read access, limited to `regions` the same way.
 *
 * A scoped member never sees a job without a region: such a job is not "in"
 * any of their regions. Out-of-scope items are answered with 404, never 403,
 * so a scoped member cannot probe which ids exist.
 */
export const TEAM_ADMIN_ROLE = 'ORG_ADMIN'
export const JOB_MANAGER_ROLES: readonly string[] = ['ORG_ADMIN', 'RECRUITER', 'SUB_HR']

export interface MemberScope {
  userId: string
  orgId: string
  role: string
  /** Region codes the member is limited to. Empty = no limit. */
  regions: RegionCode[]
}

export interface ScopedJob {
  orgId: string
  region: string | null
}

export interface ScopedApplication {
  orgId?: string
  job: ScopedJob
}

type MembershipRow = { userId: string; orgId: string; role: string; regions?: string[] | null }

/** Builds a scope from an already-loaded `UserOrgRole` row. */
export function scopeFromMembership(membership: MembershipRow): MemberScope {
  return {
    userId: membership.userId,
    orgId: membership.orgId,
    role: membership.role,
    regions: membership.role === TEAM_ADMIN_ROLE ? [] : normalizeRegionCodes(membership.regions),
  }
}

/** Loads the caller's scope in a specific org; null when not an active member. */
export async function getMemberScope(userId: string, orgId: string): Promise<MemberScope | null> {
  const membership = await prisma.userOrgRole.findFirst({
    where: { userId, orgId, deletedAt: null },
    select: { userId: true, orgId: true, role: true, regions: true },
  })
  return membership ? scopeFromMembership(membership) : null
}

/** Scope in the org the session is acting in (falls back to the first membership). */
export async function getActiveMemberScope(
  userId: string,
  activeOrgId?: string | null,
): Promise<MemberScope | null> {
  const membership = await resolveActiveMembership(userId, activeOrgId)
  return membership ? scopeFromMembership(membership) : null
}

export function isUnrestricted(scope: MemberScope): boolean {
  return scope.role === TEAM_ADMIN_ROLE || scope.regions.length === 0
}

export function canManageTeam(scope: MemberScope): boolean {
  return scope.role === TEAM_ADMIN_ROLE
}

export function canManageJobs(scope: MemberScope): boolean {
  return JOB_MANAGER_ROLES.includes(scope.role)
}

/** Prisma `where` fragment for Job queries. Combine with `orgId`, never replace it. */
export function jobScopeWhere(scope: MemberScope): Prisma.JobWhereInput {
  if (isUnrestricted(scope)) return {}
  return { region: { in: [...scope.regions] } }
}

/** Prisma `where` fragment for Application queries (by the job's region). */
export function applicationScopeWhere(scope: MemberScope): Prisma.ApplicationWhereInput {
  if (isUnrestricted(scope)) return {}
  return { job: jobScopeWhere(scope) }
}

/** Prisma `where` fragment for Interview queries (by the application's job region). */
export function interviewScopeWhere(scope: MemberScope): Prisma.InterviewWhereInput {
  if (isUnrestricted(scope)) return {}
  return { application: applicationScopeWhere(scope) }
}

/** Whether a region value lies within the member's regions. */
export function isRegionInScope(scope: MemberScope, region: string | null | undefined): boolean {
  if (isUnrestricted(scope)) return true
  const code = toRegionCode(region)
  return code !== null && scope.regions.includes(code)
}

export function canViewJob(scope: MemberScope, job: ScopedJob): boolean {
  return job.orgId === scope.orgId && isRegionInScope(scope, job.region)
}

export function canManageJob(scope: MemberScope, job: ScopedJob): boolean {
  return canManageJobs(scope) && canViewJob(scope, job)
}

/** Whether the member may create a job (or move one) into `region`. */
export function canAssignJobRegion(scope: MemberScope, region: string | null | undefined): boolean {
  return canManageJobs(scope) && isRegionInScope(scope, region)
}

export function canViewApplication(scope: MemberScope, application: ScopedApplication): boolean {
  if (application.orgId !== undefined && application.orgId !== scope.orgId) return false
  return canViewJob(scope, application.job)
}
