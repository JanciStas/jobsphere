import { describe, it, expect } from 'vitest'
import { candidateAreaRedirect, homeWithoutOrganization, callbackFitsPortal } from '../portal'
import { safeCallbackPath } from '../safe-callback'

const base = { orgRoles: [] as string[], hasCandidate: false, isGlobalAdmin: false }

describe('candidateAreaRedirect (who may stay in /dashboard)', () => {
  it('plain candidate stays', () => {
    expect(candidateAreaRedirect({ ...base, hasCandidate: true }, 'sk')).toBeNull()
  })

  it('account with no org and no candidate profile yet stays (fresh candidate)', () => {
    expect(candidateAreaRedirect(base, 'sk')).toBeNull()
  })

  it('employer without candidate profile -> employer portal', () => {
    expect(candidateAreaRedirect({ ...base, orgRoles: ['RECRUITER'] }, 'sk')).toBe('/sk/employer')
    expect(candidateAreaRedirect({ ...base, orgRoles: ['ORG_ADMIN'] }, 'en')).toBe('/en/employer')
  })

  it('agency without candidate profile -> agency portal', () => {
    expect(candidateAreaRedirect({ ...base, orgRoles: ['AGENCY'] }, 'sk')).toBe(
      '/sk/agency/dashboard',
    )
  })

  it('follows the active role when the user holds both employer and agency memberships', () => {
    const identity = { ...base, orgRoles: ['ORG_ADMIN', 'AGENCY'] }
    expect(candidateAreaRedirect({ ...identity, activeRole: 'AGENCY' }, 'sk')).toBe(
      '/sk/agency/dashboard',
    )
    expect(candidateAreaRedirect({ ...identity, activeRole: 'ORG_ADMIN' }, 'sk')).toBe(
      '/sk/employer',
    )
    // stale active role (membership gone) -> falls back to the employer membership
    expect(
      candidateAreaRedirect({ ...base, orgRoles: ['HIRING_MANAGER'], activeRole: 'AGENCY' }, 'sk'),
    ).toBe('/sk/employer')
  })

  it('global admin without candidate profile -> admin', () => {
    expect(candidateAreaRedirect({ ...base, isGlobalAdmin: true }, 'sk')).toBe('/sk/admin')
    expect(
      candidateAreaRedirect({ ...base, isGlobalAdmin: true, orgRoles: ['ORG_ADMIN'] }, 'sk'),
    ).toBe('/sk/admin')
  })

  it('dual-role users with a candidate profile keep access', () => {
    expect(
      candidateAreaRedirect({ ...base, hasCandidate: true, orgRoles: ['ORG_ADMIN'] }, 'sk'),
    ).toBeNull()
    expect(
      candidateAreaRedirect({ ...base, hasCandidate: true, orgRoles: ['AGENCY'] }, 'sk'),
    ).toBeNull()
    expect(candidateAreaRedirect({ ...base, hasCandidate: true, isGlobalAdmin: true }, 'sk')).toBe(
      null,
    )
  })
})

describe('homeWithoutOrganization', () => {
  it('ignores (possibly stale) org fields', () => {
    expect(homeWithoutOrganization({ orgId: 'o1', role: 'ORG_ADMIN' }, 'sk')).toBe('/sk/dashboard')
  })
  it('admin and freelancer go to their own areas', () => {
    expect(homeWithoutOrganization({ isGlobalAdmin: true }, 'sk')).toBe('/sk/admin')
    expect(homeWithoutOrganization({ isFreelancer: true }, 'de')).toBe('/de/freelancer/dashboard')
  })
  it('handles a missing user', () => {
    expect(homeWithoutOrganization(undefined, 'sk')).toBe('/sk/dashboard')
  })
})

describe('callbackFitsPortal', () => {
  it('accepts paths of the chosen portal and neutral paths', () => {
    expect(callbackFitsPortal('/sk/employer/jobs', 'employer', 'sk')).toBe(true)
    expect(callbackFitsPortal('/sk/dashboard/applications/1', 'candidate', 'sk')).toBe(true)
    expect(callbackFitsPortal('/sk/jobs/abc/apply', 'candidate', 'sk')).toBe(true)
    expect(callbackFitsPortal('/sk', 'employer', 'sk')).toBe(true)
  })
  it("rejects another portal's area", () => {
    expect(callbackFitsPortal('/sk/dashboard', 'employer', 'sk')).toBe(false)
    expect(callbackFitsPortal('/sk/employer', 'candidate', 'sk')).toBe(false)
    expect(callbackFitsPortal('/sk/agency/dashboard?x=1', 'employer', 'sk')).toBe(false)
    expect(callbackFitsPortal('/sk/admin', 'agency', 'sk')).toBe(false)
  })
})

describe('safeCallbackPath with a portal', () => {
  it('drops a callback that belongs to another portal', () => {
    expect(safeCallbackPath('/sk/dashboard', 'sk', 'employer')).toBeNull()
    expect(safeCallbackPath('/sk/employer/calendar', 'sk', 'candidate')).toBeNull()
  })
  it('keeps a callback inside the chosen portal', () => {
    expect(safeCallbackPath('/sk/employer/calendar', 'sk', 'employer')).toBe(
      '/sk/employer/calendar',
    )
  })
  it('without a portal behaves as before', () => {
    expect(safeCallbackPath('/sk/dashboard', 'sk')).toBe('/sk/dashboard')
  })
})
