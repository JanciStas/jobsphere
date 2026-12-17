/**
 * Converts a job description (HTML from another portal's export, or plain text) to the
 * format JobSphere stores in `Job.description`: plain text where paragraphs are split
 * by a blank line, `## ` starts a heading and `- ` starts a list item. That is exactly
 * what the public job page's renderDescription() understands, and it is always
 * rendered as React text — never as HTML.
 *
 * HTML first goes through the app's existing sanitizer (lib/sanitize.ts sanitizeHtml),
 * which drops scripts, styles, event handlers and unknown tags; only the whitelisted
 * structural tags it leaves are then mapped to the text format.
 */

import { sanitizeHtml } from '@/lib/sanitize'

// Both patterns are linear on hostile input (`<a <a <a …` without `>`): no unbounded
// run that can rescan the rest of a 2 MB field from every `<`.
const LOOKS_LIKE_HTML = /<\/?[a-z][a-z0-9]*[\s/>]/i

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  euro: '€',
  bull: '•',
}

export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, ent: string) => {
    if (ent[0] === '#') {
      const code =
        ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    }
    return NAMED[ent.toLowerCase()] ?? m
  })
}

/** Whitespace-normalises plain text while keeping paragraph breaks. */
function tidy(text: string): string {
  return (
    text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      // [^\S\n] = any horizontal whitespace, NBSP included.
      .map((l) => l.replace(/[^\S\n]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
}

/** Removes anything still shaped like a tag. Used on single-line fields too. */
export function stripTags(text: string): string {
  return text.replace(/<\/?[a-z!][^<>]*>/gi, '')
}

export function htmlToJobText(input: string | null | undefined): string {
  if (!input) return ''
  if (!LOOKS_LIKE_HTML.test(input)) return tidy(stripTags(decodeHtmlEntities(input)))

  const safe = sanitizeHtml(input) ?? ''
  const text = safe
    // Source line breaks inside HTML are not meaningful. Collapse horizontal whitespace
    // first: `\s*\n\s*` backtracks quadratically on long runs of spaces (ReDoS).
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[\n ]*/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h[1-6][^>]*>/gi, '\n\n## ')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '')
    .replace(/<\/?(ul|ol)[^>]*>/gi, '\n\n')
    .replace(/<\/?(p|blockquote|pre|table|thead|tbody)[^>]*>/gi, '\n\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' ')

  // Decoding can surface entity-encoded markup (`&lt;script&gt;`); strip it once more.
  const decoded = stripTags(decodeHtmlEntities(stripTags(text)))
  return (
    tidy(decoded)
      // `<li><p>x</p></li>` leaves the bullet on its own line — pull the text back up.
      .replace(/^-\n+/gm, '- ')
      // Empty headings (`<h2></h2>`).
      .replace(/^##$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
}

/** Single-line field (title, city …): no markup, collapsed whitespace. */
export function toPlainLine(input: string | null | undefined): string {
  if (!input) return ''
  return decodeHtmlEntities(stripTags(input)).replace(/\s+/g, ' ').trim()
}
