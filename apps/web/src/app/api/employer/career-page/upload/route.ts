/**
 * Image upload for the employer career page (cover image, "about" images, section images).
 * ORG_ADMIN of a non-suspended org only. Stored under career/<orgId>/ in Vercel Blob.
 * Per-org quota (finding 2026-11-C1): at most CAREER_UPLOAD_QUOTA uploads per rolling 24 h,
 * counted from the CMS_UPLOAD audit rows this route writes — independent of the
 * (in-memory in production) per-user rate limiter.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { createAuditLog, getRequestMetadata } from '@/lib/audit-log'
import { storeCmsImage } from '@/lib/cms/image-upload'
import { resolveCareerEmployer } from '@/lib/career/employer-context'

const CAREER_UPLOAD_QUOTA = 60
const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000

/** Uploads of this org in the last 24 h (indexed by [orgId, entityType, createdAt]). */
function countRecentUploads(orgId: string): Promise<number> {
  return prisma.auditLog.count({
    where: {
      orgId,
      entityType: 'CMS_UPLOAD',
      createdAt: { gte: new Date(Date.now() - QUOTA_WINDOW_MS) },
    },
  })
}

export const POST = withCsrfProtection(
  withRateLimit(
    async (request: Request) => {
      const resolved = await resolveCareerEmployer({ requireAdmin: true })
      if (!resolved.ok) return resolved.response
      const { orgId, userId } = resolved.ctx
      try {
        if ((await countRecentUploads(orgId)) >= CAREER_UPLOAD_QUOTA) {
          return NextResponse.json(
            { error: 'Upload quota exceeded, try again tomorrow', code: 'quota_exceeded' },
            { status: 429 },
          )
        }
        const form = await request.formData().catch(() => null)
        if (!form) return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
        const result = await storeCmsImage(form.get('file'), `career/${orgId}`)
        if (!result.ok) {
          return NextResponse.json(
            { error: result.error, code: result.code },
            { status: result.status },
          )
        }
        await createAuditLog({
          userId,
          orgId,
          action: 'CREATE',
          resource: 'CMS_UPLOAD',
          metadata: { url: result.url, scope: 'career_page' },
          ...getRequestMetadata(request),
        })
        return NextResponse.json({ url: result.url })
      } catch (error) {
        logger.error('Career page image upload failed', { error })
        return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
      }
    },
    { preset: 'upload', byUser: true },
  ),
)
