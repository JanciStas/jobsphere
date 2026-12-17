/**
 * Minimal, safe XML reader for flat job feeds, plus XML escaping for export.
 *
 * Why not a library: `@xmldom/xmldom` is only a `resolutions` pin in the root
 * package.json, not a dependency of apps/web, so it is not guaranteed to resolve.
 * The accepted shape is tiny (root → items → scalar fields), so a purpose-built reader
 * is smaller than the attack surface of a general one:
 *
 *  - Any `<!DOCTYPE …>` / `<!ENTITY …>` (or other `<!` declaration) is rejected, so
 *    there is no DTD, no external entity (XXE) and no entity expansion (billion laughs).
 *  - Only the five predefined entities and numeric character references are decoded;
 *    any other `&name;` is an error rather than being silently passed through.
 *  - Nesting depth and element count are capped.
 *  - Processing instructions and comments are skipped; namespaces are reduced to the
 *    local name (`g:title` → `title`).
 */

import { ImportFileError } from './errors'

const MAX_DEPTH = 12
const MAX_ELEMENTS = 200_000

export interface XmlElement {
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
}
export type XmlNode = XmlElement | { text: string; cdata: boolean }

const NAME_RE = /^[A-Za-z_][\w.:-]*/
const ATTR_RE = /([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g

function localName(qName: string): string {
  const i = qName.indexOf(':')
  return (i >= 0 ? qName.slice(i + 1) : qName).toLowerCase()
}

const PREDEFINED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
}

/** Decodes the predefined entities and `&#NN;`/`&#xHH;`. Unknown entities throw. */
export function decodeXmlEntities(text: string): string {
  return text.replace(/&([^;\s&]{1,12});/g, (_m, ent: string) => {
    if (ent[0] === '#') {
      const code =
        ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10)
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
        throw new ImportFileError('malformedXml')
      }
      return String.fromCodePoint(code)
    }
    const v = PREDEFINED[ent]
    if (v === undefined) throw new ImportFileError('unknownEntity')
    return v
  })
}

/** Parses an XML document and returns its root element. */
export function parseXml(input: string): XmlElement {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const stack: XmlElement[] = []
  let root: XmlElement | null = null
  let elements = 0
  let i = 0

  const appendText = (t: string, cdata: boolean) => {
    const parent = stack[stack.length - 1]
    if (!parent) {
      if (t.trim()) throw new ImportFileError('malformedXml')
      return
    }
    parent.children.push({ text: cdata ? t : decodeXmlEntities(t), cdata })
  }

  while (i < text.length) {
    const lt = text.indexOf('<', i)
    if (lt === -1) {
      appendText(text.slice(i), false)
      break
    }
    if (lt > i) appendText(text.slice(i, lt), false)

    if (text.startsWith('<?', lt)) {
      const end = text.indexOf('?>', lt + 2)
      if (end === -1) throw new ImportFileError('malformedXml')
      i = end + 2
      continue
    }
    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt + 4)
      if (end === -1) throw new ImportFileError('malformedXml')
      i = end + 3
      continue
    }
    if (text.startsWith('<![CDATA[', lt)) {
      const end = text.indexOf(']]>', lt + 9)
      if (end === -1) throw new ImportFileError('malformedXml')
      appendText(text.slice(lt + 9, end), true)
      i = end + 3
      continue
    }
    if (text.startsWith('<!', lt)) {
      // DOCTYPE, ENTITY, ELEMENT, ATTLIST … — never processed, always refused.
      throw new ImportFileError('doctypeNotAllowed')
    }

    const gt = text.indexOf('>', lt + 1)
    if (gt === -1) throw new ImportFileError('malformedXml')
    const tag = text.slice(lt + 1, gt)

    if (tag.startsWith('/')) {
      const name = tag.slice(1).trim()
      const open = stack.pop()
      if (!open || localName(name) !== open.name) throw new ImportFileError('malformedXml')
      i = gt + 1
      continue
    }

    const selfClosing = tag.endsWith('/')
    const body = selfClosing ? tag.slice(0, -1) : tag
    const nameMatch = NAME_RE.exec(body)
    if (!nameMatch) throw new ImportFileError('malformedXml')
    const attrs: Record<string, string> = {}
    const rest = body.slice(nameMatch[0].length)
    for (const m of rest.matchAll(ATTR_RE)) {
      attrs[localName(m[1])] = decodeXmlEntities(m[3] ?? m[4] ?? '')
    }

    const el: XmlElement = { name: localName(nameMatch[0]), attrs, children: [] }
    if (++elements > MAX_ELEMENTS) throw new ImportFileError('tooManyRows')
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(el)
    else if (root)
      throw new ImportFileError('malformedXml') // second root element
    else root = el

    if (!selfClosing) {
      stack.push(el)
      if (stack.length > MAX_DEPTH) throw new ImportFileError('malformedXml')
    }
    i = gt + 1
  }

  if (!root || stack.length > 0) throw new ImportFileError('malformedXml')
  return root
}

export function isElement(n: XmlNode): n is XmlElement {
  return 'name' in n
}

/**
 * Inner content of a field element as a string. Nested elements (an unescaped HTML
 * description such as `<description><p>Hi</p></description>`) are re-serialised as
 * bare tags so the HTML → text converter can keep the structure.
 */
export function innerContent(el: XmlElement): string {
  return el.children
    .map((c) => (isElement(c) ? `<${c.name}>${innerContent(c)}</${c.name}>` : c.text))
    .join('')
}

export function escapeXml(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  return (
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      // Control characters other than tab/CR/LF are not allowed in XML 1.0 at all.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  )
}
