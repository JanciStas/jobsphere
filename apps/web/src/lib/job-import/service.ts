/**
 * Server side of the job import: preview (validate + dedupe + plan capacity) and commit.
 *
 * The org is always passed in by the caller from the session; nothing here trusts the
 * request for tenancy. Commit re-parses the uploaded file instead of accepting
 * client-mapped rows, so the browser can only choose WHICH rows, never their content.
 *
 * Dedupe: `Job.@@unique([externalSource, externalId])` is global, not per org, so the
 * stored id is namespaced with the org (`<orgId>:<id from file>`). Two employers with
 * the same reference number therefore never collide, and re-importing the same file
 * updates the jobs instead of duplicating them.
 */

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { consumeEntitlement, getFeatureLimit, STARTER_LIMITS } from '@/lib/entitlements'
import { IMPORT_SOURCE } from './constants'
import { mapRecord, type MappedJob, type RowErrorCode, type RowWarningCode } from './mapping'

export type ImportMode = 'draft' | 'publish'

export interface PreviewRow {
  /** 0-based index of the record in the file — what the client sends back to select it. */
  index: number
  status: 'ok' | 'duplicate' | 'error'
  title: string
  externalId: string | null
  errors: RowErrorCode[]
  warnings: RowWarningCode[]
  existingJobId?: string
  existingStatus?: string
  job?: Omit<MappedJob, 'description' | 'externalIdGenerated'>
}

export interface ImportCapacity {
  /** MAX_JOBS (counts PUBLISHED jobs, as canCreateJob does); null = unlimited. */
  limit: number | null
  published: number
  /** How many more jobs may be PUBLISHED; null = unlimited. */
  publishSlots: number | null
  /** How many more jobs may be CREATED (entitlement counter, as POST /api/jobs); null = unlimited. */
  newJobSlots: number | null
}

export interface ImportPreview {
  rows: PreviewRow[]
  capacity: ImportCapacity
  /** Rows that would actually be written in each mode, after capacity. */
  fits: { draft: number; publish: number }
}

export function storedExternalId(orgId: string, rawId: string): string {
  return `${orgId}:${rawId}`
}

export function rawExternalId(orgId: string, stored: string | null): string | null {
  if (!stored) return null
  return stored.startsWith(`${orgId}:`) ? stored.slice(orgId.length + 1) : stored
}

export async function getImportCapacity(orgId: string): Promise<ImportCapacity> {
  const [limit, published, entitlement] = await Promise.all([
    getFeatureLimit(orgId, 'MAX_JOBS'),
    prisma.job.count({ where: { orgId, status: 'PUBLISHED' } }),
    prisma.entitlement.findUnique({
      where: { orgId_featureKey: { orgId, featureKey: 'MAX_JOBS' } },
    }),
  ])

  // Mirrors checkEntitlement(): no record → STARTER default decides only on/off; the
  // count-based publish limit then does the real capping.
  let newJobSlots: number | null
  if (!entitlement) {
    newJobSlots = STARTER_LIMITS.MAX_JOBS === 0 ? 0 : null
  } else if (entitlement.limitInt === null) {
    newJobSlots = null
  } else if (entitlement.limitInt === 0) {
    newJobSlots = 0
  } else {
    newJobSlots = Math.max(0, entitlement.remainingInt ?? entitlement.limitInt)
  }

  return {
    limit,
    published,
    publishSlots: limit === null ? null : Math.max(0, limit - published),
    newJobSlots,
  }
}

interface MappedRow extends PreviewRow {
  mapped?: MappedJob
}

async function mapAndDedupe(
  orgId: string,
  records: Record<string, string>[],
): Promise<MappedRow[]> {
  const seen = new Set<string>()
  const rows: MappedRow[] = records.map((rec, index) => {
    const res = mapRecord(rec)
    if (!res.ok) {
      return {
        index,
        status: 'error',
        title: res.title,
        externalId: res.externalId,
        errors: res.errors,
        warnings: res.warnings,
      }
    }
    const { description: _d, externalIdGenerated: _g, ...summary } = res.job
    const row: MappedRow = {
      index,
      status: 'ok',
      title: res.job.title,
      externalId: res.job.externalIdGenerated ? null : res.job.externalId,
      errors: [],
      warnings: res.warnings,
      job: summary,
      mapped: res.job,
    }
    if (seen.has(res.job.externalId)) {
      row.status = 'error'
      row.errors = ['duplicateInFile']
      delete row.mapped
    }
    seen.add(res.job.externalId)
    return row
  })

  const ids = rows.filter((r) => r.mapped).map((r) => storedExternalId(orgId, r.mapped!.externalId))
  if (ids.length === 0) return rows

  const existing = await prisma.job.findMany({
    where: { orgId, externalSource: IMPORT_SOURCE, externalId: { in: ids } },
    select: { id: true, externalId: true, status: true },
  })
  const byId = new Map(existing.map((j) => [j.externalId, j]))
  for (const row of rows) {
    if (!row.mapped) continue
    const hit = byId.get(storedExternalId(orgId, row.mapped.externalId))
    if (hit) {
      row.status = 'duplicate'
      row.existingJobId = hit.id
      row.existingStatus = hit.status
    }
  }
  return rows
}

type Decision = 'create' | 'update' | 'overLimit'

/** Walks the rows in file order and spends capacity exactly as commit will. */
function planRows(
  rows: MappedRow[],
  capacity: ImportCapacity,
  mode: ImportMode,
): Map<number, Decision> {
  let newSlots = capacity.newJobSlots
  let pubSlots = capacity.publishSlots
  const plan = new Map<number, Decision>()

  for (const row of rows) {
    if (!row.mapped) continue
    const isNew = row.status === 'ok'
    const needsPublishSlot = mode === 'publish' && (isNew || row.existingStatus !== 'PUBLISHED')
    const needsNewSlot = isNew

    if ((needsNewSlot && newSlots === 0) || (needsPublishSlot && pubSlots === 0)) {
      plan.set(row.index, 'overLimit')
      continue
    }
    if (needsNewSlot && newSlots !== null) newSlots--
    if (needsPublishSlot && pubSlots !== null) pubSlots--
    plan.set(row.index, isNew ? 'create' : 'update')
  }
  return plan
}

function strip(row: MappedRow): PreviewRow {
  const { mapped: _m, ...rest } = row
  return rest
}

export async function buildImportPreview(
  orgId: string,
  records: Record<string, string>[],
): Promise<ImportPreview> {
  const [rows, capacity] = await Promise.all([
    mapAndDedupe(orgId, records),
    getImportCapacity(orgId),
  ])
  const count = (mode: ImportMode) =>
    [...planRows(rows, capacity, mode).values()].filter((d) => d !== 'overLimit').length
  return {
    rows: rows.map(strip),
    capacity,
    fits: { draft: count('draft'), publish: count('publish') },
  }
}

export interface CommitResult {
  created: string[]
  updated: string[]
  skipped: { index: number; reason: 'error' | 'overLimit' | 'conflict' | 'notFound' }[]
}

function jobData(m: MappedJob) {
  return {
    title: m.title,
    description: m.description,
    city: m.city,
    region: m.region,
    remote: m.workMode === 'REMOTE',
    hybrid: m.workMode === 'HYBRID',
    employmentType: m.employmentType,
    seniority: m.seniority,
    salaryMin: m.salaryMin,
    salaryMax: m.salaryMax,
    salaryCurrency: m.salaryCurrency,
  }
}

export async function commitImport(params: {
  orgId: string
  userId: string
  records: Record<string, string>[]
  selected: number[]
  mode: ImportMode
}): Promise<CommitResult> {
  const { orgId, userId, records, mode } = params
  const wanted = new Set(params.selected)
  const result: CommitResult = { created: [], updated: [], skipped: [] }

  const [allRows, capacity] = await Promise.all([
    mapAndDedupe(orgId, records),
    getImportCapacity(orgId),
  ])
  const rows = allRows.filter((r) => wanted.has(r.index))
  for (const idx of wanted) {
    if (!allRows.some((r) => r.index === idx))
      result.skipped.push({ index: idx, reason: 'notFound' })
  }
  const plan = planRows(rows, capacity, mode)

  for (const row of rows) {
    const decision = plan.get(row.index)
    if (!row.mapped || !decision) {
      result.skipped.push({ index: row.index, reason: 'error' })
      continue
    }
    if (decision === 'overLimit') {
      result.skipped.push({ index: row.index, reason: 'overLimit' })
      continue
    }

    const data = jobData(row.mapped)
    try {
      if (decision === 'update' && row.existingJobId) {
        const publish = mode === 'publish' && row.existingStatus !== 'PUBLISHED'
        // updateMany with orgId in the filter: the job id came from our own lookup, but
        // the org condition keeps the write tenant-scoped even if that ever changed.
        const res = await prisma.job.updateMany({
          where: { id: row.existingJobId, orgId, externalSource: IMPORT_SOURCE },
          data: {
            ...data,
            ...(publish ? { status: 'PUBLISHED', publishedAt: new Date() } : {}),
          },
        })
        if (res.count === 1) result.updated.push(row.existingJobId)
        else result.skipped.push({ index: row.index, reason: 'notFound' })
      } else {
        const status = mode === 'publish' ? 'PUBLISHED' : 'DRAFT'
        const job = await prisma.job.create({
          data: {
            ...data,
            status,
            publishedAt: status === 'PUBLISHED' ? new Date() : null,
            externalSource: IMPORT_SOURCE,
            externalId: storedExternalId(orgId, row.mapped.externalId),
            orgId,
            createdBy: userId,
          },
          select: { id: true },
        })
        await consumeEntitlement(orgId, 'MAX_JOBS')
        result.created.push(job.id)
      }
    } catch (error) {
      // A soft-deleted job still owns its (externalSource, externalId) pair.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        result.skipped.push({ index: row.index, reason: 'conflict' })
        continue
      }
      throw error
    }
  }

  return result
}
