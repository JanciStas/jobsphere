/**
 * Login/signup portals (role-specific entry points).
 *
 * Pure helpers (no Prisma / no React) so they can be shared by the server-side
 * `authorize` in lib/auth.ts, the middleware and the login/signup clients.
 */

export const PORTALS = ['candidate', 'agency', 'freelancer', 'employer', 'admin'] as const
export type Portal = (typeof PORTALS)[number]

/**
 * Portals shown to the public (role cards, signup, "wrong portal" hints).
 * `admin` is reachable only by typing /login/admin — it is never advertised.
 */
export type PublicPortal = Exclude<Portal, 'admin'>
export const PUBLIC_PORTALS: readonly PublicPortal[] = PORTALS.filter(
  (p): p is PublicPortal => p !== 'admin',
)

export function isPublicPortal(value: unknown): value is PublicPortal {
  return isPortal(value) && value !== 'admin'
}

const EMPLOYER_ROLES = ['ORG_ADMIN', 'RECRUITER', 'HIRING_MANAGER']

export function isPortal(value: unknown): value is Portal {
  return typeof value === 'string' && (PORTALS as readonly string[]).includes(value)
}

export interface PortalIdentity {
  /** UserOrgRole.role values of the user's (non-deleted) memberships. */
  orgRoles: readonly string[]
  hasCandidate: boolean
  hasFreelancer: boolean
  /** User.isGlobalAdmin — optional so existing callers stay valid. */
  isGlobalAdmin?: boolean
}

/**
 * Does the account hold the identity required by the portal?
 *  - candidate: has a Candidate row, or has neither an org role nor a FreelancerProfile
 *  - agency: UserOrgRole.role === 'AGENCY'
 *  - freelancer: has a FreelancerProfile
 *  - employer: ORG_ADMIN / RECRUITER / HIRING_MANAGER membership
 *  - admin: User.isGlobalAdmin
 */
export function userMatchesPortal(portal: Portal, identity: PortalIdentity): boolean {
  const { orgRoles, hasCandidate, hasFreelancer, isGlobalAdmin } = identity
  switch (portal) {
    case 'candidate':
      return hasCandidate || (orgRoles.length === 0 && !hasFreelancer)
    case 'agency':
      return orgRoles.includes('AGENCY')
    case 'freelancer':
      return hasFreelancer
    case 'employer':
      return orgRoles.some((r) => EMPLOYER_ROLES.includes(r))
    case 'admin':
      return isGlobalAdmin === true
    default:
      return false
  }
}

/**
 * Public portals this account may sign in through (used to guide a user who picked the wrong
 * one). The hidden `admin` portal is never suggested.
 */
export function matchingPortals(identity: PortalIdentity): PublicPortal[] {
  return PUBLIC_PORTALS.filter((p) => userMatchesPortal(p, identity))
}

/** Where to land after sign-in / sign-up for a given portal (locale-prefixed). */
export function portalHome(portal: Portal, locale: string): string {
  switch (portal) {
    case 'agency':
      return `/${locale}/agency/dashboard`
    case 'freelancer':
      return `/${locale}/freelancer/dashboard`
    case 'employer':
      return `/${locale}/employer`
    case 'admin':
      return `/${locale}/admin`
    default:
      return `/${locale}/dashboard`
  }
}

/** Which portal a (locale-less) protected path clearly belongs to, else null. */
export function portalForPath(pathWithoutLocale: string): Portal | null {
  if (pathWithoutLocale === '/admin' || pathWithoutLocale.startsWith('/admin/')) return 'admin'
  if (pathWithoutLocale === '/agency' || pathWithoutLocale.startsWith('/agency/')) return 'agency'
  if (pathWithoutLocale === '/freelancer' || pathWithoutLocale.startsWith('/freelancer/'))
    return 'freelancer'
  if (pathWithoutLocale === '/employer' || pathWithoutLocale.startsWith('/employer/'))
    return 'employer'
  if (pathWithoutLocale === '/dashboard' || pathWithoutLocale.startsWith('/dashboard/'))
    return 'candidate'
  return null
}

// ---------------------------------------------------------------------------
// Landing-area decisions
// ---------------------------------------------------------------------------

/** Live (DB-derived) identity used to decide who may stay in the candidate area. */
export interface CandidateAreaIdentity {
  orgRoles: readonly string[]
  hasCandidate: boolean
  isGlobalAdmin?: boolean
  /** Role of the session's active org — decides employer vs. agency for dual members. */
  activeRole?: string | null
}

/**
 * `/dashboard/**` is the candidate area. An employer, agency or global-admin account that has
 * no candidate profile has nothing to do there, so it is sent to its own portal home (same
 * precedence as `describeAccount` in components/layout/header.tsx: admin > agency > employer).
 * Dual-role users WITH a candidate profile keep access. Returns the redirect target, or null
 * when the user may stay.
 */
export function candidateAreaRedirect(
  identity: CandidateAreaIdentity,
  locale: string,
): string | null {
  if (identity.hasCandidate) return null
  if (identity.isGlobalAdmin) return portalHome('admin', locale)

  const { orgRoles, activeRole } = identity
  if (orgRoles.length === 0) return null

  const activeIsHeld = !!activeRole && orgRoles.includes(activeRole)
  if (activeIsHeld && activeRole === 'AGENCY') return portalHome('agency', locale)
  if (orgRoles.some((r) => EMPLOYER_ROLES.includes(r))) return portalHome('employer', locale)
  if (orgRoles.includes('AGENCY')) return portalHome('agency', locale)
  return null
}

/** Session flags (subset of `session.user`) used to pick a home. */
export interface SessionAccountFlags {
  role?: string | null
  orgId?: string | null
  isGlobalAdmin?: boolean | null
  isFreelancer?: boolean | null
}

/**
 * Home for a user who turned out to have no (usable) organization membership. Deliberately
 * ignores `role`/`orgId` — when this is called they are stale or absent — so it can never
 * bounce the user back into the employer/agency area (redirect loop).
 */
export function homeWithoutOrganization(
  user: SessionAccountFlags | null | undefined,
  locale: string,
): string {
  if (user?.isGlobalAdmin) return portalHome('admin', locale)
  if (user?.isFreelancer) return portalHome('freelancer', locale)
  return portalHome('candidate', locale)
}

/**
 * Does a (locale-prefixed, already sanitised) callback path fit the portal the user signed in
 * through? A path that clearly belongs to ANOTHER portal's area must not win over the chosen
 * portal (e.g. `/sk/dashboard` left over from a candidate link when signing in as employer).
 * Neutral paths (job detail, apply flow, homepage …) fit every portal.
 */
export function callbackFitsPortal(path: string, portal: Portal, locale: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? ''
  const prefix = `/${locale}`
  const withoutLocale = pathname.startsWith(prefix)
    ? pathname.slice(prefix.length) || '/'
    : pathname
  const owner = portalForPath(withoutLocale)
  return owner === null || owner === portal
}
