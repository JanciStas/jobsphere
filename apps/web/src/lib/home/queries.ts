/**
 * Public data for the homepage. Only published jobs / open gigs of organizations that are
 * not suspended (admin "suspend" sets `Organization.deletedAt`), never the internal
 * "personal profiles" org. Every reader is cached for a few minutes and degrades to an
 * empty result on a DB error — the homepage must never 500.
 */

import { unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { cmsRead } from '@/lib/cms/safe'
import { PERSONAL_ORG_SLUG } from '@/lib/identity'

const REVALIDATE_SECONDS = 300

export const LATEST_JOBS_LIMIT = 9
export const LATEST_GIGS_LIMIT = 6
export const FEATURED_COMPANIES_LIMIT = 12

/** A public, non-suspended organization (also excludes the personal-profiles bucket). */
const ACTIVE_ORG = { deletedAt: null, slug: { not: PERSONAL_ORG_SLUG } }
const PUBLIC_JOB = { status: 'PUBLISHED', deletedAt: null, organization: ACTIVE_ORG }
const OPEN_GIG = { status: 'OPEN', organization: ACTIVE_ORG }

async function safe<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    logger.error(`Homepage query failed: ${label}`, error)
    return fallback
  }
}

export interface HomeStats {
  jobs: number
  companies: number
  gigs: number
}

export async function readHomeStats(): Promise<HomeStats> {
  const [jobs, companies, gigs] = await Promise.all([
    safe('stats.jobs', () => prisma.job.count({ where: PUBLIC_JOB }), 0),
    safe(
      'stats.companies',
      () =>
        prisma.organization.count({
          where: { ...ACTIVE_ORG, jobs: { some: { status: 'PUBLISHED', deletedAt: null } } },
        }),
      0,
    ),
    safe('stats.gigs', () => prisma.gig.count({ where: OPEN_GIG }), 0),
  ])
  return { jobs, companies, gigs }
}

export interface HomeJob {
  id: string
  title: string
  city: string | null
  region: string | null
  remote: boolean
  hybrid: boolean
  employmentType: string
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string
  postedAt: string
  company: { name: string; logo: string | null }
}

export async function readLatestJobs(): Promise<HomeJob[]> {
  return safe(
    'latestJobs',
    async () => {
      const rows = await prisma.job.findMany({
        where: PUBLIC_JOB,
        select: {
          id: true,
          title: true,
          city: true,
          region: true,
          remote: true,
          hybrid: true,
          employmentType: true,
          salaryMin: true,
          salaryMax: true,
          salaryCurrency: true,
          publishedAt: true,
          createdAt: true,
          organization: { select: { name: true, logo: true } },
        },
        orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        take: LATEST_JOBS_LIMIT,
      })
      // unstable_cache round-trips through JSON: dates travel as ISO strings.
      return rows.map((job) => ({
        id: job.id,
        title: job.title,
        city: job.city,
        region: job.region,
        remote: job.remote,
        hybrid: job.hybrid,
        employmentType: job.employmentType,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        salaryCurrency: job.salaryCurrency,
        postedAt: (job.publishedAt ?? job.createdAt).toISOString(),
        company: { name: job.organization.name, logo: job.organization.logo },
      }))
    },
    [],
  )
}

export interface HomeGig {
  id: string
  title: string
  budget: number | null
  currency: string
  durationDays: number | null
  postedAt: string
  company: string
}

export async function readLatestGigs(): Promise<HomeGig[]> {
  return safe(
    'latestGigs',
    async () => {
      const rows = await prisma.gig.findMany({
        where: OPEN_GIG,
        select: {
          id: true,
          title: true,
          budget: true,
          currency: true,
          durationDays: true,
          createdAt: true,
          organization: { select: { name: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: LATEST_GIGS_LIMIT,
      })
      return rows.map((gig) => ({
        id: gig.id,
        title: gig.title,
        budget: gig.budget,
        currency: gig.currency,
        durationDays: gig.durationDays,
        postedAt: gig.createdAt.toISOString(),
        company: gig.organization.name,
      }))
    },
    [],
  )
}

export interface HomeCompany {
  id: string
  name: string
  logo: string | null
  openJobs: number
  /** Slug of a published career page, when the company has one. */
  careerSlug: string | null
}

export async function readFeaturedCompanies(): Promise<HomeCompany[]> {
  const orgs = await safe(
    'featuredCompanies',
    () =>
      prisma.organization.findMany({
        where: ACTIVE_ORG,
        select: {
          id: true,
          name: true,
          slug: true,
          logo: true,
          _count: { select: { jobs: { where: { status: 'PUBLISHED', deletedAt: null } } } },
        },
        orderBy: [{ jobs: { _count: 'desc' } }, { name: 'asc' }],
        take: FEATURED_COMPANIES_LIMIT,
      }),
    [],
  )
  if (orgs.length === 0) return []

  // CareerPage is a hand-applied CMS table; without it every company links to its profile.
  const published = await cmsRead(
    'home career pages',
    () =>
      prisma.careerPage.findMany({
        where: { orgId: { in: orgs.map((o) => o.id) }, published: true },
        select: { orgId: true },
      }),
    [] as { orgId: string }[],
  )
  const withCareerPage = new Set(published.map((p) => p.orgId))

  return orgs.map((org) => ({
    id: org.id,
    name: org.name,
    logo: org.logo,
    openJobs: org._count.jobs,
    careerSlug: withCareerPage.has(org.id) ? org.slug : null,
  }))
}

export const getHomeStats = unstable_cache(readHomeStats, ['home-stats'], {
  revalidate: REVALIDATE_SECONDS,
})
export const getLatestJobs = unstable_cache(readLatestJobs, ['home-latest-jobs'], {
  revalidate: REVALIDATE_SECONDS,
})
export const getLatestGigs = unstable_cache(readLatestGigs, ['home-latest-gigs'], {
  revalidate: REVALIDATE_SECONDS,
})
export const getFeaturedCompanies = unstable_cache(
  readFeaturedCompanies,
  ['home-featured-companies'],
  { revalidate: REVALIDATE_SECONDS },
)
