/**
 * Pure helpers for the homepage job search and cards. No Prisma / Next imports, so the
 * client search form can use them without pulling server code into the bundle.
 */

import { defaultLocale, locales } from '@/config/i18n'

/**
 * The eight Slovak regions (kraje). `stem` is what the homepage sends as the listing's
 * `location` param: the listing matches it with a case-insensitive `contains` on both
 * `Job.city` and `Job.region`, and each stem is a prefix of the regional capital AND of the
 * region's adjective ("Košic" → "Košice", "Košický kraj"). Two-letter codes (BA, KE…) are
 * deliberately not sent — `contains "ba"` would match half the cities in the country.
 */
export const SK_REGIONS = [
  { code: 'BA', stem: 'Bratislav' },
  { code: 'TT', stem: 'Trnav' },
  { code: 'TN', stem: 'Trenč' },
  { code: 'NR', stem: 'Nitr' },
  { code: 'ZA', stem: 'Žilin' },
  { code: 'BB', stem: 'Bansk' },
  { code: 'PO', stem: 'Prešov' },
  { code: 'KE', stem: 'Košic' },
] as const

export type RegionCode = (typeof SK_REGIONS)[number]['code']

/** Location select values besides the region codes. */
export const ANYWHERE = ''
export const REMOTE = 'remote'

/** Values the jobs listing understands (`app/[locale]/jobs/page.tsx`). */
export const WORK_MODES = ['REMOTE', 'HYBRID', 'ONSITE'] as const
export type WorkMode = (typeof WORK_MODES)[number]
export const JOB_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP'] as const
export type JobType = (typeof JOB_TYPES)[number]

const MAX_KEYWORD = 100

export interface JobSearchInput {
  keyword?: string
  /** A region code, `REMOTE` or `ANYWHERE`. Anything else is ignored. */
  location?: string
  workMode?: WorkMode
  jobType?: JobType
}

function safeLocale(locale: string): string {
  return (locales as readonly string[]).includes(locale) ? locale : defaultLocale
}

/** `/{locale}/jobs?…` using only the query params the listing already parses. */
export function buildJobSearchUrl(locale: string, input: JobSearchInput): string {
  const params = new URLSearchParams()
  const keyword = (input.keyword ?? '').trim().slice(0, MAX_KEYWORD)
  if (keyword) params.set('search', keyword)

  let workMode: WorkMode | undefined = WORK_MODES.includes(input.workMode as WorkMode)
    ? input.workMode
    : undefined
  if (input.location === REMOTE) {
    workMode = 'REMOTE'
  } else if (input.location) {
    const region = SK_REGIONS.find((r) => r.code === input.location)
    if (region) params.set('location', region.stem)
  }
  if (workMode) params.set('workMode', workMode)
  if (JOB_TYPES.includes(input.jobType as JobType)) params.set('jobType', input.jobType as string)

  const query = params.toString()
  return `/${safeLocale(locale)}/jobs${query ? `?${query}` : ''}`
}

function formatMoney(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount)
  } catch {
    // Unknown currency code in the DB — show the bare number rather than crash the page.
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(amount)
  }
}

/**
 * "1 500 – 2 500 €", "od 1 500 €", "do 3 000 €" or null. `labels` are translated ICU-less
 * templates with an `{amount}` placeholder.
 */
export function formatSalaryRange(
  min: number | null | undefined,
  max: number | null | undefined,
  currency: string,
  locale: string,
  labels: { from: string; upTo: string },
): string | null {
  const lo = min && min > 0 ? min : null
  const hi = max && max > 0 ? max : null
  if (lo && hi) {
    if (lo === hi) return formatMoney(lo, currency, locale)
    // Currency once, at the end: "1 500 – 2 500 €" (sk) / "€1,500 – €2,500" (en) is fine either way.
    const from = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(lo)
    return `${from} – ${formatMoney(hi, currency, locale)}`
  }
  if (lo) return labels.from.replace('{amount}', formatMoney(lo, currency, locale))
  if (hi) return labels.upTo.replace('{amount}', formatMoney(hi, currency, locale))
  return null
}

const DAY = 24 * 60 * 60 * 1000

/** "today", "yesterday", "5 days ago", "3 months ago" in `locale`; null for a missing/bad date. */
export function formatPostedAgo(
  iso: string | null | undefined,
  locale: string,
  now: Date = new Date(),
): string | null {
  if (!iso) return null
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return null
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  // Calendar days, so a post from this morning is "today" and last evening is "yesterday".
  const startOf = (t: number) => {
    const d = new Date(t)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  }
  const days = Math.max(0, Math.round((startOf(now.getTime()) - startOf(time)) / DAY))
  if (days < 30) return rtf.format(-days, 'day')
  const months = Math.round(days / 30)
  if (months < 12) return rtf.format(-months, 'month')
  return rtf.format(-Math.round(days / 365), 'year')
}

/**
 * True when next/image can render the logo: a local path or an https URL on a host in
 * `next.config.js` `images.remotePatterns`. Anything else would throw at render time.
 */
export function isRenderableLogo(src: string | null | undefined): src is string {
  if (!src) return false
  if (src.startsWith('/') && !src.startsWith('//')) return true
  try {
    const url = new URL(src)
    if (url.protocol !== 'https:') return false
    return (
      url.hostname === 'jobsphere.com' || url.hostname.endsWith('.public.blob.vercel-storage.com')
    )
  } catch {
    return false
  }
}
