/**
 * Finding 2026-11-A1 — billing (subscription + invoices) is ORG_ADMIN-only.
 * Checkout and the Stripe portal already required ORG_ADMIN; the read side did not.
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
    userOrgRole: { findFirst: vi.fn() },
    subscription: { findFirst: vi.fn() },
    invoice: { findMany: vi.fn() },
  },
}))

import { GET } from '../route'
import { prisma } from '@/lib/prisma'

const call = () => (GET as any)(new Request('http://localhost/api/organizations/current/billing'))

describe('GET /api/organizations/current/billing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.mockResolvedValue({ user: { id: 'user-1' } })
    vi.mocked(prisma.subscription.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([])
  })

  it('returns 401 without a session', async () => {
    auth.mockResolvedValueOnce(null)
    expect((await call()).status).toBe(401)
  })

  it.each(['RECRUITER', 'SUB_HR', 'HIRING_MANAGER', 'AGENCY'])(
    'returns 403 for a %s and reads no billing data',
    async (role) => {
      vi.mocked(prisma.userOrgRole.findFirst).mockResolvedValue({ orgId: 'org-1', role } as any)

      const res = await call()

      expect(res.status).toBe(403)
      expect(prisma.subscription.findFirst).not.toHaveBeenCalled()
      expect(prisma.invoice.findMany).not.toHaveBeenCalled()
    },
  )

  it('returns the org billing data to the ORG_ADMIN', async () => {
    vi.mocked(prisma.userOrgRole.findFirst).mockResolvedValue({
      orgId: 'org-1',
      role: 'ORG_ADMIN',
    } as any)

    const res = await call()

    expect(res.status).toBe(200)
    const arg = vi.mocked(prisma.invoice.findMany).mock.calls[0][0] as any
    expect(arg.where).toEqual({ orgId: 'org-1' })
  })
})
