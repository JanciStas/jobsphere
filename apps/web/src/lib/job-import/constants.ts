/**
 * Job import/export (Filip feedback: easy migration from other portals).
 *
 * Import works ONLY from files the employer uploads (their own exports). Nothing here
 * fetches or scrapes a third-party job board — see lib/scrapers for the separate,
 * admin-only pipeline, which this module deliberately does not touch.
 */

/** Hard caps — checked before any parsing work is done. */
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024
export const IMPORT_MAX_ROWS = 500

/** `Job.externalSource` for employer file imports. */
export const IMPORT_SOURCE = 'import'

/**
 * Column names of the CSV template, the CSV/XML export and the canonical XML tags.
 * Export uses exactly these, so export → import round-trips.
 */
export const TEMPLATE_COLUMNS = [
  'external_id',
  'title',
  'description',
  'location',
  'region',
  'salary_from',
  'salary_to',
  'currency',
  'employment_type',
  'work_mode',
  'seniority',
] as const

export type TemplateColumn = (typeof TEMPLATE_COLUMNS)[number]

export const EMPLOYMENT_TYPES = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'FREELANCE',
  'INTERNSHIP',
] as const
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number]

export const WORK_MODES = ['ONSITE', 'HYBRID', 'REMOTE'] as const
export type WorkMode = (typeof WORK_MODES)[number]

export const SENIORITIES = ['JUNIOR', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE'] as const
export type Seniority = (typeof SENIORITIES)[number]

/** Same bounds as POST /api/jobs, so an imported job could also have been typed in. */
export const TITLE_MIN = 3
export const TITLE_MAX = 200
export const DESCRIPTION_MIN = 50
export const DESCRIPTION_MAX = 10000
export const LOCATION_MAX = 100
export const EXTERNAL_ID_MAX = 200
