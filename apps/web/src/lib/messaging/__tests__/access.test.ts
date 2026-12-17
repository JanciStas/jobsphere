import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/prisma', () => ({
  prisma: {
    application: { findUnique: vi.fn() },
    userOrgRole: { findFirst: vi.fn() },
    conversation: { findUnique: vi.fn() },
  },
}))

import { prisma } from '@/lib/prisma'
import { canAccessApplicationChat, getConversationAccess } from '../access'

const p = prisma as any

const APP = {
  id: 'app-1',
  orgId: 'org-1',
  deletedAt: null,
  candidate: { userId: 'cand-user' },
  job: { id: 'job-1', orgId: 'org-1', region: 'BA' },
}

beforeEach(() => {
  vi.clearAllMocks()
  p.application.findUnique.mockResolvedValue(APP)
  p.userOrgRole.findFirst.mockResolvedValue(null)
})

describe('canAccessApplicationChat', () => {
  it('lets the candidate of the application in', async () => {
    const access = await canAccessApplicationChat('cand-user', 'app-1')
    expect(access).toMatchObject({
      side: 'candidate',
      orgId: 'org-1',
      candidateUserId: 'cand-user',
    })
    expect(p.userOrgRole.findFirst).not.toHaveBeenCalled()
  })

  it('rejects another candidate (null -> 404)', async () => {
    expect(await canAccessApplicationChat('other-cand', 'app-1')).toBeNull()
  })

  it('lets an active member of the owning org in, scoped to application.orgId', async () => {
    p.userOrgRole.findFirst.mockResolvedValue({
      userId: 'recruiter',
      orgId: 'org-1',
      role: 'RECRUITER',
    })
    const access = await canAccessApplicationChat('recruiter', 'app-1')
    expect(access).toMatchObject({ side: 'org', orgRole: 'RECRUITER' })
    const where = p.userOrgRole.findFirst.mock.calls[0][0].where
    expect(where).toMatchObject({
      userId: 'recruiter',
      orgId: 'org-1',
      deletedAt: null,
      organization: { deletedAt: null },
    })
  })

  it('rejects a regional recruiter outside the job region (404)', async () => {
    p.userOrgRole.findFirst.mockResolvedValue({
      userId: 'recruiter',
      orgId: 'org-1',
      role: 'RECRUITER',
      regions: ['KE'],
    })
    expect(await canAccessApplicationChat('recruiter', 'app-1')).toBeNull()
  })

  it('lets a regional recruiter in when the job is in their region', async () => {
    p.userOrgRole.findFirst.mockResolvedValue({
      userId: 'recruiter',
      orgId: 'org-1',
      role: 'RECRUITER',
      regions: ['BA', 'TT'],
    })
    expect(await canAccessApplicationChat('recruiter', 'app-1')).toMatchObject({ side: 'org' })
  })

  it('2026-11-A1: an AGENCY with assignedJobs only reaches chats of those jobs', async () => {
    const agency = (assignedJobs: string[]) => ({
      userId: 'agency',
      orgId: 'org-1',
      role: 'AGENCY',
      regions: [],
      assignedJobs,
    })
    p.userOrgRole.findFirst.mockResolvedValue(agency(['job-9']))
    expect(await canAccessApplicationChat('agency', 'app-1')).toBeNull()
    expect(p.userOrgRole.findFirst.mock.calls[0][0].select).toMatchObject({ assignedJobs: true })
    expect(p.application.findUnique.mock.calls[0][0].select.job.select).toMatchObject({ id: true })

    p.userOrgRole.findFirst.mockResolvedValue(agency(['job-1']))
    expect(await canAccessApplicationChat('agency', 'app-1')).toMatchObject({ side: 'org' })

    p.userOrgRole.findFirst.mockResolvedValue(agency([]))
    expect(await canAccessApplicationChat('agency', 'app-1')).toMatchObject({ side: 'org' })
  })

  it('rejects a member of another org', async () => {
    p.userOrgRole.findFirst.mockResolvedValue(null)
    expect(await canAccessApplicationChat('foreign-recruiter', 'app-1')).toBeNull()
  })

  it('rejects unknown and deleted applications', async () => {
    p.application.findUnique.mockResolvedValueOnce(null)
    expect(await canAccessApplicationChat('cand-user', 'nope')).toBeNull()
    p.application.findUnique.mockResolvedValueOnce({ ...APP, deletedAt: new Date() })
    expect(await canAccessApplicationChat('cand-user', 'app-1')).toBeNull()
  })

  it('reports a candidate without account (org side still has access)', async () => {
    p.application.findUnique.mockResolvedValue({ ...APP, candidate: { userId: null } })
    p.userOrgRole.findFirst.mockResolvedValue({
      userId: 'admin',
      orgId: 'org-1',
      role: 'ORG_ADMIN',
    })
    const access = await canAccessApplicationChat('admin', 'app-1')
    expect(access).toMatchObject({ side: 'org', candidateUserId: null })
  })
})

describe('getConversationAccess', () => {
  const CONV = { id: 'c1', applicationId: 'app-1', orgId: 'org-1', candidateUserId: 'cand-user' }

  it('returns conversation + access for participants', async () => {
    p.conversation.findUnique.mockResolvedValue(CONV)
    const found = await getConversationAccess('cand-user', 'c1')
    expect(found?.conversation).toEqual(CONV)
    expect(found?.access.side).toBe('candidate')
  })

  it('null for unknown conversation and for outsiders', async () => {
    p.conversation.findUnique.mockResolvedValueOnce(null)
    expect(await getConversationAccess('cand-user', 'x')).toBeNull()
    p.conversation.findUnique.mockResolvedValueOnce(CONV)
    expect(await getConversationAccess('stranger', 'c1')).toBeNull()
  })

  it('null when the conversation was opened for a different candidate account', async () => {
    p.conversation.findUnique.mockResolvedValue({ ...CONV, candidateUserId: 'old-account' })
    expect(await getConversationAccess('cand-user', 'c1')).toBeNull()
  })
})
