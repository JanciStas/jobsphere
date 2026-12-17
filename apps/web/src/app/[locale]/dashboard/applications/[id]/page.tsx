import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import ApplicationDetailClient from './application-detail-client'
import { CandidateInterviewsCard } from './candidate-interviews-card'
import { auth } from '@/lib/auth'
import { getCandidateUpcomingInterviews } from '@/lib/interviews/candidate-interviews'

type Props = {
  params: Promise<{ locale: string; id: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'pageMetadata' })
  return {
    title: t('applicationDetail.title'),
    description: t('applicationDetail.description'),
  }
}

export default async function ApplicationDetailPage({ params }: Props) {
  const resolved = await params
  const session = await auth()
  const now = new Date()
  // Scoped to the signed-in candidate's OWN application (Candidate.userId) — see the helper.
  const interviews = session?.user?.id
    ? await getCandidateUpcomingInterviews(resolved.id, session.user.id, now)
    : []

  return (
    <ApplicationDetailClient
      params={resolved}
      interviewsSlot={
        interviews.length > 0 ? (
          <CandidateInterviewsCard interviews={interviews} serverNow={now.toISOString()} />
        ) : null
      }
    />
  )
}
