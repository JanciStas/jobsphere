/**
 * Members-only preview of an employer career page, published or not.
 *
 * Deliberately a separate, dynamic route instead of `?preview=1` on the public page: the
 * public page is ISR-cached (revalidate 3600) and must never put session-dependent output
 * into that shared cache. Non-members (and signed-out visitors) get the normal 404.
 */

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { auth } from '@/lib/auth'
import { CareerPageView } from '@/components/career/career-page-view'
import { getCareerJobs, getCareerPagePreview } from '@/lib/career/queries'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ locale: string; slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'careerSections' })
  return { title: t('previewBanner.title'), robots: { index: false, follow: false } }
}

export default async function CareerPagePreview({ params }: Props) {
  const { locale, slug } = await params
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) notFound()

  const org = await getCareerPagePreview(slug, userId)
  if (!org) notFound()

  const jobs = await getCareerJobs(org.id)
  return <CareerPageView org={org} jobs={jobs} locale={locale} preview />
}
