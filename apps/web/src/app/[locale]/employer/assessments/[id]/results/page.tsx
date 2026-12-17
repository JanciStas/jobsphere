import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import { ResultsList } from '@/components/assessments/ResultsList'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string }
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'pageMetadata' })
  return {
    title: t('employerAssessmentResults.title'),
    description: t('employerAssessmentResults.description'),
  }
}

export default async function AssessmentResultsPage({
  params,
}: {
  params: { id: string; locale: string }
}) {
  const session = await auth()
  const t = await getTranslations({ locale: params.locale, namespace: 'assessmentResults' })

  if (!session?.user?.id) {
    redirect(`/${params.locale}/login`)
  }

  // Get assessment with organization check
  const assessment = await prisma.assessment.findUnique({
    where: { id: params.id },
    include: {
      sections: {
        include: {
          questions: true,
        },
      },
    },
  })

  if (!assessment) {
    return (
      <div className="container mx-auto py-10">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{t('page.notFound')}</AlertDescription>
        </Alert>
      </div>
    )
  }

  // Verify user has access to this organization
  const membership = await prisma.userOrgRole.findFirst({
    where: {
      userId: session.user.id,
      orgId: assessment.orgId,
    },
  })

  if (!membership) {
    return (
      <div className="container mx-auto py-10">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{t('page.noPermission')}</AlertDescription>
        </Alert>
      </div>
    )
  }

  // Fetch all attempts for this assessment
  const attempts = await prisma.attempt.findMany({
    where: {
      invite: {
        assessmentId: params.id,
      },
    },
    include: {
      candidate: {
        include: {
          contacts: {
            where: { isPrimary: true },
          },
        },
      },
    },
    orderBy: { submittedAt: 'desc' },
  })

  return (
    <div className="container mx-auto py-10">
      {/* Header */}
      <div className="mb-8">
        <Link href={`/${params.locale}/employer/assessments`}>
          <Button variant="ghost" size="sm" className="mb-4">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('page.back')}
          </Button>
        </Link>
        <h1 className="mb-2 text-3xl font-bold">{assessment.name}</h1>
        <p className="text-muted-foreground">
          {assessment.description || t('page.defaultDescription')}
        </p>
        <div className="mt-4 flex gap-4 text-sm text-muted-foreground">
          <span>{t('page.duration', { minutes: assessment.durationMin })}</span>
          <span>•</span>
          <span>{t('page.passingScore', { score: assessment.passingScore ?? 0 })}</span>
          <span>•</span>
          <span>{t('page.sections', { count: assessment.sections.length })}</span>
          <span>•</span>
          <span>
            {t('page.questions', {
              count: assessment.sections.reduce((acc, s) => acc + s.questions.length, 0),
            })}
          </span>
        </div>
      </div>

      {/* Results */}
      <ResultsList
        attempts={attempts.map((attempt) => ({
          ...attempt,
          submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt) : null,
        }))}
        passingScore={assessment.passingScore || 0}
      />
    </div>
  )
}
