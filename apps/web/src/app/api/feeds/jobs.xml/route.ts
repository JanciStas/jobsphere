/**
 * Public XML feed of published jobs for job aggregators.
 *
 * Anonymous by design (allowlisted for 'auth' in the route contract). Only published,
 * non-deleted jobs of non-suspended organizations, and only public fields (see
 * jobsToFeedXml). Optional `?org=<slug or id>` narrows to one employer.
 */

export const runtime = 'nodejs'

import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { withRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { jobsToFeedXml } from '@/lib/job-import/export'

const FEED_LIMIT = 1000

const querySchema = z.object({
  org: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
})

const XML_HEADERS = { 'Content-Type': 'application/xml; charset=utf-8' }

export const GET = withRateLimit(
  async (request: Request) => {
    const parsed = querySchema.safeParse({
      org: new URL(request.url).searchParams.get('org') ?? undefined,
    })
    if (!parsed.success) {
      return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<error>invalid org</error>\n', {
        status: 400,
        headers: XML_HEADERS,
      })
    }
    const { org } = parsed.data

    try {
      const jobs = await prisma.job.findMany({
        where: {
          status: 'PUBLISHED',
          deletedAt: null,
          organization: {
            deletedAt: null,
            ...(org ? { OR: [{ slug: org }, { id: org }] } : {}),
          },
        },
        orderBy: { publishedAt: 'desc' },
        take: FEED_LIMIT,
        select: {
          id: true,
          title: true,
          description: true,
          city: true,
          region: true,
          country: true,
          remote: true,
          hybrid: true,
          employmentType: true,
          seniority: true,
          salaryMin: true,
          salaryMax: true,
          salaryCurrency: true,
          salaryPeriod: true,
          publishedAt: true,
          updatedAt: true,
          organization: { select: { id: true, name: true, slug: true } },
        },
      })

      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
      return new Response(jobsToFeedXml(baseUrl, jobs), {
        status: 200,
        headers: {
          ...XML_HEADERS,
          'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    } catch (error) {
      logger.error('Job feed failed', { error })
      return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<error>unavailable</error>\n', {
        status: 500,
        headers: XML_HEADERS,
      })
    }
  },
  { preset: 'public' },
)
