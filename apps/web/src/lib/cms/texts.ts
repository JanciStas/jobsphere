/**
 * Admin overrides of a WHITELIST of existing i18n texts (CmsText). The key is the full
 * message path in apps/web/messages/<locale>.json; a missing row means the built-in text.
 * Values are plain text (React escapes them), never Markdown/HTML. Server-only (Prisma).
 * The whitelist itself lives in ./text-keys (client-safe, used by the on-page editor).
 */

import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { cmsRead } from './safe'
import { CMS_LOCALES, isCmsLocale } from './constants'
import {
  CMS_TEXT_KEYS,
  cmsTextGroup,
  isCmsTextKey,
  type CmsTextKey,
  type EditableTextProps,
} from './text-keys'

export {
  CMS_TEXT_KEYS,
  CMS_TEXT_MAX_LENGTH,
  cmsTextGroup,
  isCmsTextKey,
  type CmsTextKey,
  type EditableTextProps,
} from './text-keys'

/** Public path (after /{locale}) on which a key is shown. Footer keys live in the layout. */
export function cmsTextPath(key: CmsTextKey): '' | '/pricing' | '/for-employers' {
  if (key.startsWith('pricing.')) return '/pricing'
  if (key.startsWith('forEmployers.')) return '/for-employers'
  return ''
}

/** Overrides for the given keys in a locale: { key: value }. {} on missing table / error. */
export async function getCmsTextOverrides(
  locale: string,
  keys: readonly string[] = CMS_TEXT_KEYS,
): Promise<Record<string, string>> {
  const wanted = keys.filter(isCmsTextKey)
  if (!isCmsLocale(locale) || wanted.length === 0) return {}
  return cmsRead(
    `texts ${locale}`,
    async () => {
      const rows = await prisma.cmsText.findMany({
        where: { locale, key: { in: wanted } },
        select: { key: true, value: true },
      })
      const out: Record<string, string> = {}
      for (const row of rows) if (row.value.trim()) out[row.key] = row.value
      return out
    },
    {},
  )
}

/** Whitelisted keys under a namespace prefix (e.g. 'pricing'), or all keys. */
export function cmsTextKeysFor(namespace?: string): CmsTextKey[] {
  if (!namespace) return [...CMS_TEXT_KEYS]
  return CMS_TEXT_KEYS.filter((key) => key.startsWith(`${namespace}.`))
}

/** Data-cache tag of the cached overrides (layout footer); purged on every admin write. */
export const CMS_TEXTS_TAG = 'cms-texts'

/**
 * Overrides through the Next data cache. For renders that run on every request (the [locale]
 * layout also wraps dynamic pages), so the footer tagline does not cost a query per request.
 * Falls back to a direct read when the cache is unavailable (tests, outside a request).
 */
export async function getCachedCmsTextOverrides(
  locale: string,
  namespace?: string,
): Promise<Record<string, string>> {
  const read = () => getCmsTextOverrides(locale, cmsTextKeysFor(namespace))
  try {
    return await unstable_cache(read, ['cms-text-overrides', locale, namespace ?? ''], {
      tags: [CMS_TEXTS_TAG],
      revalidate: 300,
    })()
  } catch {
    return read()
  }
}

/** Translator with overrides; `.edit(key)` returns the props for <EditableText>. */
export type CmsTranslator = ((key: string) => string) & {
  edit: (key: string) => EditableTextProps
}

/**
 * Translator with CMS overrides. Pass the same namespace the translator was created with:
 *
 *   const t = await getTranslations({ locale, namespace: 'forEmployers' })
 *   const tx = await cmsTexts(locale, t, 'forEmployers')
 *   tx('hero.title') // override of 'forEmployers.hero.title' ?? t('hero.title')
 *   <EditableText {...tx.edit('hero.title')} /> // same text, editable in "Režim úprav"
 */
export async function cmsTexts(
  locale: string,
  t: (key: string) => string,
  namespace?: string,
  options: { cached?: boolean } = {},
): Promise<CmsTranslator> {
  const prefix = namespace ? `${namespace}.` : ''
  const overrides = options.cached
    ? await getCachedCmsTextOverrides(locale, namespace)
    : await getCmsTextOverrides(locale, cmsTextKeysFor(namespace))
  const tx = (key: string) => overrides[`${prefix}${key}`] ?? t(key)
  const edit = (key: string): EditableTextProps => {
    const cmsKey = `${prefix}${key}`
    if (!isCmsTextKey(cmsKey)) throw new Error(`Not an editable CMS text key: ${cmsKey}`)
    return {
      cmsKey,
      value: tx(key),
      defaultValue: t(key),
      locale,
      overridden: Object.prototype.hasOwnProperty.call(overrides, cmsKey),
    }
  }
  return Object.assign(tx, { edit })
}

/**
 * Revalidate the public page showing `key` in every locale after an admin write.
 * Footer keys are rendered by the [locale] layout, so each locale's whole subtree is purged.
 */
export function revalidateCmsText(key: CmsTextKey): void {
  revalidateTag(CMS_TEXTS_TAG)
  if (cmsTextGroup(key) === 'footer') {
    for (const locale of CMS_LOCALES) revalidatePath(`/${locale}`, 'layout')
    return
  }
  const path = cmsTextPath(key)
  for (const locale of CMS_LOCALES) revalidatePath(`/${locale}${path}`)
}
