'use client'

import { useTranslations } from 'next-intl'
import { CalendarClock } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  InterviewActions,
  type InterviewActionsData,
} from '@/components/interviews/interview-actions'

/** "Pohovor" card on the candidate's application detail (candidate variant: no edit, no notes). */
export function CandidateInterviewsCard({
  interviews,
  serverNow,
}: {
  interviews: InterviewActionsData[]
  serverNow: string
}) {
  const t = useTranslations('interviewActions.candidateCard')
  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-primary" aria-hidden="true" />
          {t('title')}
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {interviews.map((interview) => (
          <div key={interview.id} className="rounded-lg border p-4">
            <InterviewActions variant="candidate" interview={interview} serverNow={serverNow} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
