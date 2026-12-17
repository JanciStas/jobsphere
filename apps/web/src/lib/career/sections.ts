/**
 * Content sections of the employer career page (CareerPage.sections JSON).
 *
 * Pure + client-safe: the settings editor validates with the same schema the API uses.
 * The public page never trusts the stored JSON — `parseStoredSections` re-validates every
 * section and silently drops what does not pass, so a bad row can never break the page.
 */

import { z } from 'zod'
import { isSafeCmsLink } from '@/lib/cms/constants'
import { CAREER_LIMITS, isHttpsUrl } from './media'

export const CAREER_SECTION_TYPES = [
  'text',
  'gallery',
  'stats',
  'testimonials',
  'team',
  'cta',
] as const
export type CareerSectionType = (typeof CAREER_SECTION_TYPES)[number]

export const SECTION_LIMITS = {
  sections: 12,
  title: 120,
  textBody: 5000,
  galleryImages: 12,
  alt: 200,
  stats: 6,
  statValue: 20,
  statLabel: 60,
  testimonials: 6,
  quote: 500,
  personName: 80,
  personRole: 80,
  team: 12,
  ctaText: 300,
  buttonLabel: 40,
} as const

const SECTION_ID = /^[A-Za-z0-9_-]{1,64}$/

/** Required trimmed text. */
const text = (max: number) => z.string().trim().min(1).max(max)

/** Optional trimmed text; '' becomes undefined. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined)

const httpsImage = z
  .string()
  .trim()
  .max(CAREER_LIMITS.url)
  .refine((v) => isHttpsUrl(v), { message: 'Image must be an https URL' })

const optionalPhoto = z
  .string()
  .trim()
  .max(CAREER_LIMITS.url)
  .optional()
  .refine((v) => !v || isHttpsUrl(v), { message: 'Photo must be an https URL' })
  .transform((v) => v || undefined)

const base = {
  id: z.string().regex(SECTION_ID),
  title: optionalText(SECTION_LIMITS.title),
}

const textSection = z.object({
  ...base,
  type: z.literal('text'),
  body: text(SECTION_LIMITS.textBody),
})

const gallerySection = z.object({
  ...base,
  type: z.literal('gallery'),
  images: z
    .array(z.object({ url: httpsImage, alt: optionalText(SECTION_LIMITS.alt) }))
    .min(1)
    .max(SECTION_LIMITS.galleryImages),
})

const statsSection = z.object({
  ...base,
  type: z.literal('stats'),
  items: z
    .array(
      z.object({
        value: text(SECTION_LIMITS.statValue),
        label: text(SECTION_LIMITS.statLabel),
      }),
    )
    .min(1)
    .max(SECTION_LIMITS.stats),
})

const testimonialsSection = z.object({
  ...base,
  type: z.literal('testimonials'),
  items: z
    .array(
      z.object({
        quote: text(SECTION_LIMITS.quote),
        name: text(SECTION_LIMITS.personName),
        role: optionalText(SECTION_LIMITS.personRole),
        photo: optionalPhoto,
      }),
    )
    .min(1)
    .max(SECTION_LIMITS.testimonials),
})

const teamSection = z.object({
  ...base,
  type: z.literal('team'),
  members: z
    .array(
      z.object({
        name: text(SECTION_LIMITS.personName),
        role: optionalText(SECTION_LIMITS.personRole),
        photo: optionalPhoto,
      }),
    )
    .min(1)
    .max(SECTION_LIMITS.team),
})

const ctaSection = z.object({
  id: base.id,
  type: z.literal('cta'),
  title: text(SECTION_LIMITS.title),
  text: optionalText(SECTION_LIMITS.ctaText),
  buttonLabel: text(SECTION_LIMITS.buttonLabel),
  url: z
    .string()
    .trim()
    .min(1)
    .max(CAREER_LIMITS.url)
    .refine((v) => isSafeCmsLink(v), { message: 'Link must be an http(s) URL or a site path' }),
})

export const careerSectionSchema = z.discriminatedUnion('type', [
  textSection,
  gallerySection,
  statsSection,
  testimonialsSection,
  teamSection,
  ctaSection,
])

export type CareerSection = z.output<typeof careerSectionSchema>
/** What the editor holds: optional strings may still be empty. */
export type CareerSectionDraft = z.input<typeof careerSectionSchema>

export const careerSectionsInputSchema = z
  .array(careerSectionSchema)
  .max(SECTION_LIMITS.sections)
  .refine((list) => new Set(list.map((s) => s.id)).size === list.length, {
    message: 'Section ids must be unique',
  })

/**
 * Defensive read of the stored JSON: anything that is not a valid section is dropped,
 * duplicates are skipped and the list is capped. Never throws.
 */
export function parseStoredSections(value: unknown): CareerSection[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const out: CareerSection[] = []
  for (const item of value) {
    if (out.length >= SECTION_LIMITS.sections) break
    const parsed = careerSectionSchema.safeParse(item)
    if (!parsed.success || seen.has(parsed.data.id)) continue
    seen.add(parsed.data.id)
    out.push(parsed.data)
  }
  return out
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

/** Empty draft of a section, as added by the editor. */
export function createSection(type: CareerSectionType): CareerSectionDraft {
  const id = newId()
  switch (type) {
    case 'text':
      return { id, type, title: '', body: '' }
    case 'gallery':
      return { id, type, title: '', images: [] }
    case 'stats':
      return { id, type, title: '', items: [{ value: '', label: '' }] }
    case 'testimonials':
      return { id, type, title: '', items: [{ quote: '', name: '', role: '', photo: '' }] }
    case 'team':
      return { id, type, title: '', members: [{ name: '', role: '', photo: '' }] }
    case 'cta':
      return { id, type, title: '', text: '', buttonLabel: '', url: '' }
  }
}
