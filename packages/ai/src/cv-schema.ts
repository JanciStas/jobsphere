/**
 * Strict handling of the model's CV JSON output:
 *  1. `extractJsonObject` — strip ``` fences / leading prose / trailing text and pull
 *     out the first balanced JSON object.
 *  2. `cvOutputSchema` (Zod) — validate the shape mirrored from `types.ts`; every field
 *     is coerced and cleaned (trim, placeholder → empty, emails, phones, dates,
 *     deduped skills) so the rest of the app gets a predictable `ExtractedCV`.
 *  3. Grounding — an email/phone the model returns that does not occur in the source
 *     text is dropped (the parser must never invent contact data).
 */

import { z } from 'zod'
import type { ExtractedCV, Language } from './types'

export class CvJsonError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CvJsonError'
  }
}

/** Return the first balanced `{...}` object in `raw`, tolerating fences and trailing text. */
export function extractJsonObject(raw: string): unknown {
  const text = raw.replace(/```(?:json|JSON)?/g, '').trim()
  const start = text.indexOf('{')
  if (start === -1) throw new CvJsonError('No JSON object in model output')

  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1))
        } catch (error) {
          throw new CvJsonError(
            `Invalid JSON in model output: ${error instanceof Error ? error.message : 'parse error'}`,
          )
        }
      }
    }
  }
  throw new CvJsonError('Unterminated JSON object in model output')
}

// ---------------------------------------------------------------------------
// Cleaners
// ---------------------------------------------------------------------------

const PLACEHOLDERS = new Set([
  'null',
  'undefined',
  'none',
  'n/a',
  'na',
  'unknown',
  'string',
  '-',
  '—',
  '?',
  'neuvedené',
  'neuvedeno',
  'nie je uvedené',
  'not specified',
  'not provided',
])

export function cleanString(value: unknown, maxLength = 2000): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value)
  if (typeof value !== 'string') return undefined
  const s = value.replace(/\s+/g, ' ').trim()
  if (!s || PLACEHOLDERS.has(s.toLowerCase())) return undefined
  return s.length > maxLength ? s.slice(0, maxLength).trim() : s
}

/** Multi-line text (descriptions): keep line breaks, collapse the rest. */
function cleanText(value: unknown, maxLength = 5000): string | undefined {
  if (typeof value !== 'string') return cleanString(value, maxLength)
  const s = value
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!s || PLACEHOLDERS.has(s.toLowerCase())) return undefined
  return s.length > maxLength ? s.slice(0, maxLength).trim() : s
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/

export function cleanEmail(value: unknown): string | undefined {
  const s = cleanString(value, 320)
  const match = s?.replace(/^mailto:/i, '').match(EMAIL_RE)
  return match ? match[0].toLowerCase() : undefined
}

export function cleanPhone(value: unknown): string | undefined {
  const s = cleanString(value, 60)
  if (!s) return undefined
  const kept = s
    .replace(/^tel:/i, '')
    .replace(/[^\d+()\-/. ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const digits = kept.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) return undefined
  // A "+" is only meaningful as the leading character.
  return kept.replace(/(?!^)\+/g, '')
}

function cleanUrl(value: unknown): string | undefined {
  const s = cleanString(value, 500)
  if (!s || /\s/.test(s) || !/[a-z0-9-]\.[a-z]{2,}/i.test(s)) return undefined
  return s
}

/** Case-insensitive dedupe, trimmed, without placeholders; keeps first spelling. */
export function cleanStringList(value: unknown, maxItems = 100, maxLength = 120): string[] {
  const items = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,;\n•]/)
      : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of items) {
    const s = cleanString(item, 1000)
    if (!s || s.length > maxLength) continue
    const key = s.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
    if (out.length >= maxItems) break
  }
  return out
}

// Month names (EN/SK/CS/DE/PL, nominative + common genitive/abbreviations) → month number.
const MONTHS: Array<[RegExp, number]> = [
  [/^(jan|január|januar|janu[aá]r[a-z]*|leden|ledna|stycz[a-z]*|jänner)/i, 1],
  [/^(feb|febru[aá]r[a-z]*|únor|unor|února|luty|lutego)/i, 2],
  [/^(mar|march|marec|marca|březen|brezen|března|märz|marz|marzec|marca)/i, 3],
  [/^(apr|apríl|april|duben|dubna|kwiecie[nń]|kwietnia)/i, 4],
  [/^(may|máj|maj|mai|květen|kveten|května|maja)/i, 5],
  // `červen(?!ec)` — Czech "červenec" is July, not June.
  [/^(jun|jún|juni|červen(?!ec)|cerven(?!ec)|června|czerwiec|czerwca)/i, 6],
  [/^(jul|júl|juli|červenec|cervenec|července|lipiec|lipca)/i, 7],
  [/^(aug|august|srpen|srpna|sierpie[nń]|sierpnia)/i, 8],
  [/^(sep|september|září|zari|wrzesie[nń]|wrze[sś]nia)/i, 9],
  [/^(oct|okt|október|oktober|říjen|rijen|října|październik|pazdziernik|października)/i, 10],
  [/^(nov|november|listopad|listopadu)/i, 11],
  [/^(dec|dez|december|dezember|prosinec|prosince|grudzie[nń]|grudnia)/i, 12],
]

const PRESENT_RE =
  /^(present|current|now|today|ongoing|súčasnosť|sucasnost|doteraz|doposiaľ|dodnes|teraz|současnost|soucasnost|dosud|nyní|heute|bis heute|aktuell|derzeit|jetzt|obecnie|do teraz|do dziś|do dzis|nadal|teraz)\.?$/i

function pad(month: number): string {
  return String(month).padStart(2, '0')
}

function validYear(y: number): boolean {
  return y >= 1950 && y <= 2100
}

/**
 * Normalize a CV date to `YYYY-MM` (or `YYYY` when no month is given); `"present"` for
 * ongoing positions. Accepts `MM/YYYY`, `MM.YYYY`, `MM-YYYY`, `YYYY-MM`, `YYYY/MM`,
 * `DD.MM.YYYY`, `"Jan 2020"`, `"január 2020"`, `"2020"`. Unparseable → undefined
 * (never guessed). `YYYY-MM` matches what the CV editor's `<input type="month">` reads.
 */
export function normalizeCvDate(value: unknown): string | undefined {
  if (typeof value === 'number' && validYear(value)) return String(value)
  const s = cleanString(value, 60)
  if (!s) return undefined
  if (PRESENT_RE.test(s)) return 'present'

  let m = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.]\d{1,2})?(?:T.*)?$/)
  if (m && validYear(+m[1]) && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${pad(+m[2])}`

  m = s.match(/^(?:\d{1,2}\s*[./-]\s*)?(\d{1,2})\s*[./-]\s*(\d{4})$/)
  if (m && validYear(+m[2]) && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${pad(+m[1])}`

  m = s.match(/^([\p{L}]+)\.?\s*,?\s*(\d{4})$/u)
  if (m && validYear(+m[2])) {
    const month = MONTHS.find(([re]) => re.test(m![1]))
    return month ? `${m[2]}-${pad(month[1])}` : m[2]
  }

  m = s.match(/^(\d{4})$/)
  if (m && validYear(+m[1])) return m[1]

  return undefined
}

export function normalizeLanguageLevel(value: unknown): Language['level'] {
  const s = (cleanString(value, 80) || '').toLowerCase()
  if (/native|mother|rodn|materin|matern|muttersprach|ojczyst|natívn|nativn/.test(s))
    return 'NATIVE'
  if (
    /\bc[12]\b|fluent|proficient|advanced|plynul|pokročil|pokrocil|fließend|fliessend|verhandlungs|biegł|biegl|zaawansowan/.test(
      s,
    )
  ) {
    return 'FLUENT'
  }
  if (
    /\ba[12]\b|basic|beginner|elementary|základ|zaklad|grundkennt|grundlagen|podstaw|začiatoč|zacatec|začáteč/.test(
      s,
    )
  ) {
    return 'BASIC'
  }
  // B1/B2, "conversational", "intermediate", "komunikatívne", "gute Kenntnisse", or unknown.
  return 'CONVERSATIONAL'
}

// ---------------------------------------------------------------------------
// Zod schema — lenient on input (models emit null / wrong types), strict on output.
// ---------------------------------------------------------------------------

const str = z.unknown().transform((v) => cleanString(v))
const text = z.unknown().transform((v) => cleanText(v))
const date = z.unknown().transform((v) => normalizeCvDate(v))
const list = z.unknown().transform((v) => cleanStringList(v))
const objArray = z
  .unknown()
  .transform((v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []))

const experienceSchema = z
  .object({
    title: str,
    company: str,
    location: str,
    startDate: date,
    endDate: date,
    current: z.unknown(),
    description: text,
    achievements: list,
    skills: list,
  })
  .passthrough()

const educationSchema = z
  .object({
    degree: str,
    institution: str,
    location: str,
    startDate: date,
    endDate: date,
    gpa: str,
    description: text,
  })
  .passthrough()

const certificationSchema = z
  .object({ name: str, issuer: str, date, credentialId: str, url: str })
  .passthrough()

const projectSchema = z
  .object({
    name: str,
    description: text,
    technologies: list,
    url: str,
    startDate: date,
    endDate: date,
  })
  .passthrough()

const languageSchema = z.object({ name: str, level: z.unknown() }).passthrough()

const personalSchema = z
  .object({
    fullName: str,
    email: z.unknown().transform(cleanEmail),
    phone: z.unknown().transform(cleanPhone),
    location: str,
    linkedIn: z.unknown().transform(cleanUrl),
    github: z.unknown().transform(cleanUrl),
    portfolio: z.unknown().transform(cleanUrl),
  })
  .passthrough()

/** Top level must be an object; anything else is "invalid JSON" and triggers a retry. */
export const cvOutputSchema = z
  .object({
    personal: z.unknown(),
    summary: text,
    experiences: objArray,
    education: objArray,
    skills: list,
    interests: list,
    languages: objArray,
    certifications: objArray,
    projects: objArray,
  })
  .passthrough()

function compact<T extends object>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)),
  ) as T
}

function parseItems<S extends z.ZodTypeAny>(schema: S, items: unknown[]): z.output<S>[] {
  const out: z.output<S>[] = []
  for (const item of items) {
    const r = schema.safeParse(item)
    if (r.success) out.push(r.data)
  }
  return out
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, '')
}

/**
 * Validate + clean raw model output into an `ExtractedCV`. Throws `CvJsonError` when
 * the top level is not a JSON object. `sourceText` enables the grounding check.
 */
export function coerceExtractedCv(raw: unknown, sourceText?: string): ExtractedCV {
  const top = cvOutputSchema.safeParse(raw)
  if (!top.success || raw === null || Array.isArray(raw) || typeof raw !== 'object') {
    throw new CvJsonError('Model output is not a CV JSON object')
  }
  const data = top.data

  const personalParsed = personalSchema.safeParse(
    data.personal && typeof data.personal === 'object' ? data.personal : {},
  )
  const p = personalParsed.success ? personalParsed.data : ({} as z.output<typeof personalSchema>)

  // Grounding: contact details must literally appear in the CV text.
  const lowerSource = sourceText?.toLowerCase()
  const sourceDigits = sourceText ? digitsOnly(sourceText) : undefined
  const email = p.email && (!lowerSource || lowerSource.includes(p.email)) ? p.email : undefined
  const phoneDigits = p.phone ? digitsOnly(p.phone) : ''
  const phone =
    p.phone && (!sourceDigits || sourceDigits.includes(phoneDigits.slice(-7))) ? p.phone : undefined

  const personal = compact({
    fullName: p.fullName,
    email,
    phone,
    location: p.location,
    linkedIn: p.linkedIn,
    github: p.github,
    portfolio: p.portfolio,
  })

  const experiences = parseItems(experienceSchema, data.experiences)
    .filter((e) => e.title || e.company)
    .map((e) => {
      const current = e.current === true || e.endDate === 'present'
      return compact({
        title: e.title ?? '',
        company: e.company ?? '',
        location: e.location,
        startDate: e.startDate === 'present' ? undefined : e.startDate,
        endDate: current ? 'present' : e.endDate,
        current,
        description: e.description,
        achievements: e.achievements,
        skills: e.skills,
      })
    })

  const education = parseItems(educationSchema, data.education)
    .filter((e) => e.degree || e.institution)
    .map((e) =>
      compact({
        degree: e.degree ?? '',
        institution: e.institution ?? '',
        location: e.location,
        startDate: e.startDate === 'present' ? undefined : e.startDate,
        endDate: e.endDate,
        gpa: e.gpa,
        description: e.description,
      }),
    )

  const languages: Language[] = []
  const seenLang = new Set<string>()
  for (const l of parseItems(languageSchema, data.languages)) {
    if (!l.name || seenLang.has(l.name.toLowerCase())) continue
    seenLang.add(l.name.toLowerCase())
    languages.push({ name: l.name, level: normalizeLanguageLevel(l.level) })
  }

  const certifications = parseItems(certificationSchema, data.certifications)
    .filter((c) => c.name)
    .map((c) =>
      compact({
        name: c.name ?? '',
        issuer: c.issuer ?? '',
        date: c.date === 'present' ? undefined : c.date,
        credentialId: c.credentialId,
        url: c.url,
      }),
    )

  const projects = parseItems(projectSchema, data.projects)
    .filter((pr) => pr.name)
    .map((pr) =>
      compact({
        name: pr.name ?? '',
        description: pr.description,
        technologies: pr.technologies,
        url: pr.url,
        startDate: pr.startDate === 'present' ? undefined : pr.startDate,
        endDate: pr.endDate,
      }),
    )

  // Hobbies must never leak into professional skills.
  const interestKeys = new Set(data.interests.map((i) => i.toLowerCase()))
  const skills = data.skills.filter((s) => !interestKeys.has(s.toLowerCase()))

  const cv: ExtractedCV = { experiences, education, skills }
  if (Object.keys(personal).length > 0) cv.personal = personal
  if (data.summary) cv.summary = data.summary
  if (data.interests.length > 0) cv.interests = data.interests
  if (languages.length > 0) cv.languages = languages
  if (certifications.length > 0) cv.certifications = certifications
  if (projects.length > 0) cv.projects = projects
  return cv
}

/** True when the extraction carries no usable CV content at all. */
export function isEmptyExtraction(cv: ExtractedCV): boolean {
  return (
    !cv.summary &&
    !cv.personal?.fullName &&
    cv.experiences.length === 0 &&
    cv.education.length === 0 &&
    cv.skills.length === 0
  )
}
