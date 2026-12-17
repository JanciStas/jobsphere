/**
 * Site-text whitelist ("Texty webu" / "Režim úprav"): every key is a real, parameter-free
 * translation in all locales with an admin label, groups and revalidation targets are right,
 * and cmsTexts().edit() hands <EditableText> the override + built-in fallback.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { cmsText: { findMany: vi.fn() } } }))

import { revalidatePath, revalidateTag } from 'next/cache'
import { prisma } from '@/lib/prisma'
import {
  CMS_TEXT_GROUPS,
  CMS_TEXT_KEYS,
  cmsTextGroup,
  isCmsTextKey,
  isMultilineCmsText,
} from '../text-keys'
import { cmsTexts, revalidateCmsText } from '../texts'

const p = prisma as any
const LOCALES = ['sk', 'en', 'de', 'cs', 'pl'] as const
const messages = Object.fromEntries(
  LOCALES.map((l) => [
    l,
    JSON.parse(readFileSync(join(__dirname, '../../../../messages', `${l}.json`), 'utf8')),
  ]),
) as Record<(typeof LOCALES)[number], Record<string, unknown>>

function lookup(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (acc, part) =>
        acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[part] : undefined,
      obj,
    )
}

beforeEach(() => vi.clearAllMocks())

describe('whitelist', () => {
  it('has no duplicates and includes the homepage sections, pricing/employer headings and footer', () => {
    expect(new Set(CMS_TEXT_KEYS).size).toBe(CMS_TEXT_KEYS.length)
    for (const key of [
      'homePage.latestJobs.title',
      'homePage.gigs.subtitle',
      'homePage.companies.title',
      'homePage.employers.title',
      'homePage.employers.postJob',
      'pricing.faq.title',
      'forEmployers.whyUs.title',
      'footer.tagline',
    ]) {
      expect(isCmsTextKey(key)).toBe(true)
    }
  })

  it('rejects keys outside the whitelist (incl. ICU-parameter keys and prototype names)', () => {
    for (const key of [
      'homePage.companies.openJobs',
      'homePage.gigs.duration',
      'homePage.latestJobs.salaryFrom',
      'nav.home',
      '__proto__',
      'constructor',
      '',
      null,
      42,
    ]) {
      expect(isCmsTextKey(key)).toBe(false)
    }
  })

  it.each(LOCALES)(
    '%s: every key is a plain, parameter-free string with an admin label',
    (locale) => {
      const m = messages[locale]
      for (const key of CMS_TEXT_KEYS) {
        const value = lookup(m, key)
        expect(typeof value, `${locale}:${key}`).toBe('string')
        // An ICU placeholder would break when an admin replaces the text with plain text.
        expect(value as string, `${locale}:${key}`).not.toMatch(/[{}]/)
        expect((value as string).length).toBeLessThanOrEqual(500)
        const label = lookup(m, `adminCmsTexts.labels.${key.replace(/\./g, '_')}`)
        expect(typeof label, `${locale}: label for ${key}`).toBe('string')
      }
      for (const group of CMS_TEXT_GROUPS) {
        expect(typeof lookup(m, `adminCmsTexts.groups.${group}`)).toBe('string')
      }
    },
  )

  it('groups keys by page and picks a textarea for long texts', () => {
    expect(cmsTextGroup('hero.title')).toBe('home')
    expect(cmsTextGroup('homePage.gigs.title')).toBe('home')
    expect(cmsTextGroup('pricing.faq.title')).toBe('pricing')
    expect(cmsTextGroup('forEmployers.whyUs.subtitle')).toBe('forEmployers')
    expect(cmsTextGroup('footer.tagline')).toBe('footer')
    expect(isMultilineCmsText('homePage.gigs.subtitle')).toBe(true)
    expect(isMultilineCmsText('footer.tagline')).toBe(true)
    expect(isMultilineCmsText('homePage.employers.point2')).toBe(true)
    expect(isMultilineCmsText('hero.title')).toBe(false)
  })
})

describe('revalidation', () => {
  it('homepage section keys purge the locale home pages', () => {
    revalidateCmsText('homePage.gigs.title')
    expect((revalidatePath as any).mock.calls).toEqual(LOCALES.map((l) => [`/${l}`]))
  })

  it('the footer tagline purges each locale layout (all pages)', () => {
    revalidateCmsText('footer.tagline')
    expect((revalidatePath as any).mock.calls).toEqual(LOCALES.map((l) => [`/${l}`, 'layout']))
  })

  it('every write also purges the cached overrides tag', () => {
    revalidateCmsText('pricing.title')
    expect(revalidateTag).toHaveBeenCalledWith('cms-texts')
  })

  it('the cached read falls back to a direct read when the data cache is unavailable', async () => {
    p.cmsText.findMany.mockResolvedValue([{ key: 'footer.tagline', value: 'Práca blízko vás' }])
    const tx = await cmsTexts('sk', (key) => `t:${key}`, 'footer', { cached: true })
    expect(tx('tagline')).toBe('Práca blízko vás')
  })
})

describe('cmsTexts().edit', () => {
  it('returns EditableText props with the override and the built-in default', async () => {
    p.cmsText.findMany.mockResolvedValue([{ key: 'homePage.gigs.title', value: 'Brigády' }])
    const tx = await cmsTexts('sk', (key) => `built-in:${key}`)
    expect(tx.edit('homePage.gigs.title')).toEqual({
      cmsKey: 'homePage.gigs.title',
      value: 'Brigády',
      defaultValue: 'built-in:homePage.gigs.title',
      locale: 'sk',
      overridden: true,
    })
    expect(tx.edit('hero.title')).toMatchObject({ value: 'built-in:hero.title', overridden: false })
  })

  it('resolves namespaced keys and refuses keys outside the whitelist', async () => {
    p.cmsText.findMany.mockResolvedValue([])
    const tx = await cmsTexts('en', (key) => `t:${key}`, 'footer')
    expect(tx.edit('tagline')).toMatchObject({ cmsKey: 'footer.tagline', value: 't:tagline' })
    expect(() => tx.edit('allRightsReserved')).toThrow(/Not an editable/)
  })
})
