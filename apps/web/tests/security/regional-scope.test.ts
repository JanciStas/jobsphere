/**
 * Regional recruiters & team hierarchy (finding 2026-11-A1, Filip feedback).
 *
 * Drives the real route handlers with a mocked Prisma layer:
 *  - a recruiter limited to BA cannot edit, close, create or open anything in KE
 *    (404 for existing items, 403 for creating into a foreign region);
 *  - the main recruiter (ORG_ADMIN) can;
 *  - team management stays ORG_ADMIN-only and keeps at least one ORG_ADMIN.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/rate-limit', () => ({ withRateLimit: (h: unknown) => h }))
vi.mock('@/lib/csrf', () => ({ withCsrfProtection: (h: unknown) => h }))
vi.mock('@/lib/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    apiRequest: vi.fn(),
    apiError: vi.fn(),
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/errors', () => ({
  errorResponse: () => ({ error: 'Internal error', statusCode: 500 }),
}))
vi.mock('@/lib/entitlements', () => ({
  checkEntitlement: vi.fn().mockResolvedValue(true),
  consumeEntitlement: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/lib/audit-log', () => ({ createAuditLog: vi.fn().mockResolvedValue(undefined) }))
vi.mock('bcryptjs', () => ({ hash: vi.fn().mockResolvedValue('hashed') }))

const { authMock, sendEmail } = vi.hoisted(() => ({ authMock: vi.fn(), sendEmail: vi.fn() }))
vi.mock('@/lib/auth', () => ({
  auth: authMock,
  requireAuth: authMock,
  UnauthorizedError: class UnauthorizedError extends Error {},
}))
vi.mock('@/lib/email', () => ({
  sendEmail,
  sendStatusChangeEmail: vi.fn().mockResolvedValue(undefined),
  getInvitationEmail: ({ actionUrl }: { actionUrl: string }) => `<a href="${actionUrl}">x</a>`,
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    userOrgRole: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    job: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    application: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    applicationActivity: { create: vi.fn() },
    verificationToken: { deleteMany: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(),
  },
}))

import { prisma } from '@/lib/prisma'
import { POST as createJob } from '@/app/api/jobs/route'
import { PUT as putJob, DELETE as deleteJob } from '@/app/api/jobs/[id]/route'
import { GET as getApplication, PATCH as patchApplication } from '@/app/api/applications/[id]/route'
import { POST as inviteMember } from '@/app/api/organizations/current/members/route'
import { PATCH as patchMember } from '@/app/api/organizations/current/members/[userId]/route'
import { POST as resendInvite } from '@/app/api/organizations/current/members/[userId]/resend-invite/route'

const asMock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

function jsonReq(method: string, body: Record<string, unknown>) {
  return new Request('http://localhost/api/x', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

const BA_RECRUITER = { userId: 'u1', orgId: 'org1', role: 'RECRUITER', regions: ['BA'] }
const ADMIN = { userId: 'u1', orgId: 'org1', role: 'ORG_ADMIN', regions: [] }

const jobIn = (region: string | null, member: Record<string, unknown>) => ({
  id: 'job1',
  orgId: 'org1',
  region,
  status: 'PUBLISHED',
  description: 'x'.repeat(60),
  publishedAt: new Date(),
  organization: { users: [member] },
})

const applicationIn = (region: string) => ({
  id: 'app1',
  orgId: 'org1',
  stage: 'NEW',
  rejectedAt: null,
  candidate: { userId: 'someone-else' },
  job: { orgId: 'org1', region },
})

beforeEach(() => {
  vi.clearAllMocks()
  authMock.mockResolvedValue({ user: { id: 'u1', email: 'u1@example.com', activeOrgId: 'org1' } })
  asMock(prisma.$transaction).mockImplementation(async (ops: unknown[]) => Promise.all(ops))
  asMock(prisma.job.update).mockResolvedValue({ id: 'job1' })
  asMock(prisma.application.update).mockResolvedValue({ id: 'app1' })
  sendEmail.mockResolvedValue({ success: true })
})

describe('jobs — regional recruiter', () => {
  it('cannot PATCH a job in another region (404, nothing written)', async () => {
    asMock(prisma.job.findFirst).mockResolvedValue(jobIn('KE', BA_RECRUITER))
    const res = await putJob(jsonReq('PATCH', { title: 'Hacked title' }), {
      params: { id: 'job1' },
    })
    expect(res.status).toBe(404)
    expect(prisma.job.update).not.toHaveBeenCalled()
  })

  it('cannot DELETE a job in another region (404)', async () => {
    asMock(prisma.job.findFirst).mockResolvedValue(jobIn('KE', BA_RECRUITER))
    const res = await deleteJob(new Request('http://localhost/api/x', { method: 'DELETE' }), {
      params: { id: 'job1' },
    })
    expect(res.status).toBe(404)
    expect(prisma.job.update).not.toHaveBeenCalled()
  })

  it('cannot touch a region-less job either', async () => {
    asMock(prisma.job.findFirst).mockResolvedValue(jobIn(null, BA_RECRUITER))
    const res = await putJob(jsonReq('PATCH', { title: 'Hacked title' }), {
      params: { id: 'job1' },
    })
    expect(res.status).toBe(404)
  })

  it('cannot move an own job into another region (403)', async () => {
    asMock(prisma.job.findFirst).mockResolvedValue(jobIn('BA', BA_RECRUITER))
    const res = await putJob(jsonReq('PATCH', { region: 'KE' }), { params: { id: 'job1' } })
    expect(res.status).toBe(403)
    expect(prisma.job.update).not.toHaveBeenCalled()
  })

  it('can edit a job in their own region', async () => {
    asMock(prisma.job.findFirst).mockResolvedValue(jobIn('BA', BA_RECRUITER))
    const res = await putJob(jsonReq('PATCH', { title: 'New title' }), { params: { id: 'job1' } })
    expect(res.status).toBe(200)
  })

  it('cannot create a job in another region (403)', async () => {
    asMock(prisma.user.findUnique).mockResolvedValue({
      organizations: [{ ...BA_RECRUITER, organization: { id: 'org1' } }],
    })
    const res = await createJob(
      jsonReq('POST', {
        title: 'Skladník',
        description: 'd'.repeat(60),
        workMode: 'ONSITE',
        region: 'KE',
      }),
    )
    expect(res.status).toBe(403)
    expect(prisma.job.create).not.toHaveBeenCalled()
  })

  it('creates a job in their own region, stored as the region code', async () => {
    asMock(prisma.user.findUnique).mockResolvedValue({
      organizations: [{ ...BA_RECRUITER, organization: { id: 'org1' } }],
    })
    asMock(prisma.job.create).mockResolvedValue({ id: 'job2' })
    const res = await createJob(
      jsonReq('POST', {
        title: 'Skladník',
        description: 'd'.repeat(60),
        workMode: 'ONSITE',
        region: 'ba',
      }),
    )
    expect(res.status).toBe(201)
    expect(asMock(prisma.job.create).mock.calls[0][0].data.region).toBe('BA')
  })
})

describe('jobs — main recruiter (ORG_ADMIN)', () => {
  it('can PATCH and DELETE a job in any region', async () => {
    asMock(prisma.job.findFirst).mockResolvedValue(jobIn('KE', ADMIN))
    const patched = await putJob(jsonReq('PATCH', { title: 'Edited by admin' }), {
      params: { id: 'job1' },
    })
    expect(patched.status).toBe(200)

    const deleted = await deleteJob(new Request('http://localhost/api/x', { method: 'DELETE' }), {
      params: { id: 'job1' },
    })
    expect(deleted.status).toBe(200)
  })

  it('can create a job in any region', async () => {
    asMock(prisma.user.findUnique).mockResolvedValue({
      organizations: [{ ...ADMIN, organization: { id: 'org1' } }],
    })
    asMock(prisma.job.create).mockResolvedValue({ id: 'job3' })
    const res = await createJob(
      jsonReq('POST', {
        title: 'Vodič',
        description: 'd'.repeat(60),
        workMode: 'ONSITE',
        region: 'KE',
      }),
    )
    expect(res.status).toBe(201)
  })
})

describe('applicants — regional scope', () => {
  it('a BA recruiter cannot open a KE applicant (404)', async () => {
    asMock(prisma.application.findUnique).mockResolvedValue(applicationIn('KE'))
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(BA_RECRUITER)
    const res = await getApplication(new Request('http://localhost/api/x'), {
      params: { id: 'app1' },
    })
    expect(res.status).toBe(404)
  })

  it('a BA recruiter cannot move a KE applicant to another stage (404)', async () => {
    asMock(prisma.application.findUnique).mockResolvedValue(applicationIn('KE'))
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(BA_RECRUITER)
    const res = await patchApplication(jsonReq('PATCH', { stage: 'REJECTED' }), {
      params: { id: 'app1' },
    })
    expect(res.status).toBe(404)
    expect(prisma.application.update).not.toHaveBeenCalled()
  })

  it('a BA recruiter opens a BA applicant, ORG_ADMIN opens a KE one', async () => {
    asMock(prisma.application.findUnique).mockResolvedValue(applicationIn('BA'))
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(BA_RECRUITER)
    const own = await getApplication(new Request('http://localhost/api/x'), {
      params: { id: 'app1' },
    })
    expect(own.status).toBe(200)

    asMock(prisma.application.findUnique).mockResolvedValue(applicationIn('KE'))
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(ADMIN)
    const admin = await getApplication(new Request('http://localhost/api/x'), {
      params: { id: 'app1' },
    })
    expect(admin.status).toBe(200)
  })
})

describe('team management', () => {
  it('only an ORG_ADMIN can invite (403 otherwise)', async () => {
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(null)
    const res = await inviteMember(jsonReq('POST', { email: 'a@b.sk', role: 'RECRUITER' }))
    expect(res.status).toBe(403)
    // The admin lookup itself demands the ORG_ADMIN role.
    expect(asMock(prisma.userOrgRole.findFirst).mock.calls[0][0].where.role).toBe('ORG_ADMIN')
    expect(prisma.userOrgRole.create).not.toHaveBeenCalled()
  })

  it('rejects unknown region codes (400)', async () => {
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue({
      ...ADMIN,
      organization: { name: 'Acme' },
    })
    const res = await inviteMember(
      jsonReq('POST', { email: 'a@b.sk', role: 'RECRUITER', regions: ['XX'] }),
    )
    expect(res.status).toBe(400)
  })

  it('an existing account is added with regions — no new user, "added" e-mail', async () => {
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue({
      ...ADMIN,
      organization: { name: 'Acme' },
    })
    asMock(prisma.user.findUnique).mockResolvedValue({ id: 'u9', email: 'eva@firma.sk' })
    asMock(prisma.userOrgRole.findUnique).mockResolvedValue(null)
    asMock(prisma.userOrgRole.create).mockResolvedValue({
      userId: 'u9',
      orgId: 'org1',
      role: 'RECRUITER',
      regions: ['ZA', 'BA'],
      createdAt: new Date(),
      user: {
        id: 'u9',
        name: 'Eva',
        email: 'eva@firma.sk',
        avatar: null,
        lastLoginAt: new Date(),
        _count: { accounts: 0 },
      },
    })

    const res = await inviteMember(
      jsonReq('POST', { email: 'Eva@Firma.sk', role: 'RECRUITER', regions: ['ZA', 'BA', 'ZA'] }),
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.isNewUser).toBe(false)
    expect(body.member.regions).toEqual(['BA', 'ZA'])
    expect(prisma.user.create).not.toHaveBeenCalled()
    expect(prisma.verificationToken.create).not.toHaveBeenCalled()
    expect(asMock(prisma.userOrgRole.create).mock.calls[0][0].data).toMatchObject({
      userId: 'u9',
      orgId: 'org1',
      role: 'RECRUITER',
      regions: ['BA', 'ZA'],
    })
    expect(sendEmail.mock.calls[0][0].html).toContain('/login')
  })

  it('an ORG_ADMIN invite never stores regions', async () => {
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue({
      ...ADMIN,
      organization: { name: 'Acme' },
    })
    asMock(prisma.user.findUnique).mockResolvedValue(null)
    asMock(prisma.user.create).mockResolvedValue({ id: 'u10', email: 'new@firma.sk' })
    asMock(prisma.userOrgRole.create).mockResolvedValue(null)
    const res = await inviteMember(
      jsonReq('POST', { email: 'new@firma.sk', role: 'ORG_ADMIN', regions: ['KE'] }),
    )
    expect(res.status).toBe(200)
    expect(asMock(prisma.userOrgRole.create).mock.calls[0][0].data.regions).toEqual([])
  })

  it('cannot demote the last ORG_ADMIN', async () => {
    asMock(prisma.userOrgRole.findFirst)
      .mockResolvedValueOnce(ADMIN) // caller
      .mockResolvedValueOnce({ userId: 'u2', orgId: 'org1', role: 'ORG_ADMIN', regions: [] })
    asMock(prisma.userOrgRole.count).mockResolvedValue(0)
    const res = await patchMember(jsonReq('PATCH', { role: 'RECRUITER' }), {
      params: { userId: 'u2' },
    })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('LAST_ADMIN')
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('cannot change their own role or regions', async () => {
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(ADMIN)
    const res = await patchMember(jsonReq('PATCH', { role: 'RECRUITER' }), {
      params: { userId: 'u1' },
    })
    expect(res.status).toBe(400)
  })

  it('a non-admin cannot edit members (403)', async () => {
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(null)
    const res = await patchMember(jsonReq('PATCH', { regions: ['BA'] }), {
      params: { userId: 'u2' },
    })
    expect(res.status).toBe(403)
  })

  it('updates regions of a recruiter and revokes their sessions', async () => {
    asMock(prisma.userOrgRole.findFirst)
      .mockResolvedValueOnce(ADMIN)
      .mockResolvedValueOnce({ userId: 'u2', orgId: 'org1', role: 'RECRUITER', regions: [] })
    asMock(prisma.userOrgRole.update).mockResolvedValue({ userId: 'u2', role: 'RECRUITER' })
    asMock(prisma.user.update).mockResolvedValue({ id: 'u2' })
    const res = await patchMember(jsonReq('PATCH', { regions: ['KE', 'PO'] }), {
      params: { userId: 'u2' },
    })
    expect(res.status).toBe(200)
    expect(asMock(prisma.userOrgRole.update).mock.calls[0][0].data).toEqual({
      role: 'RECRUITER',
      regions: ['PO', 'KE'],
    })
    expect(asMock(prisma.user.update).mock.calls[0][0].data).toEqual({
      sessionEpoch: { increment: 1 },
    })
  })

  it('resend-invite refuses members who already signed in (409)', async () => {
    asMock(prisma.userOrgRole.findFirst)
      .mockResolvedValueOnce({ ...ADMIN, organization: { name: 'Acme' } })
      .mockResolvedValueOnce({
        userId: 'u2',
        role: 'RECRUITER',
        user: { id: 'u2', email: 'x@y.sk', lastLoginAt: new Date(), _count: { accounts: 0 } },
      })
    const res = await resendInvite(new Request('http://localhost/api/x', { method: 'POST' }), {
      params: { userId: 'u2' },
    })
    expect(res.status).toBe(409)
    expect(prisma.verificationToken.create).not.toHaveBeenCalled()
  })

  it('resend-invite issues a hashed PASSWORD_RESET token for a pending member', async () => {
    asMock(prisma.userOrgRole.findFirst)
      .mockResolvedValueOnce({ ...ADMIN, organization: { name: 'Acme' } })
      .mockResolvedValueOnce({
        userId: 'u2',
        role: 'RECRUITER',
        user: { id: 'u2', email: 'x@y.sk', lastLoginAt: null, _count: { accounts: 0 } },
      })
    const res = await resendInvite(new Request('http://localhost/api/x', { method: 'POST' }), {
      params: { userId: 'u2' },
    })
    expect(res.status).toBe(200)
    expect(asMock(prisma.verificationToken.deleteMany).mock.calls[0][0].where).toEqual({
      identifier: 'x@y.sk',
      type: 'PASSWORD_RESET',
    })
    const stored = asMock(prisma.verificationToken.create).mock.calls[0][0].data
    expect(stored.type).toBe('PASSWORD_RESET')
    const link = sendEmail.mock.calls[0][0].html.match(/token=([a-f0-9]+)/)[1]
    // The link carries the raw token; the DB only ever holds its SHA-256.
    const { createHash } = await import('node:crypto')
    expect(stored.token).toBe(createHash('sha256').update(link).digest('hex'))
  })

  it('a non-admin cannot resend invitations (403)', async () => {
    asMock(prisma.userOrgRole.findFirst).mockResolvedValue(null)
    const res = await resendInvite(new Request('http://localhost/api/x', { method: 'POST' }), {
      params: { userId: 'u2' },
    })
    expect(res.status).toBe(403)
  })
})
