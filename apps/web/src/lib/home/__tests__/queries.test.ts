import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    job: { count: vi.fn(), findMany: vi.fn() },
    gig: { count: vi.fn(), findMany: vi.fn() },
    organization: { count: vi.fn(), findMany: vi.fn() },
    careerPage: { findMany: vi.fn() },
  },
}))

import { prisma } from '@/lib/prisma'
import { PERSONAL_ORG_SLUG } from '@/lib/identity'
import {
  readFeaturedCompanies,
  readHomeStats,
  readLatestGigs,
  readLatestJobs,
  LATEST_JOBS_LIMIT,
} from '../queries'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any
const ACTIVE_ORG = { deletedAt: null, slug: { not: PERSONAL_ORG_SLUG } }

beforeEach(() => vi.clearAllMocks())

describe('homepage queries — public scope', () => {
  it('latest jobs: only published, not deleted, of non-suspended orgs; dates as ISO', async () => {
    db.job.findMany.mockResolvedValue([
      {
        id: 'j1',
        title: 'Skladník',
        city: 'Žilina',
        region: 'ZA',
        remote: false,
        hybrid: false,
        employmentType: 'FULL_TIME',
        salaryMin: 1200,
        salaryMax: null,
        salaryCurrency: 'EUR',
        publishedAt: null,
        createdAt: new Date('2026-12-01T10:00:00Z'),
        organization: { name: 'Acme', logo: null },
      },
    ])
    const jobs = await readLatestJobs()
    const args = db.job.findMany.mock.calls[0][0]
    expect(args.where).toEqual({ status: 'PUBLISHED', deletedAt: null, organization: ACTIVE_ORG })
    expect(args.take).toBe(LATEST_JOBS_LIMIT)
    // Only public fields leave the DB (no description, pipeline, createdBy…).
    expect(Object.keys(args.select.organization.select).sort()).toEqual(['logo', 'name'])
    expect(jobs[0]).toMatchObject({
      postedAt: '2026-12-01T10:00:00.000Z',
      company: { name: 'Acme' },
    })
  })

  it('latest gigs: only OPEN gigs of non-suspended orgs', async () => {
    db.gig.findMany.mockResolvedValue([])
    await readLatestGigs()
    expect(db.gig.findMany.mock.calls[0][0].where).toEqual({
      status: 'OPEN',
      organization: ACTIVE_ORG,
    })
  })

  it('stats count only public rows', async () => {
    db.job.count.mockResolvedValue(42)
    db.organization.count.mockResolvedValue(7)
    db.gig.count.mockResolvedValue(3)
    await expect(readHomeStats()).resolves.toEqual({ jobs: 42, companies: 7, gigs: 3 })
    expect(db.job.count.mock.calls[0][0].where.organization).toEqual(ACTIVE_ORG)
    expect(db.gig.count.mock.calls[0][0].where.organization).toEqual(ACTIVE_ORG)
    expect(db.organization.count.mock.calls[0][0].where).toMatchObject(ACTIVE_ORG)
  })

  it('companies: excludes suspended orgs and links a career page only when published', async () => {
    db.organization.findMany.mockResolvedValue([
      { id: 'o1', name: 'A', slug: 'a', logo: null, _count: { jobs: 3 } },
      { id: 'o2', name: 'B', slug: 'b', logo: null, _count: { jobs: 0 } },
    ])
    db.careerPage.findMany.mockResolvedValue([{ orgId: 'o2' }])
    const companies = await readFeaturedCompanies()
    expect(db.organization.findMany.mock.calls[0][0].where).toEqual(ACTIVE_ORG)
    expect(db.careerPage.findMany.mock.calls[0][0].where).toEqual({
      orgId: { in: ['o1', 'o2'] },
      published: true,
    })
    expect(companies).toEqual([
      { id: 'o1', name: 'A', logo: null, openJobs: 3, careerSlug: null },
      { id: 'o2', name: 'B', logo: null, openJobs: 0, careerSlug: 'b' },
    ])
  })
})

describe('homepage queries — degrade instead of 500', () => {
  it('returns empty results when the DB fails', async () => {
    db.job.findMany.mockRejectedValue(new Error('db down'))
    db.gig.findMany.mockRejectedValue(new Error('db down'))
    db.organization.findMany.mockRejectedValue(new Error('db down'))
    db.job.count.mockRejectedValue(new Error('db down'))
    db.organization.count.mockRejectedValue(new Error('db down'))
    db.gig.count.mockRejectedValue(new Error('db down'))
    await expect(readLatestJobs()).resolves.toEqual([])
    await expect(readLatestGigs()).resolves.toEqual([])
    await expect(readFeaturedCompanies()).resolves.toEqual([])
    await expect(readHomeStats()).resolves.toEqual({ jobs: 0, companies: 0, gigs: 0 })
  })

  it('keeps companies when the CareerPage table is missing', async () => {
    db.organization.findMany.mockResolvedValue([
      { id: 'o1', name: 'A', slug: 'a', logo: null, _count: { jobs: 1 } },
    ])
    db.careerPage.findMany.mockRejectedValue(
      Object.assign(new Error('relation "CareerPage" does not exist'), { code: 'P2021' }),
    )
    await expect(readFeaturedCompanies()).resolves.toEqual([
      { id: 'o1', name: 'A', logo: null, openJobs: 1, careerSlug: null },
    ])
  })
})
