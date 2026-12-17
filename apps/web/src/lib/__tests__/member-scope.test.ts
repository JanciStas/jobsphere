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

  describe('AGENCY with assignedJobs (2026-11-A1)', () => {
    const agency = (assignedJobs: string[] | null, regions: string[] = []) =>
      scopeFromMembership({ userId: 'u1', orgId: 'org1', role: 'AGENCY', regions, assignedJobs })

    it('empty assignedJobs keeps the current behaviour (whole org / regions)', () => {
      for (const s of [agency([]), agency(null)]) {
        expect(s.jobIds).toBeUndefined()
        expect(isUnrestricted(s)).toBe(true)
        expect(jobScopeWhere(s)).toEqual({})
        expect(canViewJob(s, { id: 'any', orgId: 'org1', region: null })).toBe(true)
      }
    })

    it('limits jobs, applications and interviews to the assigned jobs', () => {
      const s = agency(['j1', 'j2', 'j1'])
      expect(s.jobIds).toEqual(['j1', 'j2'])
      expect(isUnrestricted(s)).toBe(false)
      // AND, never a top-level `id` — callers spread this next to `id: <requested>`.
      expect(jobScopeWhere(s)).toEqual({ AND: [{ id: { in: ['j1', 'j2'] } }] })
      expect(applicationScopeWhere(s)).toEqual({ job: { AND: [{ id: { in: ['j1', 'j2'] } }] } })
      expect(interviewScopeWhere(s)).toEqual({
        application: { job: { AND: [{ id: { in: ['j1', 'j2'] } }] } },
      })
      expect(canViewJob(s, { id: 'j1', orgId: 'org1', region: null })).toBe(true)
      expect(canViewJob(s, { id: 'j3', orgId: 'org1', region: null })).toBe(false)
      expect(
        canViewApplication(s, { orgId: 'org1', job: { id: 'j2', orgId: 'org1', region: 'BA' } }),
      ).toBe(true)
      expect(
        canViewApplication(s, { orgId: 'org1', job: { id: 'j9', orgId: 'org1', region: 'BA' } }),
      ).toBe(false)
    })

    it('a spread next to a requested id cannot widen the lookup to another assigned job', () => {
      const s = agency(['j1'])
      const where = { id: 'j-requested', orgId: 'org1', ...jobScopeWhere(s) }
      expect(where.id).toBe('j-requested')
    })

    it('combines with regions (both must hold)', () => {
      const s = agency(['j1'], ['BA'])
      expect(jobScopeWhere(s)).toEqual({
        region: { in: ['BA'] },
        AND: [{ id: { in: ['j1'] } }],
      })
      expect(canViewJob(s, { id: 'j1', orgId: 'org1', region: 'KE' })).toBe(false)
      expect(canViewJob(s, { id: 'j1', orgId: 'org1', region: 'BA' })).toBe(true)
    })

    it('fails closed when the caller did not load the job id', () => {
      const s = agency(['j1'])
      expect(canViewJob(s, { orgId: 'org1', region: null } as any)).toBe(false)
    })

    it('assignedJobs only restrict the AGENCY role', () => {
      const s = scopeFromMembership({
        userId: 'u1',
        orgId: 'org1',
        role: 'RECRUITER',
        regions: [],
        assignedJobs: ['j1'],
      })
      expect(s.jobIds).toBeUndefined()
      expect(isUnrestricted(s)).toBe(true)
    })

    it('an agency stays read-only', () => {
      const s = agency(['j1'])
      expect(canManageJob(s, { id: 'j1', orgId: 'org1', region: null })).toBe(false)
    })
  })

  it('getMemberScope selects assignedJobs so the AGENCY limit is applied', async () => {
    const findFirst = prisma.userOrgRole.findFirst as unknown as ReturnType<typeof vi.fn>
    findFirst.mockResolvedValueOnce({
      userId: 'u1',
      orgId: 'org1',
      role: 'AGENCY',
      regions: [],
      assignedJobs: ['j1'],
    })
    const s = await getMemberScope('u1', 'org1')
    expect(s?.jobIds).toEqual(['j1'])
    expect(findFirst.mock.calls.at(-1)[0].select).toMatchObject({ assignedJobs: true })
    findFirst.mockClear()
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
