/**
 * Job export (CSV/XML, same columns as the import template) and the public XML feed.
 */

import { IMPORT_SOURCE, TEMPLATE_COLUMNS, type TemplateColumn } from './constants'
import { toCsv } from './csv'
import { escapeXml } from './xml'

export interface ExportableJob {
  id: string
  title: string
  description: string
  city: string | null
  region: string | null
  remote: boolean
  hybrid: boolean
  employmentType: string
  seniority: string | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string
  externalSource: string | null
  externalId: string | null
}

export function workModeOf(job: { remote: boolean; hybrid: boolean }): string {
  return job.remote ? 'REMOTE' : job.hybrid ? 'HYBRID' : 'ONSITE'
}

/**
 * The id written to `external_id`. An imported job keeps the employer's own reference
 * (without our `<orgId>:` namespace), so exporting and re-importing updates in place.
 */
export function exportExternalId(orgId: string, job: ExportableJob): string {
  if (job.externalSource === IMPORT_SOURCE && job.externalId?.startsWith(`${orgId}:`)) {
    return job.externalId.slice(orgId.length + 1)
  }
  return job.id
}

export function toTemplateRecord(
  orgId: string,
  job: ExportableJob,
): Record<TemplateColumn, string | number | null> {
  return {
    external_id: exportExternalId(orgId, job),
    title: job.title,
    description: job.description,
    location: job.city,
    region: job.region,
    salary_from: job.salaryMin,
    salary_to: job.salaryMax,
    currency: job.salaryCurrency,
    employment_type: job.employmentType,
    work_mode: workModeOf(job),
    seniority: job.seniority,
  }
}

export function jobsToCsv(orgId: string, jobs: ExportableJob[]): string {
  return toCsv(
    TEMPLATE_COLUMNS,
    jobs.map((j) => {
      const rec = toTemplateRecord(orgId, j)
      return TEMPLATE_COLUMNS.map((c) => rec[c])
    }),
  )
}

export function jobsToXml(orgId: string, jobs: ExportableJob[]): string {
  const items = jobs.map((j) => {
    const rec = toTemplateRecord(orgId, j)
    const fields = TEMPLATE_COLUMNS.map((c) => `    <${c}>${escapeXml(rec[c])}</${c}>`).join('\n')
    return `  <job>\n${fields}\n  </job>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<jobs>\n${items.join('\n')}\n</jobs>\n`
}

/** Empty template with one illustrative row, offered for download on the import page. */
export function templateCsv(): string {
  return toCsv(TEMPLATE_COLUMNS, [
    [
      'REF-001',
      'Skladník / skladníčka',
      'Hľadáme posilu do nášho skladu.\n\n## Náplň práce\n- príjem a výdaj tovaru\n- práca s vysokozdvižným vozíkom\n\n## Ponúkame\n- stravné lístky\n- dochádzkový bonus',
      'Žilina',
      'ZA',
      1100,
      1400,
      'EUR',
      'plný úväzok',
      'onsite',
      'junior',
    ],
  ])
}

// ---------------------------------------------------------------- public feed

export interface FeedJob {
  id: string
  title: string
  description: string
  city: string | null
  region: string | null
  country: string | null
  remote: boolean
  hybrid: boolean
  employmentType: string
  seniority: string | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string
  salaryPeriod: string
  publishedAt: Date | null
  updatedAt: Date
  organization: { id: string; name: string; slug: string }
}

function tag(name: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  return `    <${name}>${escapeXml(value)}</${name}>\n`
}

/** Public fields only — no internal ids beyond the job id, no recruiter, no pipeline. */
export function jobsToFeedXml(baseUrl: string, jobs: FeedJob[], locale = 'sk'): string {
  const base = baseUrl.replace(/\/+$/, '')
  const items = jobs.map(
    (j) =>
      '  <job>\n' +
      tag('id', j.id) +
      tag('url', `${base}/${locale}/jobs/${j.id}`) +
      tag('title', j.title) +
      tag('company', j.organization.name) +
      tag('company_url', `${base}/${locale}/company/${j.organization.id}`) +
      tag('description', j.description) +
      tag('location', j.city) +
      tag('region', j.region) +
      tag('country', j.country ?? 'SK') +
      tag('work_mode', workModeOf(j)) +
      tag('employment_type', j.employmentType) +
      tag('seniority', j.seniority) +
      tag('salary_from', j.salaryMin) +
      tag('salary_to', j.salaryMax) +
      (j.salaryMin !== null || j.salaryMax !== null
        ? tag('currency', j.salaryCurrency) + tag('salary_period', j.salaryPeriod)
        : '') +
      tag('published_at', (j.publishedAt ?? j.updatedAt).toISOString()) +
      tag('updated_at', j.updatedAt.toISOString()) +
      '  </job>',
  )
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<jobs generated_at="${escapeXml(new Date().toISOString())}" count="${jobs.length}">\n` +
    items.join('\n') +
    (items.length ? '\n' : '') +
    `</jobs>\n`
  )
}
