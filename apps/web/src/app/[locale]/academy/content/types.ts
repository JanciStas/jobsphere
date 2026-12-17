/**
 * Academy article bodies. Every locale file under `academy/content/` must
 * export an `AcademyContent`, so TypeScript rejects a locale that is missing
 * an article. Section parity (same count and order as Slovak, the source
 * language) is enforced by `__tests__/academy-content.test.ts`.
 *
 * Inline `**bold**` markers are rendered by the module page.
 */
export const ACADEMY_ARTICLE_IDS = [
  'cv-basics',
  'cover-letter',
  'job-search',
  'linkedin',
  'interview-prep',
  'salary-negotiation',
  'personal-brand',
  'career-change',
] as const

export type AcademyArticleId = (typeof ACADEMY_ARTICLE_IDS)[number]

export interface AcademySection {
  title: string
  content: string[]
  tips?: string[]
  warnings?: string[]
}

export type AcademyContent = Record<AcademyArticleId, AcademySection[]>
