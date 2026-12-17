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
 * - AGENCY with a non-empty `UserOrgRole.assignedJobs` — additionally limited to those
 *   jobs and their applications (empty = the region rule above only).
 *
 * A scoped member never sees a job without a region: such a job is not "in"
 * any of their regions. Out-of-scope items are answered with 404, never 403,
 * so a scoped member cannot probe which ids exist.
 */
export const TEAM_ADMIN_ROLE = 'ORG_ADMIN'
export const AGENCY_ROLE = 'AGENCY'
export const JOB_MANAGER_ROLES: readonly string[] = ['ORG_ADMIN', 'RECRUITER', 'SUB_HR']

export interface MemberScope {
  userId: string
  orgId: string
  role: string
  /** Region codes the member is limited to. Empty = no limit. */
  regions: RegionCode[]
  /**
   * Job ids an AGENCY member is limited to (`UserOrgRole.assignedJobs`).
   * Undefined = no job limit; when set it is never empty.
   */
  jobIds?: string[]
}

export interface ScopedJob {
  /** Needed to apply an AGENCY `assignedJobs` limit; without it such a scope fails closed. */
  id: string
  orgId: string
  region: string | null
}

export interface ScopedApplication {
  orgId?: string
  job: ScopedJob
}

/**
 * `assignedJobs` is part of the row type on purpose: a loader that `select`s fields
 * must include it, otherwise an AGENCY limit would silently not apply.
 */
type MembershipRow = {
  userId: string
  orgId: string
  role: string
  regions?: string[] | null
  assignedJobs?: string[] | null
}

/** Columns every `select`-ing membership loader needs to build a scope. */
export const MEMBER_SCOPE_SELECT = {
  userId: true,
  orgId: true,
  role: true,
  regions: true,
  assignedJobs: true,
} as const satisfies Prisma.UserOrgRoleSelect

function agencyJobIds(membership: MembershipRow): string[] | undefined {
  if (membership.role !== AGENCY_ROLE) return undefined
  const ids = [...new Set((membership.assignedJobs ?? []).filter((id) => !!id))]
  return ids.length > 0 ? ids : undefined
}

/** Builds a scope from an already-loaded `UserOrgRole` row. */
export function scopeFromMembership(membership: MembershipRow): MemberScope {
  const scope: MemberScope = {
    userId: membership.userId,
    orgId: membership.orgId,
    role: membership.role,
    regions: membership.role === TEAM_ADMIN_ROLE ? [] : normalizeRegionCodes(membership.regions),
  }
  const jobIds = agencyJobIds(membership)
  if (jobIds) scope.jobIds = jobIds
  return scope
}

/** Loads the caller's scope in a specific org; null when not an active member. */
export async function getMemberScope(userId: string, orgId: string): Promise<MemberScope | null> {
  const membership = await prisma.userOrgRole.findFirst({
    where: { userId, orgId, deletedAt: null },
    select: MEMBER_SCOPE_SELECT,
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

function hasJobLimit(scope: MemberScope): scope is MemberScope & { jobIds: string[] } {
  return scope.role !== TEAM_ADMIN_ROLE && !!scope.jobIds && scope.jobIds.length > 0
}

/** No region limit (an AGENCY job limit may still apply — see {@link isUnrestricted}). */
export function isRegionUnrestricted(scope: MemberScope): boolean {
  return scope.role === TEAM_ADMIN_ROLE || scope.regions.length === 0
}

/** Sees the whole org: no region limit and no AGENCY job limit. */
export function isUnrestricted(scope: MemberScope): boolean {
  return isRegionUnrestricted(scope) && !hasJobLimit(scope)
}

export function canManageTeam(scope: MemberScope): boolean {
  return scope.role === TEAM_ADMIN_ROLE
}

export function canManageJobs(scope: MemberScope): boolean {
  return JOB_MANAGER_ROLES.includes(scope.role)
}

/**
 * Prisma `where` fragment for Job queries. Combine with `orgId`, never replace it.
 * The job-id limit sits inside `AND`, never as a top-level `id`, so spreading this
 * next to `id: <requested>` cannot replace the requested id with the assigned list.
 */
export function jobScopeWhere(scope: MemberScope): Prisma.JobWhereInput {
  if (isUnrestricted(scope)) return {}
  const where: Prisma.JobWhereInput = {}
  if (!isRegionUnrestricted(scope)) where.region = { in: [...scope.regions] }
  if (hasJobLimit(scope)) where.AND = [{ id: { in: [...scope.jobIds] } }]
  return where
}

/** Prisma `where` fragment for Application queries (by the job's region / id). */
export function applicationScopeWhere(scope: MemberScope): Prisma.ApplicationWhereInput {
  if (isUnrestricted(scope)) return {}
  return { job: jobScopeWhere(scope) }
}

/** Prisma `where` fragment for Interview queries (by the application's job). */
export function interviewScopeWhere(scope: MemberScope): Prisma.InterviewWhereInput {
  if (isUnrestricted(scope)) return {}
  return { application: applicationScopeWhere(scope) }
}

/**
 * Prisma `where` fragment for Task queries: tasks without an application stay visible
 * to the whole org; a task anchored to an application follows that application's scope.
 * Uses `OR` — do not combine with another top-level `OR`.
 */
export function taskScopeWhere(scope: MemberScope): Prisma.TaskWhereInput {
  if (isUnrestricted(scope)) return {}
  return { OR: [{ applicationId: null }, { application: applicationScopeWhere(scope) }] }
}

/** Whether a region value lies within the member's regions. */
export function isRegionInScope(scope: MemberScope, region: string | null | undefined): boolean {
  if (isRegionUnrestricted(scope)) return true
  const code = toRegionCode(region)
  return code !== null && scope.regions.includes(code)
}

export function canViewJob(scope: MemberScope, job: ScopedJob): boolean {
  if (job.orgId !== scope.orgId || !isRegionInScope(scope, job.region)) return false
  if (hasJobLimit(scope)) return typeof job.id === 'string' && scope.jobIds.includes(job.id)
  return true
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
