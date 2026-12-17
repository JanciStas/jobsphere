import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { CareerPageView } from '@/components/career/career-page-view'
import { getCareerJobs, getPublicCareerPage } from '@/lib/career/queries'
import { careerPagePath, isHttpsUrl } from '@/lib/career/media'
import { CMS_LOCALES } from '@/lib/cms/constants'

export const revalidate = 3600

type Props = { params: Promise<{ locale: string; slug: string }> }

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://jobsphere.eu'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params
  const t = await getTranslations({ locale, namespace: 'careerPage' })
  const org = await getPublicCareerPage(slug)
  // The page streams behind loading.tsx, so notFound() keeps HTTP 200 — keep it out of indexes.
  if (!org) return { title: t('notFoundTitle'), robots: { index: false, follow: false } }

  const page = org.careerPage
  const title = t('metaTitle', { company: org.name })
  const description =
    page.subheadline || page.headline || t('metaDescription', { company: org.name })
  const path = careerPagePath(locale, org.slug)
  const image = isHttpsUrl(page.coverImage)
    ? page.coverImage
    : isHttpsUrl(org.logo)
      ? org.logo
      : null

  return {
    title,
    description,
    openGraph: {
      title: `${title} | JobSphere`,
      description,
      type: 'website',
      url: path,
      ...(image ? { images: [image] } : {}),
    },
    alternates: {
      canonical: `${APP_URL}${path}`,
      languages: Object.fromEntries(
        CMS_LOCALES.map((l) => [l, `${APP_URL}${careerPagePath(l, org.slug)}`]),
      ),
    },
  }
}

export default async function CareerPage({ params }: Props) {
  const { locale, slug } = await params
  const org = await getPublicCareerPage(slug)
  if (!org) notFound()

  const jobs = await getCareerJobs(org.id)
  return <CareerPageView org={org} jobs={jobs} locale={locale} />
}
