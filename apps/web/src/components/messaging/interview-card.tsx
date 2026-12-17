'use client'

import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { CalendarClock, CheckCircle2, Clock, Loader2, MapPin, Phone, Video } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { InterviewDto } from '@/lib/messaging/service'
import type { InterviewResponseAction } from '@/lib/messaging/constants'
import { linkifySegments } from '@/lib/messaging/constants'

const TIME_ZONE = 'Europe/Bratislava'

function TypeIcon({ type }: { type: string }) {
  if (type === 'VIDEO') return <Video className="h-4 w-4" aria-hidden="true" />
  if (type === 'PHONE') return <Phone className="h-4 w-4" aria-hidden="true" />
  return <MapPin className="h-4 w-4" aria-hidden="true" />
}

/** Only http(s) meeting links are rendered as links. */
function safeHttpUrl(url: string | null): string | null {
  if (!url) return null
  const first = linkifySegments(url.trim())[0]
  return first?.type === 'link' && first.value === url.trim() ? first.value : null
}

export function InterviewCard({
  interview,
  canRespond,
  onRespond,
}: {
  interview: InterviewDto | undefined
  /** Candidate side: show Confirm / Ask for another time. */
  canRespond: boolean
  onRespond: (action: InterviewResponseAction, note?: string) => Promise<boolean>
}) {
  const t = useTranslations('chat.interview')
  const format = useFormatter()
  const [mode, setMode] = useState<'idle' | 'reschedule'>('idle')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  if (!interview) {
    return (
      <div className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">
        {t('title')}
      </div>
    )
  }

  const scheduledAt = new Date(interview.scheduledAt)
  const link = safeHttpUrl(interview.meetingUrl)
  const typeKey = (['VIDEO', 'ONSITE', 'PHONE'] as const).find((k) => k === interview.type)
  const open = interview.status === 'SCHEDULED' && !interview.response

  const submit = async (action: InterviewResponseAction) => {
    setBusy(true)
    const ok = await onRespond(
      action,
      action === 'RESCHEDULE' ? note.trim() || undefined : undefined,
    )
    setBusy(false)
    if (ok) {
      setMode('idle')
      setNote('')
    }
  }

  return (
    <div className="w-full max-w-md rounded-lg border bg-card p-4 text-card-foreground shadow-sm">
      <div className="flex items-center gap-2 font-semibold">
        <CalendarClock className="h-5 w-5 text-primary" aria-hidden="true" />
        {t('title')}
      </div>
      <div className="mt-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span>
            {format.dateTime(scheduledAt, {
              weekday: 'short',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              timeZone: TIME_ZONE,
            })}
            {interview.durationMin ? ` · ${t('duration', { minutes: interview.durationMin })}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <TypeIcon type={interview.type} />
          <span>{typeKey ? t(`type.${typeKey}`) : interview.type}</span>
        </div>
        {interview.location && (
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span className="break-words">{interview.location}</span>
          </div>
        )}
        {link && (
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span>
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="text-primary underline underline-offset-2"
              >
                {t('join')}
              </a>
            </span>
          </div>
        )}
      </div>

      {interview.status === 'CANCELED' && (
        <p className="mt-3 text-sm font-medium text-destructive">{t('canceled')}</p>
      )}
      {interview.status === 'DONE' && (
        <p className="mt-3 text-sm text-muted-foreground">{t('done')}</p>
      )}
      {interview.response && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-medium">
          <CheckCircle2
            className={
              interview.response.action === 'CONFIRM'
                ? 'h-4 w-4 text-green-600'
                : 'h-4 w-4 text-amber-600'
            }
            aria-hidden="true"
          />
          {interview.response.action === 'CONFIRM' ? t('confirmed') : t('rescheduleRequested')}
        </p>
      )}
      {open && !canRespond && <p className="mt-3 text-sm text-muted-foreground">{t('awaiting')}</p>}

      {open && canRespond && mode === 'idle' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => submit('CONFIRM')} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {t('confirm')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMode('reschedule')} disabled={busy}>
            {t('reschedule')}
          </Button>
        </div>
      )}
      {open && canRespond && mode === 'reschedule' && (
        <div className="mt-4 space-y-2">
          <label className="sr-only" htmlFor={`note-${interview.id}`}>
            {t('noteLabel')}
          </label>
          <Textarea
            id={`note-${interview.id}`}
            value={note}
            maxLength={1000}
            rows={2}
            placeholder={t('notePlaceholder')}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => submit('RESCHEDULE')} disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('submit')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode('idle')} disabled={busy}>
              {t('cancel')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
