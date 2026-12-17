/**
 * Export of the caller's organization's jobs, in the import-template columns, so that
 * export → import round-trips. Any active member of a non-suspended org may export.
 * CSV cells are formula-injection safe (lib/job-import/csv.ts csvCell).
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { withRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { createAuditLog, getRequestMetadata } from '@/lib/audit-log'
import { jobsToCsv, jobsToXml } from '@/lib/job-import/export'
import { resolveJobImportOrg } from '@/lib/job-import/employer-context'

const querySchema = z.object({ format: z.enum(['csv', 'xml']).default('csv') })

const EXPORT_LIMIT = 5000

export const GET = withRateLimit(
  async (request: Request) => {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const resolved = await resolveJobImportOrg(session.user.id, session.user.activeOrgId, {
      requireWrite: false,
    })
    if (!resolved.ok) return resolved.response
    const { orgId } = resolved.ctx

    const parsed = querySchema.safeParse({
      format: new URL(request.url).searchParams.get('format') ?? undefined,
    })
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid format' }, { status: 400 })
    }
    const { format } = parsed.data

    try {
      const jobs = await prisma.job.findMany({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        take: EXPORT_LIMIT,
        select: {
          id: true,
          title: true,
          description: true,
          city: true,
          region: true,
          remote: true,
          hybrid: true,
          employmentType: true,
          seniority: true,
          salaryMin: true,
          salaryMax: true,
          salaryCurrency: true,
          externalSource: true,
          externalId: true,
        },
      })

      await createAuditLog({
        userId: session.user.id,
        orgId,
        action: 'DATA_EXPORTED',
        resource: 'JOB',
        resourceId: 'EXPORT',
        metadata: { format, count: jobs.length },
        ...getRequestMetadata(request),
      })

      const date = new Date().toISOString().slice(0, 10)
      const body = format === 'xml' ? jobsToXml(orgId, jobs) : jobsToCsv(orgId, jobs)
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type':
            format === 'xml' ? 'application/xml; charset=utf-8' : 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="jobsphere-jobs-${date}.${format}"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    } catch (error) {
      logger.error('Job export failed', { error, orgId })
      return NextResponse.json({ error: 'Export failed' }, { status: 500 })
    }
  },
  { preset: 'api', byUser: true },
)
