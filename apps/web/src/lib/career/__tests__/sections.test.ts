import { describe, it, expect } from 'vitest'
import {
  SECTION_LIMITS,
  careerSectionSchema,
  careerSectionsInputSchema,
  createSection,
  parseStoredSections,
} from '../sections'

const IMG = 'https://x.public.blob.vercel-storage.com/career/org-1/a.png'

const ok = (value: unknown) => careerSectionSchema.safeParse(value).success

describe('careerSectionSchema', () => {
  it('accepts one valid section of every type', () => {
    const sections = [
      { id: 's1', type: 'text', title: 'O nás', body: '## Ahoj' },
      { id: 's2', type: 'gallery', images: [{ url: IMG, alt: 'Kancelária' }] },
      { id: 's3', type: 'stats', items: [{ value: '200+', label: 'zamestnancov' }] },
      {
        id: 's4',
        type: 'testimonials',
        items: [{ quote: 'Super tím', name: 'Jana', role: 'Dev', photo: IMG }],
      },
      { id: 's5', type: 'team', members: [{ name: 'Peter', role: 'CTO' }] },
      { id: 's6', type: 'cta', title: 'Pridaj sa', buttonLabel: 'Pozície', url: '/sk/jobs' },
    ]
    const parsed = careerSectionsInputSchema.safeParse(sections)
    expect(parsed.success).toBe(true)
  })

  it('turns empty optional strings into undefined and trims', () => {
    const parsed = careerSectionSchema.parse({ id: 'a', type: 'text', title: '  ', body: ' x ' })
    expect(parsed).toEqual({ id: 'a', type: 'text', title: undefined, body: 'x' })
  })

  it('rejects an unknown type and a malformed id', () => {
    expect(ok({ id: 'a', type: 'html', body: '<script>' })).toBe(false)
    expect(ok({ id: 'a b"', type: 'text', body: 'x' })).toBe(false)
    expect(ok({ id: 'x'.repeat(65), type: 'text', body: 'x' })).toBe(false)
  })

  it('enforces text and stat limits', () => {
    expect(ok({ id: 'a', type: 'text', body: 'x'.repeat(SECTION_LIMITS.textBody) })).toBe(true)
    expect(ok({ id: 'a', type: 'text', body: 'x'.repeat(SECTION_LIMITS.textBody + 1) })).toBe(false)
    expect(ok({ id: 'a', type: 'stats', items: [{ value: 'x'.repeat(21), label: 'y' }] })).toBe(
      false,
    )
    expect(ok({ id: 'a', type: 'stats', items: [{ value: '1', label: 'y'.repeat(61) }] })).toBe(
      false,
    )
    const seven = Array.from({ length: 7 }, () => ({ value: '1', label: 'a' }))
    expect(ok({ id: 'a', type: 'stats', items: seven })).toBe(false)
  })

  it('enforces gallery limits and https-only images', () => {
    const thirteen = Array.from({ length: 13 }, () => ({ url: IMG, alt: 'a' }))
    expect(ok({ id: 'a', type: 'gallery', images: thirteen })).toBe(false)
    expect(ok({ id: 'a', type: 'gallery', images: [{ url: 'http://x.com/a.png' }] })).toBe(false)
    expect(ok({ id: 'a', type: 'gallery', images: [{ url: 'javascript:alert(1)' }] })).toBe(false)
    expect(ok({ id: 'a', type: 'gallery', images: [{ url: IMG, alt: 'x'.repeat(201) }] })).toBe(
      false,
    )
  })

  it('rejects non-https people photos and over-long quotes', () => {
    expect(
      ok({ id: 'a', type: 'team', members: [{ name: 'A', role: 'B', photo: 'data:image/png,x' }] }),
    ).toBe(false)
    expect(
      ok({ id: 'a', type: 'testimonials', items: [{ quote: 'q'.repeat(501), name: 'A' }] }),
    ).toBe(false)
    const thirteen = Array.from({ length: 13 }, () => ({ name: 'A', role: 'B' }))
    expect(ok({ id: 'a', type: 'team', members: thirteen })).toBe(false)
  })

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '//evil.com',
    '/\\evil.com',
    'vbscript:x',
  ])('rejects unsafe CTA link %s', (url) => {
    expect(ok({ id: 'a', type: 'cta', title: 'T', buttonLabel: 'Go', url })).toBe(false)
  })

  it('accepts https, http and site-relative CTA links', () => {
    for (const url of ['https://acme.sk/jobs', 'http://acme.sk', '/sk/jobs']) {
      expect(ok({ id: 'a', type: 'cta', title: 'T', buttonLabel: 'Go', url })).toBe(true)
    }
  })

  it('requires CTA title, button label and url', () => {
    expect(ok({ id: 'a', type: 'cta', title: '', buttonLabel: 'Go', url: '/x' })).toBe(false)
    expect(ok({ id: 'a', type: 'cta', title: 'T', buttonLabel: ' ', url: '/x' })).toBe(false)
  })
})

describe('careerSectionsInputSchema', () => {
  it('allows at most 12 sections', () => {
    const list = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `s${i}`, type: 'text', body: 'x' }))
    expect(careerSectionsInputSchema.safeParse(list(SECTION_LIMITS.sections)).success).toBe(true)
    expect(careerSectionsInputSchema.safeParse(list(SECTION_LIMITS.sections + 1)).success).toBe(
      false,
    )
  })

  it('rejects duplicate ids', () => {
    const dup = [
      { id: 'a', type: 'text', body: 'x' },
      { id: 'a', type: 'text', body: 'y' },
    ]
    expect(careerSectionsInputSchema.safeParse(dup).success).toBe(false)
  })
})

describe('parseStoredSections', () => {
  it.each([null, undefined, 'oops', 42, {}, { sections: [] }])('returns [] for %p', (value) => {
    expect(parseStoredSections(value)).toEqual([])
  })

  it('drops invalid sections and keeps the valid ones in order', () => {
    const stored = [
      { id: 'a', type: 'text', body: 'ok' },
      { id: 'b', type: 'gallery', images: [{ url: 'http://insecure/a.png' }] },
      'garbage',
      null,
      { id: 'c', type: 'cta', title: 'T', buttonLabel: 'Go', url: 'javascript:alert(1)' },
      { id: 'd', type: 'stats', items: [{ value: '5', label: 'rokov' }] },
    ]
    expect(parseStoredSections(stored).map((s) => s.id)).toEqual(['a', 'd'])
  })

  it('drops duplicate ids and caps the list', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      id: `s${i % 15}`,
      type: 'text',
      body: 'x',
    }))
    const parsed = parseStoredSections(many)
    expect(parsed).toHaveLength(SECTION_LIMITS.sections)
    expect(new Set(parsed.map((s) => s.id)).size).toBe(parsed.length)
  })
})

describe('createSection', () => {
  it('creates an empty draft of each type with a valid unique id', () => {
    const a = createSection('gallery')
    const b = createSection('gallery')
    expect(a.type).toBe('gallery')
    expect(a.id).not.toBe(b.id)
    expect(/^[A-Za-z0-9_-]{1,64}$/.test(a.id)).toBe(true)
  })
})
