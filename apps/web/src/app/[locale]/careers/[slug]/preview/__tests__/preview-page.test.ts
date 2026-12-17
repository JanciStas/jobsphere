/**
 * Career page preview: only signed-in members of the org get a page (published or not);
 * everyone else gets the normal 404, and the preview is never indexable.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock('@/lib/auth', () => ({ auth }))

const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next/navigation', () => ({ notFound }))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async () => (key: string) => key),
}))

const { getCareerPagePreview, getCareerJobs } = vi.hoisted(() => ({
  getCareerPagePreview: vi.fn(),
  getCareerJobs: vi.fn(),
}))
vi.mock('@/lib/career/queries', () => ({ getCareerPagePreview, getCareerJobs }))
vi.mock('@/components/career/career-page-view', () => ({ CareerPageView: () => null }))

import CareerPagePreview, { dynamic, generateMetadata } from '../page'

const params = Promise.resolve({ locale: 'sk', slug: 'acme' })
const ORG = { id: 'org-1', name: 'Acme', slug: 'acme', careerPage: { published: false } }

beforeEach(() => {
  vi.clearAllMocks()
  getCareerJobs.mockResolvedValue([])
})

describe('/[locale]/careers/[slug]/preview', () => {
  it('is dynamic (never ISR-cached) and noindex', async () => {
    expect(dynamic).toBe('force-dynamic')
    const meta = await generateMetadata({ params })
    expect(meta.robots).toEqual({ index: false, follow: false })
  })

  it('404 for a signed-out visitor without touching the DB', async () => {
    auth.mockResolvedValue(null)
    await expect(CareerPagePreview({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getCareerPagePreview).not.toHaveBeenCalled()
  })

  it('404 for a signed-in non-member', async () => {
    auth.mockResolvedValue({ user: { id: 'stranger' } })
    getCareerPagePreview.mockResolvedValue(null)
    await expect(CareerPagePreview({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getCareerPagePreview).toHaveBeenCalledWith('acme', 'stranger')
    expect(getCareerJobs).not.toHaveBeenCalled()
  })

  it('renders the (unpublished) page in preview mode for a member', async () => {
    auth.mockResolvedValue({ user: { id: 'member' } })
    getCareerPagePreview.mockResolvedValue(ORG)
    const element = (await CareerPagePreview({ params })) as any
    expect(getCareerPagePreview).toHaveBeenCalledWith('acme', 'member')
    expect(element.props).toMatchObject({ org: ORG, locale: 'sk', preview: true })
  })
})
