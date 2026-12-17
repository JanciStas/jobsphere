// @vitest-environment node
/**
 * Job import/export API: the org comes only from the session, only ORG_ADMIN/RECRUITER
 * may import, candidates/non-members are refused, re-import updates instead of
 * duplicating (org-namespaced external id), plan limits cap what is written, export is
 * org-scoped and formula-safe, and the public feed only exposes live published jobs.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/rate-limit', () => ({ withRateLimit: (handler: any) => handler }))
vi.mock('@/lib/csrf', () => ({ withCsrfProtection: (handler: any) => handler }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock('@/lib/auth', () => ({ auth }))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { createAuditLog } = vi.hoisted(() => ({ createAuditLog: vi.fn() }))
vi.mock('@/lib/audit-log', () => ({
  createAuditLog,
  getRequestMetadata: () => ({ ipAddress: '1.2.3.4', userAgent: 'vitest' }),
}))

const { getFeatureLimit, consumeEntitlement } = vi.hoisted(() => ({
  getFeatureLimit: vi.fn(),
  consumeEntitlement: vi.fn(),
}))
vi.mock('@/lib/entitlements', () => ({
  getFeatureLimit,
  consumeEntitlement,
  STARTER_LIMITS: { MAX_JOBS: 5 },
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    userOrgRole: { findFirst: vi.fn() },
    entitlement: { findUnique: vi.fn() },
    job: {
      count: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}))

import { POST as IMPORT } from '../import/route'
import { GET as EXPORT } from '../export/route'
import { GET as FEED } from '../../../feeds/jobs.xml/route'
import { prisma } from '@/lib/prisma'

const p = prisma as any
const ORG = 'org-1'
const ME = 'user-1'
const DESC = 'Hľadáme skúseného kolegu do tímu, ktorý sa nebojí práce a rád sa učí nové veci.'

function membership(role: string, deletedAt: Date | null = null) {
  return { userId: ME, orgId: ORG, role, deletedAt: null, organization: { id: ORG, deletedAt } }
}

const CSV = [
  'external_id;title;description;location',
  `A1;Skladník;${DESC};Žilina`,
  `A2;Vodič;${DESC};Košice`,
  `A3;X;short;Nitra`,
  `A1;Skladník znova;${DESC};Žilina`,
].join('\n')

function importReq(fields: Record<string, string>, csv = CSV, name = 'jobs.csv') {
  const form = new FormData()
  form.append('file', new File([csv], name, { type: 'text/csv' }))
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  return new Request('http://localhost:3000/api/employer/jobs/import', {
    method: 'POST',
    body: form,
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue({ user: { id: ME, activeOrgId: ORG } })
  p.userOrgRole.findFirst.mockResolvedValue(membership('RECRUITER'))
  getFeatureLimit.mockResolvedValue(null)
  p.entitlement.findUnique.mockResolvedValue(null)
  p.job.count.mockResolvedValue(0)
  p.job.findMany.mockResolvedValue([])
  p.job.create.mockImplementation(async ({ data }: any) => ({ id: `new-${data.externalId}` }))
  p.job.updateMany.mockResolvedValue({ count: 1 })
})

describe('POST /api/employer/jobs/import — authorization', () => {
  it('401 without a session', async () => {
    auth.mockResolvedValue(null)
    expect((await IMPORT(importReq({ action: 'preview' }))).status).toBe(401)
  })

  it('404 for a user with no organization (candidate)', async () => {
    p.userOrgRole.findFirst.mockResolvedValue(null)
    const res = await IMPORT(importReq({ action: 'preview' }))
    expect(res.status).toBe(404)
    expect(p.job.findMany).not.toHaveBeenCalled()
  })

  it.each(['HIRING_MANAGER', 'AGENCY'])('403 for %s', async (role) => {
    p.userOrgRole.findFirst.mockResolvedValue(membership(role))
    expect((await IMPORT(importReq({ action: 'preview' }))).status).toBe(403)
  })

  it('403 for a regional recruiter (bulk import/export is org-wide)', async () => {
    p.userOrgRole.findFirst.mockResolvedValue({ ...membership('RECRUITER'), regions: ['BA'] })
    const res = await IMPORT(importReq({ action: 'preview' }))
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: 'region_scoped' })
  })

  it('403 for a suspended organization', async () => {
    p.userOrgRole.findFirst.mockResolvedValue(membership('ORG_ADMIN', new Date()))
    expect((await IMPORT(importReq({ action: 'preview' }))).status).toBe(403)
  })

  it('ignores any org in the request and scopes to the session membership', async () => {
    auth.mockResolvedValue({ user: { id: ME, activeOrgId: 'org-other' } })
    // active org lookup fails (not a member) → falls back to own oldest membership
    p.userOrgRole.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(membership('ORG_ADMIN'))
    const res = await IMPORT(importReq({ action: 'preview', orgId: 'org-other' }))
    expect(res.status).toBe(200)
    expect(p.job.findMany.mock.calls[0][0].where.orgId).toBe(ORG)
  })
})

describe('POST /api/employer/jobs/import — preview', () => {
  it('returns per-row status with errors and in-file duplicates', async () => {
    const res = await IMPORT(importReq({ action: 'preview' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.format).toBe('csv')
    expect(body.rows.map((r: any) => r.status)).toEqual(['ok', 'ok', 'error', 'error'])
    expect(body.rows[2].errors).toEqual(['titleLength', 'descriptionTooShort'])
    expect(body.rows[3].errors).toEqual(['duplicateInFile'])
    // the description is not echoed back in the preview
    expect(body.rows[0].job.description).toBeUndefined()
    expect(body.fits).toEqual({ draft: 2, publish: 2 })
  })

  it('marks rows already imported by this org as duplicate (org-namespaced id)', async () => {
    p.job.findMany.mockResolvedValue([
      { id: 'job-9', externalId: `${ORG}:A2`, status: 'PUBLISHED' },
    ])
    const body = await (await IMPORT(importReq({ action: 'preview' }))).json()
    const where = p.job.findMany.mock.calls[0][0].where
    expect(where).toMatchObject({ orgId: ORG, externalSource: 'import' })
    expect(where.externalId.in).toEqual([`${ORG}:A1`, `${ORG}:A2`])
    expect(body.rows[1]).toMatchObject({ status: 'duplicate', existingJobId: 'job-9' })
  })

  it('shows how many fit the plan limit', async () => {
    getFeatureLimit.mockResolvedValue(5)
    p.job.count.mockResolvedValue(4) // one publish slot left
    const body = await (await IMPORT(importReq({ action: 'preview' }))).json()
    expect(body.capacity).toMatchObject({ limit: 5, published: 4, publishSlots: 1 })
    expect(body.fits).toEqual({ draft: 2, publish: 1 })
  })

  it('422 with a code for an XXE attempt', async () => {
    const xml =
      '<?xml version="1.0"?><!DOCTYPE jobs [<!ENTITY x SYSTEM "file:///etc/passwd">]><jobs><job><title>&x;</title></job></jobs>'
    const res = await IMPORT(importReq({ action: 'preview' }, xml, 'feed.xml'))
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('doctypeNotAllowed')
  })

  it('400 for an invalid commit payload', async () => {
    const res = await IMPORT(importReq({ action: 'commit', rows: '"all"' }))
    expect(res.status).toBe(400)
  })
})

describe('POST /api/employer/jobs/import — commit', () => {
  it('creates drafts for the selected valid rows only, scoped to the org', async () => {
    const res = await IMPORT(importReq({ action: 'commit', rows: '[0,2,3]' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ created: 1, updated: 0 })
    expect(body.skipped).toEqual([
      { index: 2, reason: 'error' },
      { index: 3, reason: 'error' },
    ])
    const data = p.job.create.mock.calls[0][0].data
    expect(data).toMatchObject({
      orgId: ORG,
      createdBy: ME,
      status: 'DRAFT',
      publishedAt: null,
      externalSource: 'import',
      externalId: `${ORG}:A1`,
      region: 'ZA',
    })
    expect(consumeEntitlement).toHaveBeenCalledTimes(1)
    expect(createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: ORG, userId: ME, action: 'CREATE', resource: 'JOB' }),
    )
  })

  it('updates instead of duplicating on re-import, and can publish', async () => {
    p.job.findMany.mockResolvedValue([{ id: 'job-1', externalId: `${ORG}:A1`, status: 'DRAFT' }])
    const body = await (
      await IMPORT(importReq({ action: 'commit', rows: '[0,1]', mode: 'publish' }))
    ).json()
    expect(body).toMatchObject({ created: 1, updated: 1 })
    const upd = p.job.updateMany.mock.calls[0][0]
    expect(upd.where).toEqual({ id: 'job-1', orgId: ORG, externalSource: 'import' })
    expect(upd.data.status).toBe('PUBLISHED')
    expect(p.job.create.mock.calls[0][0].data.status).toBe('PUBLISHED')
  })

  it('skips rows over the plan limit', async () => {
    getFeatureLimit.mockResolvedValue(5)
    p.job.count.mockResolvedValue(5) // nothing more may be published
    const body = await (
      await IMPORT(importReq({ action: 'commit', rows: '[0,1]', mode: 'publish' }))
    ).json()
    expect(body.created).toBe(0)
    expect(body.skipped).toEqual([
      { index: 0, reason: 'overLimit' },
      { index: 1, reason: 'overLimit' },
    ])
    expect(p.job.create).not.toHaveBeenCalled()
  })

  it('respects the entitlement counter for new drafts', async () => {
    p.entitlement.findUnique.mockResolvedValue({ limitInt: 10, remainingInt: 1 })
    const body = await (await IMPORT(importReq({ action: 'commit', rows: '[0,1]' }))).json()
    expect(body.created).toBe(1)
    expect(body.skipped).toEqual([{ index: 1, reason: 'overLimit' }])
  })

  it('reports a unique conflict (soft-deleted job with that id) instead of failing', async () => {
    const { Prisma } = await import('@prisma/client')
    p.job.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }),
    )
    const body = await (await IMPORT(importReq({ action: 'commit', rows: '[0,1]' }))).json()
    expect(body.created).toBe(1)
    expect(body.skipped).toEqual([{ index: 0, reason: 'conflict' }])
  })
})

describe('GET /api/employer/jobs/export', () => {
  const job = {
    id: 'j1',
    title: '=cmd|calc',
    description: DESC,
    city: 'Nitra',
    region: 'NR',
    remote: false,
    hybrid: false,
    employmentType: 'FULL_TIME',
    seniority: 'MID',
    salaryMin: 1000,
    salaryMax: null,
    salaryCurrency: 'EUR',
    externalSource: 'import',
    externalId: `${ORG}:REF-1`,
  }
  const req = (q = '') => new Request(`http://localhost:3000/api/employer/jobs/export${q}`)

  it('401 / 404 for anonymous users and non-members', async () => {
    auth.mockResolvedValue(null)
    expect((await EXPORT(req())).status).toBe(401)
    auth.mockResolvedValue({ user: { id: 'cand' } })
    p.userOrgRole.findFirst.mockResolvedValue(null)
    expect((await EXPORT(req())).status).toBe(404)
  })

  it('exports only the caller org, formula-safe CSV with template columns', async () => {
    p.userOrgRole.findFirst.mockResolvedValue(membership('HIRING_MANAGER'))
    p.job.findMany.mockResolvedValue([job])
    const res = await EXPORT(req('?format=csv'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(p.job.findMany.mock.calls[0][0].where).toEqual({ orgId: ORG })
    const text = await res.text()
    expect(text).toContain('external_id,title,description')
    expect(text).toContain("REF-1,'=cmd|calc,")
    expect(text).not.toContain(ORG)
    expect(createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DATA_EXPORTED', orgId: ORG }),
    )
  })

  it('exports XML and rejects unknown formats', async () => {
    p.job.findMany.mockResolvedValue([{ ...job, title: 'A <b> & co' }])
    const text = await (await EXPORT(req('?format=xml'))).text()
    expect(text).toContain('<title>A &lt;b&gt; &amp; co</title>')
    expect((await EXPORT(req('?format=xlsx'))).status).toBe(400)
  })
})

describe('GET /api/feeds/jobs.xml', () => {
  const feedJob = {
    id: 'j1',
    title: 'Kuchár <šéf>',
    description: DESC,
    city: 'Žilina',
    region: 'ZA',
    country: null,
    remote: false,
    hybrid: true,
    employmentType: 'FULL_TIME',
    seniority: 'MID',
    salaryMin: 1200,
    salaryMax: 1500,
    salaryCurrency: 'EUR',
    salaryPeriod: 'MONTH',
    publishedAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-02T00:00:00Z'),
    organization: { id: ORG, name: 'Acme & Co', slug: 'acme' },
  }

  it('lists only published jobs of live orgs, escaped and cacheable', async () => {
    p.job.findMany.mockResolvedValue([feedJob])
    const res = await FEED(new Request('http://localhost:3000/api/feeds/jobs.xml'))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('s-maxage=900')
    const where = p.job.findMany.mock.calls[0][0].where
    expect(where).toEqual({
      status: 'PUBLISHED',
      deletedAt: null,
      organization: { deletedAt: null },
    })
    const select = p.job.findMany.mock.calls[0][0].select
    expect(select.assignedRecruiterId).toBeUndefined()
    expect(select.pipeline).toBeUndefined()
    const xml = await res.text()
    expect(xml).toContain('<title>Kuchár &lt;šéf&gt;</title>')
    expect(xml).toContain('<company>Acme &amp; Co</company>')
    expect(xml).toContain('<work_mode>HYBRID</work_mode>')
  })

  it('filters by org slug or id and validates the parameter', async () => {
    p.job.findMany.mockResolvedValue([])
    await FEED(new Request('http://localhost:3000/api/feeds/jobs.xml?org=acme'))
    expect(p.job.findMany.mock.calls[0][0].where.organization).toEqual({
      deletedAt: null,
      OR: [{ slug: 'acme' }, { id: 'acme' }],
    })
    const bad = await FEED(new Request('http://localhost:3000/api/feeds/jobs.xml?org=%22%3E%3C'))
    expect(bad.status).toBe(400)
  })
})
