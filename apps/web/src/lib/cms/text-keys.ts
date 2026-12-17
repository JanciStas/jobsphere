/**
 * Whitelist of site texts an admin may override (CmsText). Pure module: safe to import from
 * client components (the on-page editor). Each key is the full message path in
 * apps/web/messages/<locale>.json, so the built-in translation is always the fallback.
 */

export const CMS_TEXT_KEYS = [
  // Home page (/[locale]) — root namespace
  'hero.title',
  'hero.subtitle',
  'hero.ctaPrimary',
  'hero.ctaSecondary',
  'page.cta.title',
  'page.cta.subtitle',
  // Home page sections (homePage namespace)
  'homePage.latestJobs.title',
  'homePage.latestJobs.subtitle',
  'homePage.latestJobs.viewAll',
  'homePage.gigs.title',
  'homePage.gigs.subtitle',
  'homePage.gigs.viewAll',
  'homePage.companies.title',
  'homePage.companies.subtitle',
  'homePage.companies.viewAll',
  'homePage.employers.title',
  'homePage.employers.subtitle',
  'homePage.employers.point1',
  'homePage.employers.point2',
  'homePage.employers.point3',
  'homePage.employers.postJob',
  'homePage.employers.pricing',
  // Pricing (/[locale]/pricing)
  'pricing.title',
  'pricing.subtitle',
  'pricing.comparison.title',
  'pricing.comparison.subtitle',
  'pricing.faq.title',
  'pricing.cta.title',
  'pricing.cta.subtitle',
  // For employers (/[locale]/for-employers)
  'forEmployers.hero.title',
  'forEmployers.hero.subtitle',
  'forEmployers.hero.cta.start',
  'forEmployers.whyUs.title',
  'forEmployers.whyUs.subtitle',
  'forEmployers.benefits.title',
  'forEmployers.benefits.subtitle',
  'forEmployers.cta.title',
  'forEmployers.cta.subtitle',
  // Footer (every page under /[locale])
  'footer.tagline',
] as const
export type CmsTextKey = (typeof CMS_TEXT_KEYS)[number]

export const CMS_TEXT_MAX_LENGTH = 500

export function isCmsTextKey(value: unknown): value is CmsTextKey {
  return typeof value === 'string' && (CMS_TEXT_KEYS as readonly string[]).includes(value)
}

export type CmsTextGroup = 'home' | 'pricing' | 'forEmployers' | 'footer'
export const CMS_TEXT_GROUPS: readonly CmsTextGroup[] = [
  'home',
  'pricing',
  'forEmployers',
  'footer',
]

/** Admin UI group of a key. */
export function cmsTextGroup(key: CmsTextKey): CmsTextGroup {
  if (key.startsWith('pricing.')) return 'pricing'
  if (key.startsWith('forEmployers.')) return 'forEmployers'
  if (key.startsWith('footer.')) return 'footer'
  return 'home'
}

/** Longer texts (subtitles, taglines, bullet points) get a textarea in the on-page editor. */
export function isMultilineCmsText(key: string): boolean {
  return /(subtitle|tagline|point\d)$/.test(key)
}

/** Props the server passes to <EditableText> for one whitelisted key. */
export interface EditableTextProps {
  cmsKey: CmsTextKey
  /** Current text: the override if any, else the built-in translation. */
  value: string
  /** Built-in translation (shown after "Obnoviť pôvodný text"). */
  defaultValue: string
  locale: string
  /** True when an admin override is stored for this key + locale. */
  overridden: boolean
}
