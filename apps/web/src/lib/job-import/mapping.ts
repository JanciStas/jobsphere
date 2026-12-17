/**
 * Raw record (column/tag name → string) → validated JobSphere job fields.
 *
 * Column and tag names are matched through aliases so the generic template, common
 * XML feed shapes and typical Slovak/Czech headers all work. Values such as
 * "plný úväzok", "na dohodu", "remote" or "hybrid" are normalised to the enums the
 * rest of the app uses (see POST /api/jobs).
 */

import { createHash } from 'node:crypto'
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  EXTERNAL_ID_MAX,
  LOCATION_MAX,
  TITLE_MAX,
  TITLE_MIN,
  type EmploymentType,
  type Seniority,
  type WorkMode,
} from './constants'
import { unescapeFormulaGuard } from './csv'
import { htmlToJobText, toPlainLine } from './html-to-text'

export type CanonicalField =
  | 'externalId'
  | 'title'
  | 'description'
  | 'location'
  | 'region'
  | 'salaryMin'
  | 'salaryMax'
  | 'currency'
  | 'employmentType'
  | 'workMode'
  | 'seniority'

/** Lower-case, diacritics removed, separators → `_`. Used for headers AND values. */
export function normalizeKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[\s\-./]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
}

const ALIASES: Record<CanonicalField, string[]> = {
  externalId: [
    'external_id',
    'externalid',
    'id',
    'reference',
    'ref',
    'reference_id',
    'job_id',
    'offer_id',
    'kod',
    'cislo',
  ],
  title: [
    'title',
    'name',
    'position',
    'job_title',
    'jobtitle',
    'nazov',
    'nazov_pozicie',
    'pozicia',
    'nazev',
    'pozice',
  ],
  description: [
    'description',
    'text',
    'popis',
    'body',
    'content',
    'napln_prace',
    'job_description',
  ],
  location: [
    'location',
    'city',
    'place',
    'mesto',
    'lokalita',
    'miesto',
    'miesto_prace',
    'misto',
    'obec',
  ],
  region: ['region', 'kraj', 'state'],
  salaryMin: ['salary_from', 'salarymin', 'salary_min', 'plat_od', 'mzda_od', 'salaryfrom'],
  salaryMax: ['salary_to', 'salarymax', 'salary_max', 'plat_do', 'mzda_do', 'salaryto'],
  currency: ['currency', 'salary_currency', 'salarycurrency', 'mena'],
  employmentType: [
    'employment_type',
    'employmenttype',
    'type',
    'job_type',
    'jobtype',
    'uvazok',
    'typ_uvazku',
    'pracovny_pomer',
    'typ_pracovneho_pomeru',
  ],
  workMode: ['work_mode', 'workmode', 'remote', 'praca_z_domu', 'home_office'],
  seniority: ['seniority', 'level', 'uroven', 'seniorita', 'experience_level'],
}

const ALIAS_INDEX: Map<string, CanonicalField> = new Map(
  (Object.entries(ALIASES) as [CanonicalField, string[]][]).flatMap(([field, names]) =>
    names.map((n) => [n, field] as const),
  ),
)

export function canonicalField(rawName: string): CanonicalField | undefined {
  return ALIAS_INDEX.get(normalizeKey(rawName))
}

/** First non-empty value per canonical field. Unknown columns are ignored. */
export function canonicalizeRecord(
  raw: Record<string, string>,
): Partial<Record<CanonicalField, string>> {
  const out: Partial<Record<CanonicalField, string>> = {}
  for (const [k, v] of Object.entries(raw)) {
    const f = canonicalField(k)
    if (!f || out[f]) continue
    const value = unescapeFormulaGuard(v ?? '').trim()
    if (value) out[f] = value
  }
  return out
}

// ----------------------------------------------------------------- normalisers

type Synonyms<T extends string> = [T, string[]][]

/** Matching is done on normalizeKey(value) — whole value first, then a contained phrase. */
function matchSynonym<T extends string>(value: string, table: Synonyms<T>): T | undefined {
  const v = normalizeKey(value)
  if (!v) return undefined
  for (const [result, words] of table) if (words.includes(v)) return result
  const padded = `_${v}_`
  for (const [result, words] of table) {
    if (words.some((w) => w.length > 2 && padded.includes(`_${w}_`))) return result
  }
  return undefined
}

// Order matters for multi-valued cells ("plný úväzok, živnosť"): the first type whose
// phrase is contained wins, so the most common one is checked first.
const EMPLOYMENT: Synonyms<EmploymentType> = [
  [
    'FULL_TIME',
    [
      'full_time',
      'fulltime',
      'plny_uvazok',
      'plny_pracovny_uvazok',
      'hlavny_pracovny_pomer',
      'hpp',
      'tpp',
      'trvaly_pracovny_pomer',
      'plny_uvazek',
      'vollzeit',
      'pelny_etat',
      'na_dobu_neurcitu',
    ],
  ],
  [
    'INTERNSHIP',
    [
      'internship',
      'intern',
      'staz',
      'prax',
      'trainee_program',
      'praktikum',
      'staz_pre_studentov',
      'praktyki',
    ],
  ],
  [
    'FREELANCE',
    [
      'freelance',
      'freelancer',
      'zivnost',
      'szco',
      'ico',
      'na_zivnost',
      'b2b',
      'osvc',
      'zivnostensky_list',
    ],
  ],
  [
    'PART_TIME',
    [
      'part_time',
      'parttime',
      'skrateny_uvazok',
      'ciastocny_uvazok',
      'polovicny_uvazok',
      'zkraceny_uvazek',
      'castecny_uvazek',
      'teilzeit',
      'czesc_etatu',
      'brigada',
      'brigadnik',
    ],
  ],
  [
    'CONTRACT',
    [
      'contract',
      'temporary',
      'dohoda',
      'na_dohodu',
      'dohoda_o_vykonani_prace',
      'dohoda_o_pracovnej_cinnosti',
      'dohoda_o_brigadnickej_praci_studentov',
      'dpp',
      'dpc',
      'zmluva',
      'docasny',
      'na_dobu_urcitu',
      'umowa_zlecenie',
      'befristet',
    ],
  ],
]

const WORK: Synonyms<WorkMode> = [
  [
    'HYBRID',
    [
      'hybrid',
      'hybridna',
      'hybridne',
      'hybridni',
      'hybrydowa',
      'hybrid_work',
      'ciastocne_z_domu',
      'ciastocne_remote',
    ],
  ],
  [
    'REMOTE',
    [
      'remote',
      'fully_remote',
      'na_dialku',
      'z_domu',
      'praca_z_domu',
      'home_office',
      'homeoffice',
      'prace_z_domova',
      'fernarbeit',
      'zdalna',
      'praca_zdalna',
      'true',
      'yes',
      'ano',
      '1',
    ],
  ],
  [
    'ONSITE',
    [
      'onsite',
      'on_site',
      'office',
      'na_pracovisku',
      'v_kancelarii',
      'kancelaria',
      'praca_na_mieste',
      'na_mieste',
      'vor_ort',
      'stacjonarna',
      'false',
      'no',
      'nie',
      'ne',
      '0',
    ],
  ],
]

const SENIORITY: Synonyms<Seniority> = [
  ['EXECUTIVE', ['executive', 'director', 'riaditel', 'reditel', 'c_level', 'cxo', 'vp']],
  [
    'LEAD',
    [
      'lead',
      'team_lead',
      'teamlead',
      'team_leader',
      'veduci',
      'vedouci',
      'principal',
      'head',
      'manager',
      'manazer',
    ],
  ],
  ['SENIOR', ['senior', 'expert', 'skuseny', 'zkuseny', 'specialist']],
  [
    'MID',
    ['mid', 'medior', 'intermediate', 'regular', 'mid_level', 'stredne_pokrocily', 'pokrocily'],
  ],
  [
    'JUNIOR',
    [
      'junior',
      'entry',
      'entry_level',
      'absolvent',
      'graduate',
      'zaciatocnik',
      'zacatecnik',
      'bez_praxe',
      'trainee',
    ],
  ],
]

const CURRENCY_SYMBOLS: Record<string, string> = {
  '€': 'EUR',
  eur: 'EUR',
  euro: 'EUR',
  kc: 'CZK',
  czk: 'CZK',
  zl: 'PLN',
  zł: 'PLN',
  pln: 'PLN',
  $: 'USD',
  usd: 'USD',
  '£': 'GBP',
  gbp: 'GBP',
  chf: 'CHF',
  huf: 'HUF',
  ft: 'HUF',
}

export function normalizeCurrency(value: string | undefined): string | null {
  if (!value) return 'EUR'
  const trimmed = value.trim()
  const key = CURRENCY_SYMBOLS[trimmed] ?? CURRENCY_SYMBOLS[normalizeKey(trimmed)]
  if (key) return key
  return /^[A-Za-z]{3}$/.test(trimmed) ? trimmed.toUpperCase() : null
}

/**
 * "1500", "1 500", "1 500 €", "1.500", "1,500", "1500,50" → integer. Returns null for
 * empty, undefined for unparseable (so the caller can report an error).
 */
export function parseSalary(value: string | undefined): number | null | undefined {
  if (!value) return null
  const compact = value
    // JS \s also matches NBSP and narrow NBSP ("1 500 €" from spreadsheets).
    .replace(/\s/g, '')
    .replace(/(eur|czk|pln|usd|kc|zl|€|\$|,-|\.-)$/i, '')
    .replace(/^(eur|€|\$)/i, '')
  if (!compact) return null
  let n: number
  if (/^\d{1,3}([.,]\d{3})+$/.test(compact)) n = Number(compact.replace(/[.,]/g, ''))
  else if (/^\d+([.,]\d{1,2})?$/.test(compact)) n = Number(compact.replace(',', '.'))
  else return undefined
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? Math.round(n) : undefined
}

/**
 * Slovak self-governing regions → the codes used by regional recruiter scoping
 * (UserOrgRole.regions). Region names, codes and the eight regional capitals resolve;
 * anything else is kept as written.
 */
const SK_REGIONS: [string, string[]][] = [
  ['BA', ['ba', 'bratislavsky', 'bratislavsky_kraj', 'bratislava']],
  ['TT', ['tt', 'trnavsky', 'trnavsky_kraj', 'trnava']],
  ['TN', ['tn', 'trenciansky', 'trenciansky_kraj', 'trencin']],
  ['NR', ['nr', 'nitriansky', 'nitriansky_kraj', 'nitra']],
  ['ZA', ['za', 'zilinsky', 'zilinsky_kraj', 'zilina']],
  ['BB', ['bb', 'banskobystricky', 'banskobystricky_kraj', 'banska_bystrica']],
  ['PO', ['po', 'presovsky', 'presovsky_kraj', 'presov']],
  ['KE', ['ke', 'kosicky', 'kosicky_kraj', 'kosice']],
]

export function normalizeRegion(region: string | null, city: string | null): string | null {
  const lookup = (v: string | null) => {
    if (!v) return undefined
    const k = normalizeKey(v)
    // "Bratislava - Ružinov" → bratislava_ruzinov → BA
    return SK_REGIONS.find(([, names]) =>
      names.some((n) => n === k || (n.length > 2 && k.startsWith(`${n}_`))),
    )?.[0]
  }
  if (region) return lookup(region) ?? region
  return lookup(city) ?? null
}

// ----------------------------------------------------------------- mapping

export interface MappedJob {
  /** Raw id from the file (or a stable content hash when the file has none). */
  externalId: string
  /** True when externalId was derived from the content, not given in the file. */
  externalIdGenerated: boolean
  title: string
  description: string
  city: string | null
  region: string | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string
  employmentType: EmploymentType
  workMode: WorkMode
  seniority: Seniority
}

export type RowErrorCode =
  | 'titleMissing'
  | 'titleLength'
  | 'descriptionMissing'
  | 'descriptionTooShort'
  | 'descriptionTooLong'
  | 'locationTooLong'
  | 'invalidSalary'
  | 'salaryRange'
  | 'invalidCurrency'
  | 'externalIdTooLong'
  | 'duplicateInFile'

export type RowWarningCode = 'unknownEmploymentType' | 'unknownWorkMode' | 'unknownSeniority'

export type MapResult =
  | { ok: true; job: MappedJob; warnings: RowWarningCode[] }
  | {
      ok: false
      errors: RowErrorCode[]
      warnings: RowWarningCode[]
      title: string
      externalId: string | null
    }

function contentId(title: string, city: string | null): string {
  const h = createHash('sha256')
    .update(`${normalizeKey(title)}|${normalizeKey(city ?? '')}`)
    .digest('hex')
  return `auto-${h.slice(0, 20)}`
}

const RAW_DESCRIPTION_FACTOR = 5

export function mapRecord(raw: Record<string, string>): MapResult {
  const r = canonicalizeRecord(raw)
  const errors: RowErrorCode[] = []
  const warnings: RowWarningCode[] = []

  const title = toPlainLine(r.title)
  if (!title) errors.push('titleMissing')
  else if (title.length < TITLE_MIN || title.length > TITLE_MAX) errors.push('titleLength')

  // Reject absurdly long raw input before any HTML/regex processing (DoS guard): raw HTML
  // may be several times longer than its text, but not more than RAW_DESCRIPTION_FACTOR.
  const rawDescription = r.description ?? ''
  const tooLongRaw = rawDescription.length > DESCRIPTION_MAX * RAW_DESCRIPTION_FACTOR
  const description = tooLongRaw ? '' : htmlToJobText(rawDescription)
  if (tooLongRaw) errors.push('descriptionTooLong')
  else if (!description) errors.push('descriptionMissing')
  else if (description.length < DESCRIPTION_MIN) errors.push('descriptionTooShort')
  else if (description.length > DESCRIPTION_MAX) errors.push('descriptionTooLong')

  const city = toPlainLine(r.location) || null
  const region = normalizeRegion(toPlainLine(r.region) || null, city)
  if ((city?.length ?? 0) > LOCATION_MAX || (region?.length ?? 0) > LOCATION_MAX) {
    errors.push('locationTooLong')
  }

  const salaryMin = parseSalary(r.salaryMin)
  const salaryMax = parseSalary(r.salaryMax)
  if (salaryMin === undefined || salaryMax === undefined) errors.push('invalidSalary')
  else if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax)
    errors.push('salaryRange')

  const salaryCurrency = normalizeCurrency(r.currency)
  if (!salaryCurrency) errors.push('invalidCurrency')

  let employmentType: EmploymentType = 'FULL_TIME'
  if (r.employmentType) {
    const m = matchSynonym(r.employmentType, EMPLOYMENT)
    if (m) employmentType = m
    else warnings.push('unknownEmploymentType')
  }

  let workMode: WorkMode = 'ONSITE'
  if (r.workMode) {
    const m = matchSynonym(r.workMode, WORK)
    if (m) workMode = m
    else warnings.push('unknownWorkMode')
  }

  let seniority: Seniority = 'MID'
  if (r.seniority) {
    const m = matchSynonym(r.seniority, SENIORITY)
    if (m) seniority = m
    else warnings.push('unknownSeniority')
  }

  const givenId = toPlainLine(r.externalId) || null
  if (givenId && givenId.length > EXTERNAL_ID_MAX) errors.push('externalIdTooLong')

  if (errors.length > 0) return { ok: false, errors, warnings, title, externalId: givenId }

  return {
    ok: true,
    warnings,
    job: {
      externalId: givenId ?? contentId(title, city),
      externalIdGenerated: !givenId,
      title,
      description,
      city,
      region,
      salaryMin: salaryMin ?? null,
      salaryMax: salaryMax ?? null,
      salaryCurrency: salaryCurrency ?? 'EUR',
      employmentType,
      workMode,
      seniority,
    },
  }
}
