/**
 * GET /api/interviews/[id]/ics — authorisation.
 * Org member of interview.orgId: 200. Candidate owning the application: 200.
 * Member of another org, another candidate, unknown id: 404 (no existence leak).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/rate-limit', () => ({ withRateLimit: (handler: any) => handler }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock('@/lib/auth', () => ({ auth }))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    interview: { findUnique: vi.fn() },
    userOrgRole: { findFirst: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}))

import { GET } from '../route'
import { prisma } from '@/lib/prisma'

const ctx = { params: Promise.resolve({ id: 'int-1' }) }
const req = {} as Request

const row = {
  id: 'int-1',
  orgId: 'org-1',
  type: 'VIDEO',
  status: 'SCHEDULED',
  scheduledAt: new Date('2026-12-18T09:00:00.000Z'),
  durationMin: 30,
  location: null,
  meetingUrl: 'https://meet.example.com/abc',
  notes: 'TAJNÉ',
  createdAt: new Date('2026-12-10T00:00:00Z'),
  updatedAt: new Date('2026-12-10T00:00:00Z'),
  application: {
    orgId: 'org-1',
    job: { title: 'Backend', orgId: 'org-1', region: 'BA', organization: { name: 'Acme' } },
    candidate: { userId: 'cand-user', contacts: [{ fullName: 'Ján Novák' }] },
  },
}

describe('GET /api/interviews/[id]/ics', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.interview.findUnique).mockResolvedValue(row as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ locale: 'sk' } as any)
    vi.mocked(prisma.userOrgRole.findFirst).mockResolvedValue(null)
  })

  it('401 without a session', async () => {
    auth.mockResolvedValue(null)
    const res = await GET(req, ctx)
    expect(res.status).toBe(401)
    expect(prisma.interview.findUnique).not.toHaveBeenCalled()
  })

  it('200 for a member of the owning org, scoped on the interview orgId', async () => {
    auth.mockResolvedValue({ user: { id: 'rec-1' } })
    vi.mocked(prisma.userOrgRole.findFirst).mockResolvedValue({
      userId: 'rec-1',
      orgId: 'org-1',
      role: 'RECRUITER',
    } as any)
    const res = await GET(req, ctx)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/calendar')
    expect(res.headers.get('content-disposition')).toContain('attachment')
    const where = vi.mocked(prisma.userOrgRole.findFirst).mock.calls[0][0]!.where
    expect(where).toEqual({
      userId: 'rec-1',
      orgId: 'org-1',
      deletedAt: null,
      organization: { deletedAt: null },
    })
    const body = await res.text()
    expect(body).toContain('BEGIN:VCALENDAR')
    expect(body).toContain('METHOD:PUBLISH')
    expect(body).toContain('Ján Novák')
    expect(body).not.toContain('TAJN')
  })

  it('404 for a regional recruiter outside the job region', async () => {
    auth.mockResolvedValue({ user: { id: 'rec-1' } })
    vi.mocked(prisma.userOrgRole.findFirst).mockResolvedValue({
      userId: 'rec-1',
      orgId: 'org-1',
      role: 'RECRUITER',
      regions: ['KE'],
    } as any)
    expect((await GET(req, ctx)).status).toBe(404)
  })

  it('404 for a member of another org', async () => {
    auth.mockResolvedValue({ user: { id: 'other-rec' } })
    const res = await GET(req, ctx)
    expect(res.status).toBe(404)
  })

  it('200 for the candidate who owns the application', async () => {
    auth.mockResolvedValue({ user: { id: 'cand-user' } })
    const res = await GET(req, ctx)
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('Acme')
    expect(body).not.toContain('TAJN')
  })

  it('404 for another candidate', async () => {
    auth.mockResolvedValue({ user: { id: 'cand-other' } })
    const res = await GET(req, ctx)
    expect(res.status).toBe(404)
  })

  it('404 for an unknown interview — same answer as forbidden', async () => {
    auth.mockResolvedValue({ user: { id: 'rec-1' } })
    vi.mocked(prisma.interview.findUnique).mockResolvedValue(null)
    const res = await GET(req, ctx)
    expect(res.status).toBe(404)
  })

  it('marks a cancelled interview as CANCELLED', async () => {
    auth.mockResolvedValue({ user: { id: 'cand-user' } })
    vi.mocked(prisma.interview.findUnique).mockResolvedValue({
      ...row,
      status: 'CANCELED',
    } as any)
    const body = await (await GET(req, ctx)).text()
    expect(body).toContain('STATUS:CANCELLED')
  })
})
