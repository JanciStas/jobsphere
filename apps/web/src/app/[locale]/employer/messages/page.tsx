import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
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

/** Employer messages (auth + org membership are enforced by the employer layout). */
export default async function EmployerMessagesPage({ params, searchParams }: Props) {
  const { locale } = await params
  const { c } = await searchParams
  const t = await getTranslations({ locale, namespace: 'chat' })
  const tBack = await getTranslations({ locale, namespace: 'employer.calendar' })
  return (
    <div className="container mx-auto space-y-4 px-4 py-8">
      <Button variant="ghost" asChild className="-ml-2">
        <Link href={`/${locale}/employer`}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {tBack('backToDashboard')}
        </Link>
      </Button>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
        <p className="mt-1 text-muted-foreground">{t('description')}</p>
      </div>
      <MessagesApp portal="employer" initialConversationId={typeof c === 'string' ? c : null} />
    </div>
  )
}
