/**
 * Org resolution for /api/employer/jobs/{import,export}. The org ALWAYS comes from the
 * session's active membership (or the oldest live one), never from the request.
 *
 * The caller passes the user id it got from auth() itself, so the route body visibly
 * establishes the caller (route-wrapper contract).
 */

import { NextResponse } from 'next/server'
import { resolveActiveMembership } from '@/lib/api-helpers'

/** Roles that may create jobs — same rule as POST /api/jobs (AUTH-006). */
export const JOB_WRITE_ROLES = ['ORG_ADMIN', 'RECRUITER'] as const

export interface JobImportContext {
  orgId: string
  role: string
}

export async function resolveJobImportOrg(
  userId: string,
  activeOrgId: string | null | undefined,
  options: { requireWrite: boolean },
): Promise<{ ok: true; ctx: JobImportContext } | { ok: false; response: Response }> {
  const membership = await resolveActiveMembership(userId, activeOrgId, {
    organization: { select: { id: true, deletedAt: true } },
  })
  if (!membership) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Organization not found' }, { status: 404 }),
    }
  }
  if (membership.organization.deletedAt) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Organization is suspended', code: 'org_suspended' },
        { status: 403 },
      ),
    }
  }
  if (options.requireWrite && !(JOB_WRITE_ROLES as readonly string[]).includes(membership.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'You do not have permission to import jobs' },
        { status: 403 },
      ),
    }
  }
  return { ok: true, ctx: { orgId: membership.orgId, role: membership.role } }
}
