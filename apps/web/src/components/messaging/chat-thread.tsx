'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { AlertCircle, ArrowLeft, CalendarPlus, Loader2, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { InterviewScheduleDialog } from '@/components/employer/interview-schedule-dialog'
import {
  MESSAGE_MAX_LENGTH,
  parseSystemPayload,
  type InterviewResponseAction,
} from '@/lib/messaging/constants'
import type { InterviewDto, MessageDto } from '@/lib/messaging/service'
import { cn } from '@/lib/utils'
import { InterviewCard } from './interview-card'
import { LinkifiedText } from './linkified-text'
import { notifyUnreadChanged } from './use-unread-messages'
import { useVisiblePolling } from './use-visible-polling'

const TIME_ZONE = 'Europe/Bratislava'
const POLL_MS = 10_000

type UiMessage = MessageDto & { status?: 'sending' | 'failed' }

export interface ThreadHeader {
  id: string
  applicationId: string
  title: string
  jobTitle: string
  side: 'candidate' | 'org'
}

function mergeMessages(current: UiMessage[], incoming: UiMessage[]): UiMessage[] {
  const known = new Set(current.map((m) => m.id))
  const added = incoming.filter((m) => !known.has(m.id))
  if (added.length === 0) return current
  const confirmed = current.filter((m) => !m.status)
  const pending = current.filter((m) => m.status)
  return [...confirmed, ...added]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .concat(pending)
}

export function ChatThread({
  header,
  onBack,
  onActivity,
}: {
  header: ThreadHeader
  /** Mobile: back to the conversation list. */
  onBack: () => void
  /** Something changed (sent / read) — the list should refresh. */
  onActivity: () => void
}) {
  const t = useTranslations('chat')
  const format = useFormatter()
  const conversationId = header.id

  const [messages, setMessages] = useState<UiMessage[]>([])
  const [interviews, setInterviews] = useState<Record<string, InterviewDto>>({})
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [scheduleOpen, setScheduleOpen] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const preserveFrom = useRef<number | null>(null)
  const tempCounter = useRef(0)

  const addInterviews = useCallback((list: InterviewDto[] | undefined) => {
    if (!list?.length) return
    setInterviews((prev) => {
      const next = { ...prev }
      for (const i of list) next[i.id] = i
      return next
    })
  }, [])

  // Callbacks from the parent and the translator must not restart the initial load.
  const onActivityRef = useRef(onActivity)
  const loadFailedText = useRef(t('loadFailed'))
  useEffect(() => {
    onActivityRef.current = onActivity
    loadFailedText.current = t('loadFailed')
  })

  const markRead = useCallback(async () => {
    try {
      await fetch(`/api/conversations/${conversationId}/read`, { method: 'POST' })
      notifyUnreadChanged()
      onActivityRef.current()
    } catch {
      // next poll retries
    }
  }, [conversationId])

  // Initial load whenever the conversation changes.
  useEffect(() => {
    let cancelled = false
    setMessages([])
    setInterviews({})
    setNextCursor(null)
    setError(null)
    setLoading(true)
    stickToBottom.current = true
    ;(async () => {
      try {
        const res = await fetch(`/api/conversations/${conversationId}/messages`, {
          cache: 'no-store',
        })
        if (!res.ok) throw new Error(String(res.status))
        const data = await res.json()
        if (cancelled) return
        setMessages(data.messages ?? [])
        setNextCursor(data.nextCursor ?? null)
        addInterviews(data.interviews)
        markRead()
      } catch {
        if (!cancelled) setError(loadFailedText.current)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [conversationId, addInterviews, markRead])

  const lastConfirmedAt = messages.filter((m) => !m.status).at(-1)?.createdAt

  const poll = useCallback(async () => {
    if (loading) return
    try {
      const qs = lastConfirmedAt ? `?after=${encodeURIComponent(lastConfirmedAt)}` : ''
      const res = await fetch(`/api/conversations/${conversationId}/messages${qs}`, {
        cache: 'no-store',
      })
      if (!res.ok) return
      const data = await res.json()
      const incoming: UiMessage[] = data.messages ?? []
      addInterviews(data.interviews)
      if (incoming.length > 0) {
        setMessages((prev) => mergeMessages(prev, incoming))
        if (incoming.some((m) => !m.mine)) markRead()
      }
    } catch {
      // ignore, next tick
    }
  }, [conversationId, lastConfirmedAt, loading, addInterviews, markRead])

  useVisiblePolling(poll, POLL_MS)

  // Scrolling: keep the bottom in view for new messages, keep position when prepending.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (preserveFrom.current !== null) {
      el.scrollTop = el.scrollHeight - preserveFrom.current
      preserveFrom.current = null
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const loadOlder = async () => {
    if (!nextCursor || loadingOlder) return
    setLoadingOlder(true)
    try {
      const res = await fetch(
        `/api/conversations/${conversationId}/messages?before=${encodeURIComponent(nextCursor)}`,
        { cache: 'no-store' },
      )
      if (!res.ok) throw new Error()
      const data = await res.json()
      const el = scrollRef.current
      preserveFrom.current = el ? el.scrollHeight - el.scrollTop : null
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id))
        return [...(data.messages as UiMessage[]).filter((m) => !known.has(m.id)), ...prev]
      })
      setNextCursor(data.nextCursor ?? null)
      addInterviews(data.interviews)
    } catch {
      toast.error(t('loadFailed'))
    } finally {
      setLoadingOlder(false)
    }
  }

  const deliver = async (tempId: string, body: string) => {
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body }),
      })
      if (!res.ok) {
        if (res.status === 429) toast.error(t('rateLimited'))
        throw new Error(String(res.status))
      }
      const data = (await res.json()) as { message: MessageDto }
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== tempId)
        return mergeMessages(rest, [data.message])
      })
      onActivity()
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' as const } : m)),
      )
    }
  }

  const send = () => {
    const body = draft.trim()
    if (!body) return
    if (body.length > MESSAGE_MAX_LENGTH) {
      toast.error(t('tooLong', { max: MESSAGE_MAX_LENGTH }))
      return
    }
    tempCounter.current += 1
    const tempId = `tmp-${tempCounter.current}`
    const optimistic: UiMessage = {
      id: tempId,
      body,
      kind: 'TEXT',
      interviewId: null,
      createdAt: new Date().toISOString(),
      mine: true,
      senderName: null,
      senderSide: header.side,
      status: 'sending',
    }
    stickToBottom.current = true
    setMessages((prev) => [...prev, optimistic])
    setDraft('')
    void deliver(tempId, body)
  }

  const retry = (message: UiMessage) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, status: 'sending' as const } : m)),
    )
    void deliver(message.id, message.body)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  const respond = async (
    interviewId: string,
    action: InterviewResponseAction,
    note?: string,
  ): Promise<boolean> => {
    try {
      const res = await fetch(
        `/api/conversations/${conversationId}/interviews/${interviewId}/respond`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(note ? { action, note } : { action }),
        },
      )
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { message: MessageDto }
      stickToBottom.current = true
      setMessages((prev) => mergeMessages(prev, [data.message]))
      setInterviews((prev) => {
        const current = prev[interviewId]
        if (!current) return prev
        return {
          ...prev,
          [interviewId]: {
            ...current,
            response: { action, ...(note ? { note } : {}), at: data.message.createdAt },
          },
        }
      })
      onActivity()
      return true
    } catch {
      toast.error(t('interview.responseFailed'))
      return false
    }
  }

  const proposeInterview = async (interview: { id: string }) => {
    try {
      const res = await fetch(`/api/conversations/${conversationId}/interviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interviewId: interview.id }),
      })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { message: MessageDto; interviews?: InterviewDto[] }
      stickToBottom.current = true
      addInterviews(data.interviews)
      setMessages((prev) => mergeMessages(prev, [data.message]))
      onActivity()
    } catch {
      toast.error(t('proposalFailed'))
    }
  }

  const timeOf = (iso: string) =>
    format.dateTime(new Date(iso), {
      day: 'numeric',
      month: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: TIME_ZONE,
    })

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={header.title}>
      <header className="flex items-center gap-2 border-b px-3 py-3 md:px-4">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onBack}
          aria-label={t('back')}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{header.title}</p>
          {header.jobTitle && (
            <p className="truncate text-sm text-muted-foreground">{header.jobTitle}</p>
          )}
        </div>
        {header.side === 'org' && (
          <Button size="sm" variant="outline" onClick={() => setScheduleOpen(true)}>
            <CalendarPlus className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">{t('proposeInterview')}</span>
            <span className="sr-only sm:hidden">{t('proposeInterview')}</span>
          </Button>
        )}
      </header>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 px-3 py-4 md:px-4"
        aria-live="polite"
      >
        {nextCursor && (
          <div className="flex justify-center">
            <Button variant="ghost" size="sm" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('loadOlder')}
            </Button>
          </div>
        )}
        {loading && (
          <div className="flex justify-center py-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" aria-label={t('loading')} />
          </div>
        )}
        {!loading && error && (
          <p className="py-10 text-center text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">{t('emptyThread')}</p>
        )}

        {messages.map((m) => {
          if (m.kind === 'SYSTEM') {
            const payload = parseSystemPayload(m.body)
            const text =
              payload?.action === 'CONFIRM'
                ? t('system.interviewConfirmed')
                : payload?.action === 'RESCHEDULE'
                  ? t('system.interviewReschedule')
                  : t('system.generic')
            return (
              <div key={m.id} className="flex justify-center">
                <div className="max-w-md rounded-full bg-muted px-4 py-1.5 text-center text-xs text-muted-foreground">
                  <span>{text}</span>
                  {payload?.note && (
                    <span className="block whitespace-pre-wrap">
                      {t('system.note', { note: payload.note })}
                    </span>
                  )}
                  <span className="ml-1 opacity-70">{timeOf(m.createdAt)}</span>
                </div>
              </div>
            )
          }

          const bubbleSide = m.mine ? 'justify-end' : 'justify-start'
          if (m.kind === 'INTERVIEW_PROPOSAL') {
            return (
              <div key={m.id} className={cn('flex', bubbleSide)}>
                <div className="space-y-1">
                  <InterviewCard
                    interview={m.interviewId ? interviews[m.interviewId] : undefined}
                    canRespond={header.side === 'candidate'}
                    onRespond={(action, note) =>
                      m.interviewId ? respond(m.interviewId, action, note) : Promise.resolve(false)
                    }
                  />
                  <p className="px-1 text-xs text-muted-foreground">{timeOf(m.createdAt)}</p>
                </div>
              </div>
            )
          }

          return (
            <div key={m.id} className={cn('flex', bubbleSide)}>
              <div className={cn('max-w-[85%] md:max-w-[70%]', m.mine && 'items-end')}>
                {!m.mine && m.senderName && header.side === 'org' && m.senderSide === 'org' && (
                  <p className="mb-0.5 px-1 text-xs text-muted-foreground">{m.senderName}</p>
                )}
                <div
                  className={cn(
                    'whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-sm',
                    m.mine
                      ? 'rounded-br-sm bg-primary text-primary-foreground'
                      : 'rounded-bl-sm border bg-card text-card-foreground',
                    m.status === 'sending' && 'opacity-70',
                  )}
                >
                  <LinkifiedText text={m.body} />
                </div>
                <p
                  className={cn(
                    'mt-0.5 px-1 text-xs text-muted-foreground',
                    m.mine && 'text-right',
                  )}
                >
                  {m.status === 'sending' && t('sending')}
                  {m.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 text-destructive">
                      <AlertCircle className="h-3 w-3" aria-hidden="true" />
                      {t('sendFailed')}{' '}
                      <button type="button" className="underline" onClick={() => retry(m)}>
                        {t('retry')}
                      </button>
                    </span>
                  )}
                  {!m.status && timeOf(m.createdAt)}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      <form
        className="border-t p-3 md:p-4"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <div className="flex items-end gap-2">
          <label htmlFor={`composer-${conversationId}`} className="sr-only">
            {t('composerLabel')}
          </label>
          <Textarea
            id={`composer-${conversationId}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('composerPlaceholder')}
            rows={2}
            maxLength={MESSAGE_MAX_LENGTH}
            className="max-h-40 min-h-[2.75rem] flex-1 resize-none"
            aria-describedby={`composer-hint-${conversationId}`}
          />
          <Button type="submit" disabled={!draft.trim()} aria-label={t('send')}>
            <Send className="h-4 w-4 md:mr-2" />
            <span className="hidden md:inline">{t('send')}</span>
          </Button>
        </div>
        <p
          id={`composer-hint-${conversationId}`}
          className="mt-1 hidden text-xs text-muted-foreground md:block"
        >
          {t('composerHint')}
          {draft.length > MESSAGE_MAX_LENGTH - 500 && ` · ${draft.length}/${MESSAGE_MAX_LENGTH}`}
        </p>
      </form>

      {header.side === 'org' && (
        <InterviewScheduleDialog
          applicationId={header.applicationId}
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          onCreated={proposeInterview}
        />
      )}
    </section>
  )
}
