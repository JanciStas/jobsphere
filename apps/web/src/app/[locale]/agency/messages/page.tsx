import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { MessagesApp } from '@/components/messaging/messages-app'
import { requireAgency } from '../_lib/agency-context'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ c?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'chat' })
  return { title: t('title'), robots: { index: false } }
}

export default async function AgencyMessagesPage({ params, searchParams }: Props) {
  const { locale } = await params
  await requireAgency(locale)
  const { c } = await searchParams
  const t = await getTranslations({ locale, namespace: 'chat' })
  return (
    <div className="space-y-4">
      <div>
        <h1>{t('title')}</h1>
        <p className="mt-1 text-muted-foreground">{t('description')}</p>
      </div>
      <MessagesApp portal="agency" initialConversationId={typeof c === 'string' ? c : null} />
    </div>
  )
}
