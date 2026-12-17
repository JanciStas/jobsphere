'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useFormatter, useTranslations } from 'next-intl'
import { Loader2, MessagesSquare } from 'lucide-react'
import type { ChatPortal } from '@/lib/messaging/constants'
import { makeSnippet, parseSystemPayload } from '@/lib/messaging/constants'
import type { ConversationListItem } from '@/lib/messaging/service'
import { cn } from '@/lib/utils'
import { ChatThread, type ThreadHeader } from './chat-thread'
import { DigestPreferences } from './digest-preferences'
import { useVisiblePolling } from './use-visible-polling'

const TIME_ZONE = 'Europe/Bratislava'
const LIST_POLL_MS = 15_000

type ListState =
  | { status: 'loading' }
  | { status: 'error'; notMigrated: boolean }
  | { status: 'ready'; items: ConversationListItem[] }

/**
 * Shared chat UI for the candidate, employer and agency portals: conversation list +
 * thread side by side on desktop, list -> thread on mobile.
 */
export function MessagesApp({
  portal,
  initialConversationId,
}: {
  portal: ChatPortal
  initialConversationId?: string | null
}) {
  const t = useTranslations('chat')
  const format = useFormatter()
  const router = useRouter()
  const pathname = usePathname()
  const side: ThreadHeader['side'] = portal === 'candidate' ? 'candidate' : 'org'

  const [list, setList] = useState<ListState>({ status: 'loading' })
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId ?? null)
  const [extraHeader, setExtraHeader] = useState<ThreadHeader | null>(null)

  const loadList = useCallback(async () => {
    try {
      const res = await fetch(`/api/conversations?portal=${portal}`, { cache: 'no-store' })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        setList((prev) =>
          prev.status === 'ready'
            ? prev
            : { status: 'error', notMigrated: body?.code === 'CHAT_NOT_MIGRATED' },
        )
        return
      }
      const data = (await res.json()) as { conversations: ConversationListItem[] }
      setList({ status: 'ready', items: data.conversations ?? [] })
    } catch {
      setList((prev) => (prev.status === 'ready' ? prev : { status: 'error', notMigrated: false }))
    }
  }, [portal])

  useEffect(() => {
    loadList()
  }, [loadList])
  useVisiblePolling(loadList, LIST_POLL_MS)

  const items = useMemo(() => (list.status === 'ready' ? list.items : []), [list])
  const selectedItem = items.find((c) => c.id === selectedId)

  // A conversation opened via ?c= that is not (yet) in the list: load its header directly.
  useEffect(() => {
    if (!selectedId || selectedItem || list.status !== 'ready') return
    if (extraHeader?.id === selectedId) return
    let cancelled = false
    fetch(`/api/conversations/${selectedId}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        if (data?.conversation) {
          setExtraHeader({ ...data.conversation, side: data.conversation.side })
        } else {
          setSelectedId(null)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [selectedId, selectedItem, list.status, extraHeader?.id])

  const header: ThreadHeader | null = selectedItem
    ? {
        id: selectedItem.id,
        applicationId: selectedItem.applicationId,
        title: selectedItem.title || t('candidate'),
        jobTitle: selectedItem.jobTitle,
        side,
      }
    : extraHeader?.id === selectedId
      ? extraHeader
      : null

  const select = (id: string | null) => {
    setSelectedId(id)
    const url = id ? `${pathname}?c=${encodeURIComponent(id)}` : pathname
    router.replace(url, { scroll: false })
  }

  const preview = (c: ConversationListItem) => {
    const last = c.lastMessage
    if (!last) return t('noMessagesYet')
    let text: string
    if (last.kind === 'INTERVIEW_PROPOSAL') text = t('preview.interviewProposal')
    else if (last.kind === 'SYSTEM') {
      const payload = parseSystemPayload(last.body)
      text =
        payload?.action === 'CONFIRM'
          ? t('preview.interviewConfirmed')
          : payload?.action === 'RESCHEDULE'
            ? t('preview.interviewReschedule')
            : t('preview.system')
    } else text = makeSnippet(last.body, 90)
    return last.mine ? `${t('you')}: ${text}` : text
  }

  const when = (iso: string) => {
    const date = new Date(iso)
    const sameDay =
      new Date().toLocaleDateString('en-CA', { timeZone: TIME_ZONE }) ===
      date.toLocaleDateString('en-CA', { timeZone: TIME_ZONE })
    return format.dateTime(
      date,
      sameDay
        ? { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE }
        : { day: 'numeric', month: 'numeric', timeZone: TIME_ZONE },
    )
  }

  return (
    <div className="flex h-[calc(100dvh-12rem)] min-h-[520px] overflow-hidden rounded-xl border bg-card shadow-sm">
      {/* Conversation list */}
      <aside
        className={cn(
          'flex w-full min-w-0 flex-col border-r md:w-80 md:shrink-0 lg:w-96',
          header ? 'hidden md:flex' : 'flex',
        )}
        aria-label={t('conversations')}
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-base font-semibold">{t('conversations')}</h2>
          <DigestPreferences />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.status === 'loading' && (
            <div className="flex justify-center py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" aria-label={t('loading')} />
            </div>
          )}
          {list.status === 'error' && (
            <p className="px-4 py-10 text-center text-sm text-destructive" role="alert">
              {list.notMigrated ? t('notMigrated') : t('loadFailed')}
            </p>
          )}
          {list.status === 'ready' && items.length === 0 && (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <MessagesSquare className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">{t('emptyList')}</p>
              <p className="text-sm text-muted-foreground">
                {portal === 'candidate' ? t('emptyListHintCandidate') : t('emptyListHintOrg')}
              </p>
            </div>
          )}
          <ul>
            {items.map((c) => {
              const active = c.id === selectedId
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => select(c.id)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-start gap-3 border-b px-4 py-3 text-left transition-colors hover:bg-muted/60',
                      active && 'bg-primary/5',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
                    >
                      {(c.title || '?').charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span
                          className={cn('truncate', c.unread > 0 ? 'font-semibold' : 'font-medium')}
                        >
                          {c.title || t('candidate')}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {when(c.lastMessageAt)}
                        </span>
                      </span>
                      {c.jobTitle && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {c.jobTitle}
                        </span>
                      )}
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            'truncate text-sm',
                            c.unread > 0 ? 'text-foreground' : 'text-muted-foreground',
                          )}
                        >
                          {preview(c)}
                        </span>
                        {c.unread > 0 && (
                          <span
                            className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground"
                            aria-label={t('unreadAria', { count: c.unread })}
                          >
                            {c.unread > 99 ? '99+' : c.unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </aside>

      {/* Thread */}
      <div className={cn('min-w-0 flex-1', header ? 'flex flex-col' : 'hidden md:flex')}>
        {header ? (
          <ChatThread
            key={header.id}
            header={header}
            onBack={() => select(null)}
            onActivity={loadList}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
            <MessagesSquare className="h-12 w-12" aria-hidden="true" />
            <p>{t('selectConversation')}</p>
          </div>
        )}
      </div>
    </div>
  )
}
