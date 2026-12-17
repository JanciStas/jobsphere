/**
 * Finding 2026-11-C1 — only this org's career blobs may ever be deleted.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const { del } = vi.hoisted(() => ({ del: vi.fn() }))
vi.mock('@vercel/blob', () => ({ del }))
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))

import { deleteReplacedCareerBlobs, ownCareerBlobUrl, ownCareerBlobUrls } from '../blob-cleanup'

const HOST = 'https://store.public.blob.vercel-storage.com'

describe('ownCareerBlobUrl', () => {
  it.each([
    [`${HOST}/career/org-1/a-x1.png`, `${HOST}/career/org-1/a-x1.png`],
    [`${HOST}/career/org-1/a.png?download=1#x`, `${HOST}/career/org-1/a.png`],
  ])('accepts %s', (raw, normalized) => {
    expect(ownCareerBlobUrl(raw, 'org-1')).toBe(normalized)
  })

  it.each([
    ['another org', `${HOST}/career/org-2/a.png`],
    ['an org id prefix', `${HOST}/career/org-10/a.png`],
    ['the CMS folder', `${HOST}/cms/a.png`],
    ['the bare folder', `${HOST}/career/org-1/`],
    ['dot segments', `${HOST}/career/org-1/../org-2/a.png`],
    ['encoded dot segments', `${HOST}/career/org-1/%2e%2e/org-2/a.png`],
    ['a foreign host', 'https://evil.example.com/career/org-1/a.png'],
    ['a look-alike host', 'https://blob.vercel-storage.com.evil.io/career/org-1/a.png'],
    ['http', 'http://store.public.blob.vercel-storage.com/career/org-1/a.png'],
    ['credentials', 'https://u:p@store.public.blob.vercel-storage.com/career/org-1/a.png'],
    ['garbage', 'not a url'],
  ])('refuses %s', (_label, raw) => {
    expect(ownCareerBlobUrl(raw, 'org-1')).toBeNull()
  })

  it('refuses an org id that could escape the prefix', () => {
    expect(ownCareerBlobUrl(`${HOST}/career/a/b/c.png`, 'a/b')).toBeNull()
  })

  it('finds URLs in the cover, markdown and nested sections', () => {
    const urls = ownCareerBlobUrls(
      {
        coverImage: `${HOST}/career/org-1/cover.png`,
        about: `Text ![x](${HOST}/career/org-1/about.png) and ${HOST}/career/org-2/no.png`,
        sections: [{ type: 'team', members: [{ photo: `${HOST}/career/org-1/team.png` }] }],
      },
      'org-1',
    )
    expect([...urls].sort()).toEqual([
      `${HOST}/career/org-1/about.png`,
      `${HOST}/career/org-1/cover.png`,
      `${HOST}/career/org-1/team.png`,
    ])
  })
})

describe('deleteReplacedCareerBlobs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('deletes only what the new page no longer references', async () => {
    del.mockResolvedValue(undefined)
    const deleted = await deleteReplacedCareerBlobs(
      { coverImage: `${HOST}/career/org-1/old.png`, about: `${HOST}/career/org-1/keep.png` },
      { coverImage: `${HOST}/career/org-1/keep.png`, about: null },
      'org-1',
    )
    expect(deleted).toEqual([`${HOST}/career/org-1/old.png`])
    expect(del).toHaveBeenCalledWith([`${HOST}/career/org-1/old.png`], expect.any(Object))
  })

  it('never throws when Blob fails', async () => {
    del.mockRejectedValue(new Error('down'))
    await expect(
      deleteReplacedCareerBlobs({ coverImage: `${HOST}/career/org-1/old.png` }, null, 'org-1'),
    ).resolves.toEqual([])
  })
})
