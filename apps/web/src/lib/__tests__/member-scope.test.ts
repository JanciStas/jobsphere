import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/prisma', () => ({ prisma: { userOrgRole: { findFirst: vi.fn() } } }))
vi.mock('@/lib/api-helpers', () => ({ resolveActiveMembership: vi.fn() }))

import { prisma } from '@/lib/prisma'
import {
  scopeFromMembership,
  getMemberScope,
  jobScopeWhere,
  applicationScopeWhere,
  interviewScopeWhere,
  canManageJob,
  canViewJob,
  canViewApplication,
  canAssignJobRegion,
  canManageTeam,
  isUnrestricted,
} from '@/lib/auth/member-scope'
import { normalizeRegionCodes, toRegionCode } from '@/lib/regions'

const scope = (role: string, regions: string[] = []) =>
  scopeFromMembership({ userId: 'u1', orgId: 'org1', role, regions })

describe('regions', () => {
  it('normalizes codes: case, duplicates, unknown values, canonical order', () => {
    expect(normalizeRegionCodes(['ke', 'BA', 'BA', 'XX', ' za '])).toEqual(['BA', 'ZA', 'KE'])
    expect(normalizeRegionCodes(null)).toEqual([])
  })

  it('maps only codes, not free text', () => {
    expect(toRegionCode('ba')).toBe('BA')
    expect(toRegionCode('Bratislava')).toBeNull()
    expect(toRegionCode(null)).toBeNull()
  })
})

describe('member scope', () => {
  it('ORG_ADMIN is unrestricted even with regions stored', () => {
    const s = scope('ORG_ADMIN', ['BA'])
    expect(s.regions).toEqual([])
    expect(isUnrestricted(s)).toBe(true)
    expect(jobScopeWhere(s)).toEqual({})
    expect(canManageTeam(s)).toBe(true)
  })

  it('recruiter without regions sees every region (and region-less jobs)', () => {
    const s = scope('RECRUITER')
    expect(isUnrestricted(s)).toBe(true)
    expect(canManageJob(s, { orgId: 'org1', region: null })).toBe(true)
    expect(canManageTeam(s)).toBe(false)
  })

  it('scoped recruiter is limited to their regions', () => {
    const s = scope('RECRUITER', ['BA', 'TT'])
    expect(jobScopeWhere(s)).toEqual({ region: { in: ['BA', 'TT'] } })
    expect(applicationScopeWhere(s)).toEqual({ job: { region: { in: ['BA', 'TT'] } } })
    expect(interviewScopeWhere(s)).toEqual({
      application: { job: { region: { in: ['BA', 'TT'] } } },
    })
    expect(canManageJob(s, { orgId: 'org1', region: 'BA' })).toBe(true)
    expect(canManageJob(s, { orgId: 'org1', region: 'KE' })).toBe(false)
    expect(canManageJob(s, { orgId: 'org1', region: null })).toBe(false)
    expect(canAssignJobRegion(s, 'TT')).toBe(true)
    expect(canAssignJobRegion(s, 'KE')).toBe(false)
    expect(canAssignJobRegion(s, null)).toBe(false)
  })

  it('never crosses organizations', () => {
    const s = scope('ORG_ADMIN')
    expect(canViewJob(s, { orgId: 'org2', region: 'BA' })).toBe(false)
    expect(canViewApplication(s, { orgId: 'org2', job: { orgId: 'org2', region: 'BA' } })).toBe(
      false,
    )
  })

  it('hiring manager can view in-region applications but cannot manage jobs', () => {
    const s = scope('HIRING_MANAGER', ['ZA'])
    expect(canViewApplication(s, { orgId: 'org1', job: { orgId: 'org1', region: 'ZA' } })).toBe(
      true,
    )
    expect(canViewApplication(s, { orgId: 'org1', job: { orgId: 'org1', region: 'BA' } })).toBe(
      false,
    )
    expect(canManageJob(s, { orgId: 'org1', region: 'ZA' })).toBe(false)
  })

  it('getMemberScope loads the active membership only', async () => {
    const findFirst = prisma.userOrgRole.findFirst as unknown as ReturnType<typeof vi.fn>
    findFirst.mockResolvedValueOnce({
      userId: 'u1',
      orgId: 'org1',
      role: 'SUB_HR',
      regions: ['po'],
    })
    await expect(getMemberScope('u1', 'org1')).resolves.toEqual({
      userId: 'u1',
      orgId: 'org1',
      role: 'SUB_HR',
      regions: ['PO'],
    })
    expect(findFirst.mock.calls[0][0].where).toEqual({
      userId: 'u1',
      orgId: 'org1',
      deletedAt: null,
    })
    findFirst.mockResolvedValueOnce(null)
    await expect(getMemberScope('u1', 'org1')).resolves.toBeNull()
  })
})
