import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getMemberScope, canManageJob } from '@/lib/auth/member-scope'
import EditJobClient from './edit-job-client'

type Props = {
  params: { locale: string; id: string }
}

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string }
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'pageMetadata' })
  return {
    title: t('editJob.title'),
    description: t('editJob.description'),
  }
}

export default async function EditJobPage({ params }: Props) {
  const { locale, id } = await params
  const session = await auth()
  if (!session?.user?.id) {
    redirect(`/${locale}/login`)
  }

  // 2026-11-A1: only a member who may manage this job (role + region) gets the form;
  // everyone else sees 404, exactly like PUT /api/jobs/[id] answers them.
  const job = await prisma.job.findFirst({
    where: { id },
    select: { id: true, orgId: true, region: true },
  })
  const scope = job ? await getMemberScope(session.user.id, job.orgId) : null
  if (!job || !scope || !canManageJob(scope, job)) {
    notFound()
  }

  return <EditJobClient params={{ locale, id }} allowedRegions={scope.regions} />
}
