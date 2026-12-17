import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { MessagesApp } from '@/components/messaging/messages-app'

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

/** Candidate messages (auth is enforced by the dashboard layout). */
export default async function CandidateMessagesPage({ params, searchParams }: Props) {
  const { locale } = await params
  const { c } = await searchParams
  const t = await getTranslations({ locale, namespace: 'chat' })
  return (
    <div className="space-y-4">
      <div>
        <h1>{t('title')}</h1>
        <p className="mt-1 text-muted-foreground">{t('description')}</p>
      </div>
      <MessagesApp portal="candidate" initialConversationId={typeof c === 'string' ? c : null} />
    </div>
  )
}
