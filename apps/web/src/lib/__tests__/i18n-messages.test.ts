/**
 * The five message catalogs must stay in lock-step: a key missing in one locale
 * renders the raw key path to that locale's users, and a dropped ICU argument
 * silently loses the interpolated value. These pins catch both before review.
 */

import { describe, it, expect } from 'vitest'
import en from '../../../messages/en.json'
import de from '../../../messages/de.json'
import cs from '../../../messages/cs.json'
import sk from '../../../messages/sk.json'
import pl from '../../../messages/pl.json'

type Messages = { [key: string]: string | Messages }

function flatten(messages: Messages, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      out.set(path, value)
    } else {
      for (const [k, v] of flatten(value, path)) out.set(k, v)
    }
  }
  return out
}

/** Top-level ICU argument names, e.g. `{count, plural, …}` → count, `{name}` → name. */
function argumentNames(message: string): string[] {
  return [...message.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]).sort()
}

const reference = flatten(en as Messages)
const locales: Record<string, Messages> = { de, cs, sk, pl } as Record<string, Messages>

describe('message catalogs', () => {
  for (const [locale, messages] of Object.entries(locales)) {
    const flat = flatten(messages)

    it(`${locale} has exactly the same keys as en`, () => {
      const missing = [...reference.keys()].filter((k) => !flat.has(k))
      const extra = [...flat.keys()].filter((k) => !reference.has(k))
      expect({ missing, extra }).toEqual({ missing: [], extra: [] })
    })

    it(`${locale} keeps every ICU argument used in en`, () => {
      const mismatched = [...reference.entries()]
        .filter(([key, value]) => {
          const translated = flat.get(key)
          if (translated === undefined) return false
          const expected = [...new Set(argumentNames(value))]
          const actual = [...new Set(argumentNames(translated))]
          return expected.join() !== actual.join()
        })
        .map(([key]) => key)
      expect(mismatched).toEqual([])
    })
  }

  it('academy module titles are translated in every locale', () => {
    const titles = [...reference.keys()].filter((k) => /^academy\.modules\.\w+\.title$/.test(k))
    expect(titles.length).toBe(8)
    for (const [locale, messages] of Object.entries(locales)) {
      const flat = flatten(messages)
      for (const key of titles) {
        expect(flat.get(key), `${locale} ${key}`).not.toBe(reference.get(key))
      }
    }
  })
})
