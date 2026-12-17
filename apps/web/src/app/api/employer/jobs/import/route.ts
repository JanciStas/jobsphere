/**
 * Employer job import from the employer's OWN export file (CSV or XML). No scraping.
 *
 * POST multipart/form-data:
 *   file    — the CSV/XML file (≤ 2 MB, ≤ 500 rows)
 *   action  — 'preview' (default) | 'commit'
 *   mode    — 'draft' (default) | 'publish'            (commit only)
 *   rows    — JSON array of row indexes to import       (commit only)
 *
 * Commit re-parses the file; the client only chooses which rows. ORG_ADMIN / RECRUITER
 * of the caller's active, non-suspended org only.
 */

export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { withRateLimit } from '@/lib/rate-limit'
import { withCsrfProtection } from '@/lib/csrf'
import { logger } from '@/lib/logger'
import { createAuditLog, getRequestMetadata } from '@/lib/audit-log'
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS } from '@/lib/job-import/constants'
import { ImportFileError } from '@/lib/job-import/errors'
import { parseImportFile } from '@/lib/job-import/parse-file'
import { buildImportPreview, commitImport } from '@/lib/job-import/service'
import { resolveJobImportOrg } from '@/lib/job-import/employer-context'

const fieldsSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('preview') }),
  z.object({
    action: z.literal('commit'),
    mode: z.enum(['draft', 'publish']).default('draft'),
    rows: z
      .array(
        z
          .number()
          .int()
          .min(0)
          .max(IMPORT_MAX_ROWS - 1),
      )
      .min(1)
      .max(IMPORT_MAX_ROWS),
  }),
])

function parseRows(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== 'string') return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

export const POST = withCsrfProtection(
  withRateLimit(
    async (request: Request) => {
      const session = await auth()
      if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      const resolved = await resolveJobImportOrg(session.user.id, session.user.activeOrgId, {
        requireWrite: true,
      })
      if (!resolved.ok) return resolved.response
      const { orgId } = resolved.ctx

      // Refuse oversized bodies before buffering them (multipart overhead allowance).
      const declared = Number(request.headers.get('content-length') ?? 0)
      if (declared > IMPORT_MAX_BYTES + 64 * 1024) {
        return NextResponse.json({ error: 'File too large', code: 'tooLarge' }, { status: 413 })
      }

      let form: FormData
      try {
        form = await request.formData()
      } catch {
        return NextResponse.json({ error: 'Expected multipart form data' }, { status: 400 })
      }

      const file = form.get('file')
      if (!(file instanceof Blob)) {
        return NextResponse.json({ error: 'File is required', code: 'empty' }, { status: 400 })
      }
      if (file.size > IMPORT_MAX_BYTES) {
        return NextResponse.json({ error: 'File too large', code: 'tooLarge' }, { status: 413 })
      }

      const fields = fieldsSchema.safeParse({
        action: form.get('action') ?? 'preview',
        mode: form.get('mode') ?? undefined,
        rows: parseRows(form.get('rows')),
      })
      if (!fields.success) {
        return NextResponse.json(
          { error: 'Validation failed', issues: fields.error.issues },
          { status: 400 },
        )
      }

      const fileName = 'name' in file && typeof file.name === 'string' ? file.name : ''
      let records: Record<string, string>[]
      let format: string
      try {
        const parsed = parseImportFile(fileName, new Uint8Array(await file.arrayBuffer()))
        records = parsed.records
        format = parsed.format
      } catch (error) {
        if (error instanceof ImportFileError) {
          return NextResponse.json(
            { error: 'Invalid import file', code: error.code },
            { status: 422 },
          )
        }
        throw error
      }

      try {
        if (fields.data.action === 'preview') {
          const preview = await buildImportPreview(orgId, records)
          return NextResponse.json({ format, ...preview })
        }

        const result = await commitImport({
          orgId,
          userId: session.user.id,
          records,
          selected: fields.data.rows,
          mode: fields.data.mode,
        })

        await createAuditLog({
          userId: session.user.id,
          orgId,
          action: 'CREATE',
          resource: 'JOB',
          resourceId: 'IMPORT',
          metadata: {
            source: 'file-import',
            format,
            mode: fields.data.mode,
            created: result.created,
            updated: result.updated,
            skipped: result.skipped.length,
          },
          ...getRequestMetadata(request),
        })

        if (result.created.length || result.updated.length) {
          try {
            revalidatePath('/jobs')
            revalidatePath('/employer')
          } catch (error) {
            logger.warn('Job import revalidation failed', { error })
          }
        }

        return NextResponse.json({
          created: result.created.length,
          updated: result.updated.length,
          skipped: result.skipped,
        })
      } catch (error) {
        logger.error('Job import failed', { error, orgId })
        return NextResponse.json({ error: 'Import failed' }, { status: 500 })
      }
    },
    { preset: 'upload', byUser: true },
  ),
)
