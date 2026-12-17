/**
 * Image upload for the employer career page (cover image, "about" images, section images).
 * ORG_ADMIN of a non-suspended org only. Stored under career/<orgId>/ in Vercel Blob.
 *
 * Per-org quota (finding 2026-11-C1): at most CAREER_UPLOAD_QUOTA uploads per rolling 24 h,
 * counted from the CMS_UPLOAD audit rows of the org — independent of the (in-memory in
 * production) per-user rate limiter. To hold under concurrent uploads the row is reserved
 * BEFORE the Blob write and the count includes it (reserve → count → store):
 *  - over quota → the reservation is released and nothing is stored (429);
 *  - the reservation cannot be written → nothing is stored (503), never an unaccounted upload;
 *  - the Blob write or the final audit update fails → the reservation stays and keeps counting.
 * Concurrent requests can only over-reject, never exceed the quota.
 * Replaced/removed images are deleted on save (PUT /api/employer/career-page).
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withCsrfProtection } from '@/lib/csrf'
import { withRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { getRequestMetadata } from '@/lib/audit-log'
import { putCmsImage, validateCmsImage } from '@/lib/cms/image-upload'
import { resolveCareerEmployer } from '@/lib/career/employer-context'

const CAREER_UPLOAD_QUOTA = 60
const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000
const UPLOAD_ENTITY = 'CMS_UPLOAD'

/** Uploads of this org in the last 24 h, reservations included (indexed by [orgId, entityType, createdAt]). */
function countRecentUploads(orgId: string): Promise<number> {
  return prisma.auditLog.count({
    where: {
      orgId,
      entityType: UPLOAD_ENTITY,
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
        const form = await request.formData().catch(() => null)
        if (!form) return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })

        // Validate first: a rejected file costs no quota.
        const validated = await validateCmsImage(form.get('file'))
        if (!validated.ok) {
          return NextResponse.json(
            { error: validated.error, code: validated.code },
            { status: validated.status },
          )
        }

        // Reserve the audit row. Written directly (not via createAuditLog, which swallows
        // errors): if it cannot be recorded, the upload is not made.
        let reservationId: string
        try {
          const reservation = await prisma.auditLog.create({
            data: {
              userId,
              orgId,
              action: 'CREATE',
              entityType: UPLOAD_ENTITY,
              entityId: 'SYSTEM',
              newValues: { scope: 'career_page', status: 'reserved' },
              ...getRequestMetadata(request),
            },
            select: { id: true },
          })
          reservationId = reservation.id
        } catch (error) {
          logger.error('Career upload reservation failed', { error })
          return NextResponse.json(
            { error: 'Upload temporarily unavailable', code: 'quota_unavailable' },
            { status: 503 },
          )
        }

        if ((await countRecentUploads(orgId)) > CAREER_UPLOAD_QUOTA) {
          await prisma.auditLog.delete({ where: { id: reservationId } }).catch((error) => {
            // Left in place it only over-counts (conservative).
            logger.warn('Career upload reservation release failed', { error })
          })
          return NextResponse.json(
            { error: 'Upload quota exceeded, try again tomorrow', code: 'quota_exceeded' },
            { status: 429 },
          )
        }

        const url = await putCmsImage(validated.image, `career/${orgId}`)

        await prisma.auditLog
          .update({
            where: { id: reservationId },
            data: { newValues: { url, scope: 'career_page', status: 'stored' } },
          })
          .catch((error) => {
            // The reservation still counts; only the URL is missing from the audit row.
            logger.error('Career upload audit completion failed', { error })
          })

        return NextResponse.json({ url })
      } catch (error) {
        logger.error('Career page image upload failed', { error })
        return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
      }
    },
    { preset: 'upload', byUser: true },
  ),
)
