// @vitest-environment node
/**
 * Job import parsers: RFC 4180 CSV edge cases, XML feed shapes/aliases, XXE/billion
 * laughs rejection, size/row caps, HTML → stored description text.
 */

import { describe, it, expect } from 'vitest'
import { csvCell, detectDelimiter, parseCsv, toCsv, unescapeFormulaGuard } from '../csv'
import { ImportFileError } from '../errors'
import { parseXml, escapeXml } from '../xml'
import { parseImportFile, recordsFromCsv, recordsFromXml } from '../parse-file'
import { htmlToJobText } from '../html-to-text'
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS } from '../constants'

const enc = (s: string) => new TextEncoder().encode(s)

function fileError(fn: () => unknown): string | undefined {
  try {
    fn()
  } catch (e) {
    if (e instanceof ImportFileError) return e.code
    throw e
  }
  return undefined
}

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, embedded delimiters and newlines', () => {
    const rows = parseCsv('a,b,c\r\n"x, y","he said ""hi""","line1\nline2"\r\n')
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'he said "hi"', 'line1\nline2'],
    ])
  })

  it('auto-detects ; (Slovak Excel) and tab delimiters', () => {
    expect(detectDelimiter('title;description;city\n')).toBe(';')
    expect(detectDelimiter('title\tdescription\n')).toBe('\t')
    expect(detectDelimiter('"a;b",c\n')).toBe(',')
    expect(parseCsv('title;city\nKuchár;Žilina')).toEqual([
      ['title', 'city'],
      ['Kuchár', 'Žilina'],
    ])
  })

  it('strips a UTF-8 BOM and drops blank lines', () => {
    expect(parseCsv('﻿title\n\nA\n\n')).toEqual([['title'], ['A']])
  })

  it('accepts LF, CRLF and bare CR line endings and a missing final newline', () => {
    expect(parseCsv('a\rb\r\nc\nd')).toEqual([['a'], ['b'], ['c'], ['d']])
  })

  it('keeps empty cells', () => {
    expect(parseCsv('a,,c\n,,')).toEqual([
      ['a', '', 'c'],
      ['', '', ''],
    ])
  })

  it('rejects an unterminated quote and stray quotes', () => {
    expect(fileError(() => parseCsv('a,"b\nc'))).toBe('malformedCsv')
    expect(fileError(() => parseCsv('a,b"c"'))).toBe('malformedCsv')
    expect(fileError(() => parseCsv('"a"b,c'))).toBe('malformedCsv')
  })

  it('stops at the row cap', () => {
    const big = 'title\n' + 'x\n'.repeat(10)
    expect(fileError(() => parseCsv(big, 5))).toBe('tooManyRows')
  })
})

describe('CSV writer', () => {
  it('neutralises formula prefixes and quotes when needed', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`)
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell('\tcmd')).toBe(`"'\tcmd"`)
    expect(csvCell('\rcmd')).toBe(`"'\rcmd"`)
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell(null)).toBe('')
    expect(csvCell(1500)).toBe('1500')
  })

  it('unescapeFormulaGuard reverses only the guard', () => {
    expect(unescapeFormulaGuard("'=1+1")).toBe('=1+1')
    expect(unescapeFormulaGuard("'hello")).toBe("'hello")
  })

  it('round-trips through the parser', () => {
    const rows = [['- odrážka', 'a,b', 'x"y', 'r1\nr2', '=cmd']]
    const csv = toCsv(['c1', 'c2', 'c3', 'c4', 'c5'], rows)
    expect(csv.startsWith('﻿')).toBe(true)
    const back = parseCsv(csv)
    expect(back[1].map(unescapeFormulaGuard)).toEqual(rows[0])
  })
})

describe('parseXml', () => {
  it('rejects DOCTYPE / ENTITY declarations (XXE, billion laughs)', () => {
    const xxe =
      '<?xml version="1.0"?><!DOCTYPE jobs [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><jobs><job><title>&xxe;</title></job></jobs>'
    expect(fileError(() => parseXml(xxe))).toBe('doctypeNotAllowed')
    const laughs =
      '<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;">]><jobs>&lol2;</jobs>'
    expect(fileError(() => parseXml(laughs))).toBe('doctypeNotAllowed')
    expect(fileError(() => parseXml('<jobs><!ENTITY x "y"></jobs>'))).toBe('doctypeNotAllowed')
  })

  it('refuses undeclared entities instead of passing them through', () => {
    expect(fileError(() => parseXml('<jobs><job><title>&xxe;</title></job></jobs>'))).toBe(
      'unknownEntity',
    )
  })

  it('decodes predefined and numeric entities, CDATA, comments and PIs', () => {
    const root = parseXml(
      '<?xml version="1.0"?><!-- c --><jobs><job><title>A &amp; B &#381;&#x0161;</title><d><![CDATA[<p>x & y</p>]]></d></job></jobs>',
    )
    const recs = recordsFromXml(
      '<jobs><job><title>A &amp; B &#381;&#x0161;</title><d><![CDATA[<p>x & y</p>]]></d></job></jobs>',
    )
    expect(root.name).toBe('jobs')
    expect(recs[0].title).toBe('A & B Žš')
    expect(recs[0].d).toBe('<p>x & y</p>')
  })

  it('rejects malformed documents', () => {
    expect(fileError(() => parseXml('<jobs><job></jobs>'))).toBe('malformedXml')
    expect(fileError(() => parseXml('<jobs>'))).toBe('malformedXml')
    expect(fileError(() => parseXml('<a/><b/>'))).toBe('malformedXml')
    expect(fileError(() => parseXml('<a><b>'.repeat(20)))).toBe('malformedXml')
  })

  it('escapeXml escapes markup and drops illegal control chars', () => {
    expect(escapeXml(`<a href="x">'&'</a>\u0001`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&apos;&amp;&apos;&lt;/a&gt;',
    )
  })
})

describe('recordsFromXml feed shapes', () => {
  it('accepts <jobs><job>, <offers><offer> and <positions><position>', () => {
    expect(recordsFromXml('<jobs><job><title>A</title></job></jobs>')).toEqual([{ title: 'A' }])
    expect(recordsFromXml('<offers><offer><name>B</name></offer></offers>')).toEqual([
      { name: 'B' },
    ])
    // <position> is both the item and a title alias inside it.
    expect(
      recordsFromXml('<positions><position><position>C</position></position></positions>'),
    ).toEqual([{ position: 'C' }])
  })

  it('reads an id attribute, strips namespaces and keeps nested HTML markup', () => {
    const recs = recordsFromXml(
      '<g:jobs><g:job id="77"><g:title>T</g:title><description><p>Hi</p><ul><li>a</li></ul></description></g:job></g:jobs>',
    )
    expect(recs[0]).toEqual({
      id: '77',
      title: 'T',
      description: '<p>Hi</p><ul><li>a</li></ul>',
    })
  })

  it('rejects an unknown root', () => {
    expect(fileError(() => recordsFromXml('<rss><item/></rss>'))).toBe('unknownRoot')
  })
})

describe('parseImportFile', () => {
  it('enforces the 2 MB cap before parsing', () => {
    const big = new Uint8Array(IMPORT_MAX_BYTES + 1)
    expect(fileError(() => parseImportFile('a.csv', big))).toBe('tooLarge')
  })

  it('enforces the row cap for CSV and XML', () => {
    const csv = 'title\n' + 'Job\n'.repeat(IMPORT_MAX_ROWS + 1)
    expect(fileError(() => parseImportFile('a.csv', enc(csv)))).toBe('tooManyRows')
    const xml = '<jobs>' + '<job><title>J</title></job>'.repeat(IMPORT_MAX_ROWS + 1) + '</jobs>'
    expect(fileError(() => parseImportFile('a.xml', enc(xml)))).toBe('tooManyRows')
  })

  it('accepts exactly the row cap', () => {
    const csv = 'title\n' + 'Job\n'.repeat(IMPORT_MAX_ROWS)
    expect(parseImportFile('a.csv', enc(csv)).records).toHaveLength(IMPORT_MAX_ROWS)
  })

  it('detects format by extension or content and rejects unknown types', () => {
    expect(parseImportFile('feed', enc('<jobs><job><title>A</title></job></jobs>')).format).toBe(
      'xml',
    )
    expect(parseImportFile('x.csv', enc('title\nA')).format).toBe('csv')
    expect(fileError(() => parseImportFile('x.pdf', enc('%PDF-1.4')))).toBe('unsupportedFormat')
    expect(fileError(() => parseImportFile('x.csv', new Uint8Array()))).toBe('empty')
  })

  it('requires a title column in CSV', () => {
    expect(fileError(() => recordsFromCsv('foo,bar\n1,2'))).toBe('noTitleColumn')
  })

  it('falls back to Windows-1250 for non-UTF-8 files', () => {
    // "title\nŽilina" in cp1250: Ž = 0x8E
    const bytes = new Uint8Array([...enc('title\n'), 0x8e, ...enc('ilina')])
    expect(parseImportFile('a.csv', bytes).records[0].title).toBe('Žilina')
  })
})

describe('htmlToJobText', () => {
  it('converts structure to the stored text format', () => {
    const out = htmlToJobText(
      '<h2>Náplň práce</h2><p>Hľadáme <strong>kolegu</strong>.</p><ul><li>sklad</li><li><p>vozík</p></li></ul>',
    )
    expect(out).toBe('## Náplň práce\n\nHľadáme kolegu.\n\n- sklad\n- vozík')
  })

  it('drops scripts, styles, handlers and entity-encoded markup', () => {
    const out = htmlToJobText(
      '<p onclick="x()">Ahoj</p><script>alert(1)</script><style>p{}</style><img src=x onerror=alert(1)>&lt;script&gt;bad()&lt;/script&gt;',
    )
    expect(out).not.toMatch(/<|alert|onclick|onerror/)
    expect(out).toContain('Ahoj')
  })

  it('stays linear on hostile unterminated-tag input (no ReDoS)', () => {
    const start = Date.now()
    htmlToJobText('<a '.repeat(300_000))
    htmlToJobText('x' + '<b'.repeat(300_000))
    expect(Date.now() - start).toBeLessThan(3000)
  })

  it('leaves plain text (already in our format) as is', () => {
    const t = 'Úvod\n\n## Ponúkame\n- stravné\n- bonus'
    expect(htmlToJobText(t)).toBe(t)
    expect(htmlToJobText('5 < 7 & 8 > 3')).toBe('5 < 7 & 8 > 3')
  })
})
