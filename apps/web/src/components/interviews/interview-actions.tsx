'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import {
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  UserRound,
  Video,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  getInterviewPhase,
  interviewEnd,
  mapsSearchUrl,
  safeMeetingUrl,
  startsIn,
  telHref,
} from '@/lib/interviews/phase'
import { MeetingLinkDialog } from './meeting-link-dialog'

/** Interviews are shown in the audience's zone, independent of server/browser zone. */
const TIME_ZONE = 'Europe/Bratislava'
/** Re-evaluate the phase (join highlight, "starts in") while the page stays open. */
const TICK_MS = 30_000
const KNOWN_TYPES = ['VIDEO', 'ONSITE', 'PHONE'] as const
const KNOWN_STATUSES = ['SCHEDULED', 'DONE', 'CANCELED'] as const

/** Serializable subset of `Interview` — never pass notes / invitedUserIds to the candidate. */
export interface InterviewActionsData {
  id: string
  applicationId: string
  type: string
  status: string
  /** ISO string */
  scheduledAt: string
  durationMin: number | null
  location: string | null
  meetingUrl: string | null
}

interface InterviewActionsProps {
  interview: InterviewActionsData
  variant: 'employer' | 'candidate'
  /** Server render time (ISO) so the first client render matches the server markup. */
  serverNow: string
  /** Employer: candidate's phone for PHONE interviews. */
  candidatePhone?: string | null
  /** Employer: link to the applicant detail (omit when already on it). */
  applicantHref?: string
  className?: string
}

function TypeIcon({ type, className }: { type: string; className?: string }) {
  if (type === 'VIDEO') return <Video className={className} aria-hidden="true" />
  if (type === 'PHONE') return <Phone className={className} aria-hidden="true" />
  return <MapPin className={className} aria-hidden="true" />
}

export function InterviewActions({
  interview,
  variant,
  serverNow,
  candidatePhone,
  applicantHref,
  className,
}: InterviewActionsProps) {
  const t = useTranslations('interviewActions')
  const format = useFormatter()
  const [now, setNow] = useState(() => new Date(serverNow).getTime())

  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  const start = new Date(interview.scheduledAt)
  const end = interviewEnd(start, interview.durationMin)
  const phase = getInterviewPhase(now, start, interview.durationMin)
  const until = startsIn(now, start)

  const isCanceled = interview.status === 'CANCELED'
  const isOver = phase === 'ended' || interview.status === 'DONE'
  const isActive = !isCanceled && !isOver
  const highlightJoin = phase === 'soon' || phase === 'live'

  const meetingUrl = safeMeetingUrl(interview.meetingUrl)
  const mapsUrl = mapsSearchUrl(interview.location)
  const phoneHref = variant === 'employer' ? telHref(candidatePhone) : null

  const dateLabel = format.dateTime(start, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TIME_ZONE,
  })
  const timeOpts = { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE } as const
  const timeRange = `${format.dateTime(start, timeOpts)} – ${format.dateTime(end, timeOpts)}`

  // Unknown enum values fall through to the raw value.
  const statusLabel = (KNOWN_STATUSES as readonly string[]).includes(interview.status)
    ? t(`status.${interview.status as (typeof KNOWN_STATUSES)[number]}`)
    : interview.status
  const typeLabel = (KNOWN_TYPES as readonly string[]).includes(interview.type)
    ? t(`type.${interview.type as (typeof KNOWN_TYPES)[number]}`)
    : interview.type

  return (
    <div className={cn('space-y-3', className)}>
      {/* Type, status, phase */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <TypeIcon type={interview.type} className="h-4 w-4" />
        </span>
        <Badge variant="outline">{typeLabel}</Badge>
        <Badge variant={isCanceled ? 'destructive' : 'secondary'}>{statusLabel}</Badge>
        {!isCanceled && phase === 'live' && interview.status !== 'DONE' && (
          <Badge className="bg-green-600 text-white hover:bg-green-600">{t('phase.live')}</Badge>
        )}
        {!isCanceled && phase === 'ended' && interview.status === 'SCHEDULED' && (
          <Badge variant="outline" className="text-muted-foreground">
            {t('phase.ended')}
          </Badge>
        )}
      </div>

      {/* When */}
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="inline-block font-medium first-letter:uppercase">{dateLabel}</span>
        <span className="text-muted-foreground">{timeRange}</span>
        {isActive && until && (
          <span className={cn('text-xs', highlightJoin ? 'text-primary' : 'text-muted-foreground')}>
            · {t(`startsIn.${until.unit}`, { count: until.value })}
          </span>
        )}
      </p>

      {/* Where (on-site) */}
      {interview.type === 'ONSITE' && interview.location && (
        <p className="flex items-start gap-2 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="break-words">{interview.location}</span>
        </p>
      )}

      {/* Missing video link */}
      {isActive && interview.type === 'VIDEO' && !meetingUrl && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {variant === 'employer' ? t('missingMeetingUrl') : t('missingMeetingUrlCandidate')}
          </span>
          {variant === 'employer' && (
            <MeetingLinkDialog applicationId={interview.applicationId} interviewId={interview.id} />
          )}
        </div>
      )}

      {/* Phone hints */}
      {isActive && interview.type === 'PHONE' && variant === 'candidate' && (
        <p className="text-sm text-muted-foreground">{t('phoneCandidateHint')}</p>
      )}
      {isActive && interview.type === 'PHONE' && variant === 'employer' && !phoneHref && (
        <p className="text-sm text-muted-foreground">{t('phoneUnknown')}</p>
      )}

      {/* Actions */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {isActive && interview.type === 'VIDEO' && meetingUrl && (
          <Button asChild size="sm" variant={highlightJoin ? 'default' : 'outline'}>
            <a href={meetingUrl} target="_blank" rel="noopener noreferrer">
              <Video className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('join')}
              <ExternalLink className="ml-2 h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            </a>
          </Button>
        )}

        {isActive && interview.type === 'ONSITE' && mapsUrl && (
          <Button asChild size="sm" variant={highlightJoin ? 'default' : 'outline'}>
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
              <Navigation className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('navigate')}
            </a>
          </Button>
        )}

        {isActive && interview.type === 'PHONE' && phoneHref && (
          <Button asChild size="sm" variant={highlightJoin ? 'default' : 'outline'}>
            <a href={phoneHref}>
              <Phone className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('call')}
            </a>
          </Button>
        )}

        {isActive && (
          <Button asChild size="sm" variant="ghost">
            <a href={`/api/interviews/${encodeURIComponent(interview.id)}/ics`} download>
              <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('addToCalendar')}
            </a>
          </Button>
        )}

        {variant === 'employer' && applicantHref && (
          <Button asChild size="sm" variant="ghost">
            <Link href={applicantHref}>
              <UserRound className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('applicantDetail')}
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}
