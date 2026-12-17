/**
 * Deleting career page images that a save replaced or removed (finding 2026-11-C1).
 *
 * Only blobs this org uploaded through /api/employer/career-page/upload qualify: an https
 * Vercel Blob URL whose (normalized) path starts with `career/<orgId>/`. Another org's
 * images, CMS images (`cms/…`) and foreign URLs are never touched. Deletion is best
 * effort — it never throws and never fails the save.
 */

import { del } from '@vercel/blob'
import { logger } from '@/lib/logger'

const BLOB_HOST_SUFFIX = '.blob.vercel-storage.com'
const SAFE_ORG_ID = /^[A-Za-z0-9_-]+$/
const URL_IN_TEXT = /https:\/\/[^\s"'<>()\\]+/g

/** The normalized URL when `raw` is one of this org's career blobs, else null. */
export function ownCareerBlobUrl(raw: string, orgId: string): string | null {
  if (!SAFE_ORG_ID.test(orgId)) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || !url.hostname.endsWith(BLOB_HOST_SUFFIX)) return null
  if (url.username || url.password || url.port) return null
  let path: string
  try {
    path = decodeURIComponent(url.pathname)
  } catch {
    return null
  }
  // `new URL` already resolved `..`; a decoded one (%2e%2e) is refused outright.
  if (path.includes('..') || path.includes('\\')) return null
  if (!path.startsWith(`/career/${orgId}/`) || path.length <= `/career/${orgId}/`.length) {
    return null
  }
  return `${url.origin}${url.pathname}`
}

function collectStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 8 || value === null || value === undefined) return
  if (typeof value === 'string') {
    out.push(value)
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out, depth + 1)
  } else if (typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectStrings(item, out, depth + 1)
    }
  }
}

/** Every own career blob URL referenced anywhere in the page (cover, markdown, sections). */
export function ownCareerBlobUrls(
  page: { coverImage?: unknown; about?: unknown; sections?: unknown } | null | undefined,
  orgId: string,
): Set<string> {
  const found = new Set<string>()
  if (!page) return found
  const strings: string[] = []
  collectStrings([page.coverImage, page.about, page.sections], strings)
  for (const text of strings) {
    for (const match of text.match(URL_IN_TEXT) ?? []) {
      const own = ownCareerBlobUrl(match, orgId)
      if (own) found.add(own)
    }
  }
  return found
}

/**
 * Deletes the org's career blobs that `previous` referenced and `next` no longer does.
 * Returns the URLs it asked Blob to delete (empty on failure or when nothing changed).
 */
export async function deleteReplacedCareerBlobs(
  previous: Parameters<typeof ownCareerBlobUrls>[0],
  next: Parameters<typeof ownCareerBlobUrls>[0],
  orgId: string,
): Promise<string[]> {
  try {
    const stillUsed = ownCareerBlobUrls(next, orgId)
    const orphaned = [...ownCareerBlobUrls(previous, orgId)].filter((u) => !stillUsed.has(u))
    if (orphaned.length === 0) return []
    await del(orphaned, { token: process.env.BLOB_READ_WRITE_TOKEN })
    logger.info('Replaced career page images deleted', { orgId, count: orphaned.length })
    return orphaned
  } catch (error) {
    logger.warn('Career page image cleanup failed', { orgId, error })
    return []
  }
}
