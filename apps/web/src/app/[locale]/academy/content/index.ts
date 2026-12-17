import type { Locale } from '@/config/i18n'
import { cs } from './cs'
import { de } from './de'
import { en } from './en'
import { pl } from './pl'
import { sk } from './sk'
import { ACADEMY_ARTICLE_IDS, type AcademyArticleId, type AcademyContent } from './types'

export { ACADEMY_ARTICLE_IDS, type AcademyArticleId, type AcademySection } from './types'

/**
 * Article bodies per locale. Typed by `Locale`, so adding a locale to the app
 * without translating the academy is a compile error. Slovak (`sk`) is the
 * source language and the fallback for unknown locales.
 */
export const ACADEMY_CONTENT: Record<Locale, AcademyContent> = { sk, en, de, cs, pl }

export function isAcademyArticleId(id: string): id is AcademyArticleId {
  return (ACADEMY_ARTICLE_IDS as readonly string[]).includes(id)
}

function isContentLocale(locale: string): locale is Locale {
  return Object.prototype.hasOwnProperty.call(ACADEMY_CONTENT, locale)
}

/**
 * Returns the article sections for `locale`, falling back to Slovak.
 * `translated` is false when the fallback was used, so the page can show
 * the "available only in Slovak" notice.
 */
export function getAcademyArticle(locale: string, id: AcademyArticleId) {
  const translated = isContentLocale(locale)
  return {
    sections: (translated ? ACADEMY_CONTENT[locale] : sk)[id],
    translated,
  }
}
