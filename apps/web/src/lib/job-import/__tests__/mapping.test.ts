// @vitest-environment node
/**
 * Record → job mapping: header/tag aliases, Slovak value normalisation, validation,
 * and the export → import round-trip.
 */

import { describe, it, expect } from 'vitest'
import {
  mapRecord,
  normalizeCurrency,
  normalizeRegion,
  parseSalary,
  type MappedJob,
} from '../mapping'
import { recordsFromCsv, recordsFromXml } from '../parse-file'
import { jobsToCsv, jobsToXml, templateCsv, type ExportableJob } from '../export'

const DESC = 'Hľadáme skúseného kolegu do tímu, ktorý sa nebojí práce a rád sa učí nové veci.'

function ok(raw: Record<string, string>): MappedJob {
  const res = mapRecord(raw)
  if (!res.ok) throw new Error(`expected ok, got ${res.errors.join(',')}`)
  return res.job
}

describe('aliases', () => {
  it('maps generic, feed and Slovak headers', () => {
    const a = ok({
      Názov: 'Kuchár',
      Popis: DESC,
      Mesto: 'Žilina',
      'Plat od': '1 100',
      'Plat do': '1 400 €',
      Mena: '€',
      'Typ úväzku': 'plný úväzok',
      Reference: 'P-1',
    })
    expect(a).toMatchObject({
      title: 'Kuchár',
      city: 'Žilina',
      region: 'ZA',
      salaryMin: 1100,
      salaryMax: 1400,
      salaryCurrency: 'EUR',
      employmentType: 'FULL_TIME',
      externalId: 'P-1',
      externalIdGenerated: false,
    })

    const b = ok({
      position: 'Vodič',
      text: DESC,
      place: 'Košice',
      salaryMin: '900',
      salaryMax: '1200',
    })
    expect(b).toMatchObject({ title: 'Vodič', city: 'Košice', salaryMin: 900, salaryMax: 1200 })

    const c = ok({
      name: 'Účtovník',
      description: DESC,
      city: 'Praha',
      salary_from: '40000',
      currency: 'Kč',
    })
    expect(c).toMatchObject({ title: 'Účtovník', salaryCurrency: 'CZK', region: null })
  })
})

describe('normalisation', () => {
  it.each([
    ['plný úväzok', 'FULL_TIME'],
    ['Full-time', 'FULL_TIME'],
    ['na dohodu', 'CONTRACT'],
    ['Dohoda o vykonaní práce', 'CONTRACT'],
    ['skrátený úväzok', 'PART_TIME'],
    ['brigáda', 'PART_TIME'],
    ['živnosť', 'FREELANCE'],
    ['stáž', 'INTERNSHIP'],
    ['plný úväzok, živnosť', 'FULL_TIME'],
  ])('employment type %s → %s', (input, expected) => {
    expect(
      ok({ title: 'Test job', description: DESC, employment_type: input }).employmentType,
    ).toBe(expected)
  })

  it.each([
    ['remote', 'REMOTE'],
    ['Práca z domu', 'REMOTE'],
    ['hybrid', 'HYBRID'],
    ['Hybridná (2 dni z domu)', 'HYBRID'],
    ['na pracovisku', 'ONSITE'],
    ['true', 'REMOTE'],
    ['nie', 'ONSITE'],
  ])('work mode %s → %s', (input, expected) => {
    expect(ok({ title: 'Test job', description: DESC, work_mode: input }).workMode).toBe(expected)
  })

  it.each([
    ['junior', 'JUNIOR'],
    ['Absolvent', 'JUNIOR'],
    ['medior', 'MID'],
    ['Senior', 'SENIOR'],
    ['vedúci', 'LEAD'],
    ['riaditeľ', 'EXECUTIVE'],
  ])('seniority %s → %s', (input, expected) => {
    expect(ok({ title: 'Test job', description: DESC, seniority: input }).seniority).toBe(expected)
  })

  it('defaults and warns on unknown enum values instead of failing the row', () => {
    const res = mapRecord({
      title: 'Test job',
      description: DESC,
      type: 'xyz',
      remote: '???',
      level: 'guru',
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.job).toMatchObject({
      employmentType: 'FULL_TIME',
      workMode: 'ONSITE',
      seniority: 'MID',
    })
    expect(res.warnings).toEqual(['unknownEmploymentType', 'unknownWorkMode', 'unknownSeniority'])
  })

  it('parses salaries in Slovak/Czech/English notations', () => {
    expect(parseSalary('1500')).toBe(1500)
    expect(parseSalary('1 500')).toBe(1500)
    expect(parseSalary('1 500 €')).toBe(1500)
    expect(parseSalary('1.500')).toBe(1500)
    expect(parseSalary('1,500')).toBe(1500)
    expect(parseSalary('1500,50')).toBe(1501)
    expect(parseSalary('1 200,-')).toBe(1200)
    expect(parseSalary('')).toBeNull()
    expect(parseSalary('dohodou')).toBeUndefined()
  })

  it('normalises currencies and regions', () => {
    expect(normalizeCurrency(undefined)).toBe('EUR')
    expect(normalizeCurrency('czk')).toBe('CZK')
    expect(normalizeCurrency('zł')).toBe('PLN')
    expect(normalizeCurrency('euros!')).toBeNull()
    expect(normalizeRegion('Bratislavský kraj', null)).toBe('BA')
    expect(normalizeRegion(null, 'Bratislava - Ružinov')).toBe('BA')
    expect(normalizeRegion('KE', null)).toBe('KE')
    expect(normalizeRegion('Bavaria', 'München')).toBe('Bavaria')
  })
})

describe('validation', () => {
  it('reports every problem on a bad row', () => {
    const res = mapRecord({
      title: 'A',
      description: 'short',
      salary_from: '2000',
      salary_to: '1000',
      currency: 'euros!',
    })
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.errors).toEqual([
      'titleLength',
      'descriptionTooShort',
      'salaryRange',
      'invalidCurrency',
    ])
  })

  it('requires title and description', () => {
    const res = mapRecord({ city: 'Nitra' })
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.errors).toEqual(['titleMissing', 'descriptionMissing'])
  })

  it('rejects an unparseable salary', () => {
    const res = mapRecord({ title: 'Test job', description: DESC, salary_from: 'dohodou' })
    expect(res.ok).toBe(false)
  })

  it('strips markup from single-line fields and sanitises descriptions', () => {
    const job = ok({
      title: '<b>Pozícia</b> &amp; viac',
      description: `<p>${DESC}</p><script>x()</script>`,
    })
    expect(job.title).toBe('Pozícia & viac')
    expect(job.description).toBe(DESC)
  })

  it('derives a stable id when the file has none', () => {
    const a = ok({ title: 'Skladník', description: DESC, city: 'Nitra' })
    const b = ok({ title: 'SKLADNÍK', description: DESC + ' x', city: 'nitra' })
    expect(a.externalIdGenerated).toBe(true)
    expect(a.externalId).toMatch(/^auto-[0-9a-f]{20}$/)
    expect(a.externalId).toBe(b.externalId)
  })

  it('strips the CSV formula guard on import', () => {
    expect(ok({ title: "'=Kuchár", description: DESC }).title).toBe('=Kuchár')
  })
})

describe('export → import round-trip', () => {
  const ORG = 'org-1'
  const jobs: ExportableJob[] = [
    {
      id: 'job-native',
      title: 'Predavač; "Senior"',
      description: '- prvá odrážka\n- druhá\n\n## Ponúkame\n=SUM(A1) bonus',
      city: 'Trnava',
      region: 'TT',
      remote: false,
      hybrid: true,
      employmentType: 'PART_TIME',
      seniority: 'SENIOR',
      salaryMin: 900,
      salaryMax: 1100,
      salaryCurrency: 'EUR',
      externalSource: null,
      externalId: null,
    },
    {
      id: 'job-imported',
      title: 'Programátor',
      description: DESC,
      city: null,
      region: null,
      remote: true,
      hybrid: false,
      employmentType: 'FREELANCE',
      seniority: 'LEAD',
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'CZK',
      externalSource: 'import',
      externalId: `${ORG}:REF-9`,
    },
  ]

  function expectSame(mapped: MappedJob[]) {
    expect(mapped[0]).toMatchObject({
      externalId: 'job-native',
      title: jobs[0].title,
      description: jobs[0].description,
      city: 'Trnava',
      region: 'TT',
      workMode: 'HYBRID',
      employmentType: 'PART_TIME',
      seniority: 'SENIOR',
      salaryMin: 900,
      salaryMax: 1100,
      salaryCurrency: 'EUR',
    })
    expect(mapped[1]).toMatchObject({
      externalId: 'REF-9',
      workMode: 'REMOTE',
      employmentType: 'FREELANCE',
      seniority: 'LEAD',
      salaryMin: null,
      salaryCurrency: 'CZK',
    })
  }

  it('CSV', () => {
    const csv = jobsToCsv(ORG, jobs)
    expect(csv).toContain('"\'- prvá') // formula guard on a cell starting with -
    expectSame(recordsFromCsv(csv).map(ok))
  })

  it('XML', () => {
    expectSame(recordsFromXml(jobsToXml(ORG, jobs)).map(ok))
  })

  it('the downloadable template is itself importable', () => {
    const [row] = recordsFromCsv(templateCsv()).map(ok)
    expect(row).toMatchObject({
      externalId: 'REF-001',
      region: 'ZA',
      employmentType: 'FULL_TIME',
      seniority: 'JUNIOR',
    })
  })
})

describe('description DoS guards', () => {
  it('converts HTML with a huge run of spaces in linear time', async () => {
    const { htmlToJobText } = await import('../html-to-text')
    const started = Date.now()
    const text = htmlToJobText(`<p>${' '.repeat(200_000)}Ahoj</p>`)
    expect(Date.now() - started).toBeLessThan(500)
    expect(text).toBe('Ahoj')
  })

  it('rejects an oversized raw description without parsing it', async () => {
    const { mapRecord } = await import('../mapping')
    const started = Date.now()
    const result = mapRecord({ title: 'Skladník', description: `<p>${' '.repeat(1_000_000)}</p>` })
    expect(Date.now() - started).toBeLessThan(500)
    expect(result.errors).toContain('descriptionTooLong')
  })
})
