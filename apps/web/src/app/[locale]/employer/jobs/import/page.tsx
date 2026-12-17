import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import JobImportClient from './job-import-client'

type Props = {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'jobImport' })
  return { title: t('metaTitle'), robots: { index: false } }
}

export default async function JobImportPage({ params }: Props) {
  const { locale } = await params
  return <JobImportClient locale={locale} />
}
