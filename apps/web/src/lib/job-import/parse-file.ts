/**
 * Uploaded file → list of raw records (field name → string), before mapping.
 * Enforces the size and row caps, decodes the bytes and dispatches on the format.
 */

import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS } from './constants'
import { parseCsv, stripBom } from './csv'
import { ImportFileError } from './errors'
import { canonicalField } from './mapping'
import { innerContent, isElement, parseXml } from './xml'

export type ImportFormat = 'csv' | 'xml'

export interface ParsedFile {
  format: ImportFormat
  records: Record<string, string>[]
}

/** Root → item element names we accept (generic + common feed shapes). */
const ROOTS: Record<string, string[]> = {
  jobs: ['job'],
  offers: ['offer'],
  positions: ['position'],
}

/**
 * UTF-8 first (strictly, so mojibake is detected); Slovak/Czech Excel exports are often
 * Windows-1250, which is the fallback.
 */
export function decodeBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1250').decode(bytes)
  }
}

export function detectFormat(fileName: string, text: string): ImportFormat {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.xml')) return 'xml'
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) return 'csv'
  const head = stripBom(text).trimStart()
  if (head.startsWith('<')) return 'xml'
  throw new ImportFileError('unsupportedFormat')
}

export function recordsFromCsv(text: string): Record<string, string>[] {
  // +1 for the header row.
  const rows = parseCsv(text, IMPORT_MAX_ROWS + 1)
  if (rows.length === 0) throw new ImportFileError('empty')
  const header = rows[0].map((h) => h.trim())
  if (!header.some((h) => canonicalField(h) === 'title')) throw new ImportFileError('noTitleColumn')

  return rows
    .slice(1)
    .filter((cells) => cells.some((c) => c.trim() !== ''))
    .map((cells) => {
      const rec: Record<string, string> = {}
      header.forEach((h, idx) => {
        if (h && !(h in rec)) rec[h] = cells[idx] ?? ''
      })
      return rec
    })
}

export function recordsFromXml(text: string): Record<string, string>[] {
  const root = parseXml(text)
  const itemNames = ROOTS[root.name]
  if (!itemNames) throw new ImportFileError('unknownRoot')

  const items = root.children.filter(isElement).filter((c) => itemNames.includes(c.name))
  if (items.length > IMPORT_MAX_ROWS) throw new ImportFileError('tooManyRows')

  return items.map((item) => {
    const rec: Record<string, string> = {}
    // `<job id="123">` — an id attribute counts as the external id.
    if (item.attrs.id) rec.id = item.attrs.id
    for (const field of item.children.filter(isElement)) {
      if (!(field.name in rec) || !rec[field.name]) rec[field.name] = innerContent(field)
    }
    return rec
  })
}

/** Throws ImportFileError for anything that makes the whole file unusable. */
export function parseImportFile(fileName: string, bytes: Uint8Array): ParsedFile {
  if (bytes.byteLength === 0) throw new ImportFileError('empty')
  if (bytes.byteLength > IMPORT_MAX_BYTES) throw new ImportFileError('tooLarge')

  const text = decodeBytes(bytes)
  if (!text.trim()) throw new ImportFileError('empty')

  const format = detectFormat(fileName, text)
  const records = format === 'xml' ? recordsFromXml(text) : recordsFromCsv(text)
  if (records.length === 0) throw new ImportFileError('empty')
  return { format, records }
}
