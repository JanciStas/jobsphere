import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { getActiveMemberScope } from '@/lib/auth/member-scope'
import NewJobClient from './new-job-client'

type Props = {
  params: { locale: string }
}

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string }
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'pageMetadata' })
  return {
    title: t('newJob.title'),
    description: t('newJob.description'),
  }
}

export default async function NewJobPage({ params }: Props) {
  // A regional recruiter may only post into their own regions (POST /api/jobs
  // enforces it); the form offers just those.
  const session = await auth()
  const scope = session?.user?.id
    ? await getActiveMemberScope(session.user.id, session.user.activeOrgId)
    : null
  return <NewJobClient params={await params} allowedRegions={scope?.regions ?? []} />
}
