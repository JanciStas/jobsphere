/**
 * Minimal RFC 4180 CSV reader/writer for job import/export.
 *
 * Reader: quoted fields, "" escapes, CRLF/LF/CR line endings, newlines inside quotes,
 * UTF-8 BOM, and auto-detection of `;` (Slovak/Czech Excel default), `,` or tab.
 * Writer: always `,` + CRLF, and formula-injection safe (see `csvCell`).
 */

import { ImportFileError } from './errors'

const DELIMITERS = [',', ';', '\t'] as const
type Delimiter = (typeof DELIMITERS)[number]

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** Picks the delimiter that occurs most often in the first record (quotes respected). */
export function detectDelimiter(text: string): Delimiter {
  const counts: Record<Delimiter, number> = { ',': 0, ';': 0, '\t': 0 }
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      inQuotes = !inQuotes
      continue
    }
    if (inQuotes) continue
    if (ch === '\n' || ch === '\r') break
    if (ch === ',' || ch === ';' || ch === '\t') counts[ch]++
  }
  let best: Delimiter = ','
  for (const d of DELIMITERS) if (counts[d] > counts[best]) best = d
  return best
}

/**
 * Parses CSV text into rows of cells. Blank lines are dropped. Throws
 * ImportFileError('malformedCsv') on an unterminated quoted field or a stray quote
 * inside an unquoted field. `maxRows` stops early so a huge file cannot pin the CPU.
 */
export function parseCsv(input: string, maxRows = Infinity): string[][] {
  const text = stripBom(input)
  const delimiter = detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  let cellWasQuoted = false
  let i = 0

  const endCell = () => {
    row.push(cell)
    cell = ''
    cellWasQuoted = false
  }
  const endRow = () => {
    endCell()
    if (!(row.length === 1 && row[0] === '')) rows.push(row)
    row = []
    if (rows.length > maxRows) throw new ImportFileError('tooManyRows')
  }

  while (i < text.length) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 2
          continue
        }
        inQuotes = false
        i++
        continue
      }
      cell += ch
      i++
      continue
    }

    if (ch === '"') {
      // A quote may only open a field; `ab"c` is not valid RFC 4180.
      if (cell.length > 0 || cellWasQuoted) throw new ImportFileError('malformedCsv')
      inQuotes = true
      cellWasQuoted = true
      i++
      continue
    }
    if (ch === delimiter) {
      endCell()
      i++
      continue
    }
    if (ch === '\r' || ch === '\n') {
      endRow()
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1
      continue
    }
    // Content after a closing quote (`"ab"c`) is malformed as well.
    if (cellWasQuoted) throw new ImportFileError('malformedCsv')
    cell += ch
    i++
  }

  if (inQuotes) throw new ImportFileError('malformedCsv')
  if (cell.length > 0 || cellWasQuoted || row.length > 0) endRow()
  return rows
}

/** Characters a spreadsheet treats as the start of a formula (OWASP CSV injection). */
const FORMULA_PREFIX = /^[=+\-@\t\r]/

/**
 * One CSV cell: neutralises formula prefixes with a leading `'` and quotes when needed.
 * The importer strips exactly that `'` again (see `unescapeFormulaGuard`), so
 * export → import round-trips.
 */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : String(value)
  if (FORMULA_PREFIX.test(s)) s = `'${s}`
  if (/[",\r\n;\t]/.test(s) || s !== s.trim()) return `"${s.replace(/"/g, '""')}"`
  return s
}

/** Reverses the `'` guard added by csvCell. Only that exact pattern is touched. */
export function unescapeFormulaGuard(value: string): string {
  return value.startsWith("'") && FORMULA_PREFIX.test(value.slice(1)) ? value.slice(1) : value
}

/** Full CSV document with a UTF-8 BOM so Excel opens Slovak diacritics correctly. */
export function toCsv(header: readonly string[], rows: unknown[][]): string {
  const lines = [header.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))]
  return String.fromCharCode(0xfeff) + lines.join('\r\n') + '\r\n'
}
