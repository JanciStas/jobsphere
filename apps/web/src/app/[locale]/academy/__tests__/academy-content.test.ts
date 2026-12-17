import { describe, expect, it } from 'vitest'
import { ACADEMY_ARTICLE_IDS, ACADEMY_CONTENT, getAcademyArticle } from '../content'
import { ACADEMY_MODULES } from '../modules'
import { locales } from '@/config/i18n'

const { sk, ...translations } = ACADEMY_CONTENT

const count = (list?: string[]) => list?.length ?? 0

describe('academy article content', () => {
  it('has content for every supported locale', () => {
    expect(Object.keys(ACADEMY_CONTENT).sort()).toEqual([...locales].sort())
  })

  it('covers exactly the modules listed on the academy page', () => {
    expect([...ACADEMY_ARTICLE_IDS]).toEqual(ACADEMY_MODULES.map((m) => m.id))
  })

  for (const [locale, content] of Object.entries(translations)) {
    describe(locale, () => {
      it('has every article', () => {
        expect(Object.keys(content).sort()).toEqual(Object.keys(sk).sort())
      })

      for (const id of ACADEMY_ARTICLE_IDS) {
        it(`${id}: mirrors the Slovak structure`, () => {
          const source = sk[id]
          const translated = content[id]
          expect(translated).toHaveLength(source.length)
          translated.forEach((section, i) => {
            const original = source[i]!
            expect(section.title.trim()).not.toBe('')
            expect(section.content).toHaveLength(original.content.length)
            expect(count(section.tips)).toBe(count(original.tips))
            expect(count(section.warnings)).toBe(count(original.warnings))
            // Bold markers must stay balanced or the page renders stray text as bold.
            section.content.forEach((paragraph, p) => {
              expect(paragraph.split('**').length).toBe(original.content[p]!.split('**').length)
            })
          })
        })
      }
    })
  }
})

describe('getAcademyArticle', () => {
  it('returns the translation for a supported locale', () => {
    const article = getAcademyArticle('de', 'cv-basics')
    expect(article.translated).toBe(true)
    expect(article.sections).toBe(ACADEMY_CONTENT.de['cv-basics'])
  })

  it('falls back to Slovak for an unknown locale', () => {
    const article = getAcademyArticle('fr', 'cv-basics')
    expect(article.translated).toBe(false)
    expect(article.sections).toBe(sk['cv-basics'])
  })

  it('does not treat prototype keys as locales', () => {
    expect(getAcademyArticle('toString', 'linkedin').translated).toBe(false)
  })
})
