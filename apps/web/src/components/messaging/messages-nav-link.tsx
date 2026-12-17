'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { messagesPath, type ChatPortal } from '@/lib/messaging/constants'
import { useUnreadMessages } from './use-unread-messages'

const PORTAL_BY_ROLE: Record<string, ChatPortal | undefined> = {
  candidate: 'candidate',
  employer: 'employer',
  agency: 'agency',
}

/** Header icon linking to the messages page of the account's portal, with unread badge. */
export function MessagesNavLink({ locale, role }: { locale: string; role: string }) {
  const portal = PORTAL_BY_ROLE[role]
  const t = useTranslations('chat')
  const unread = useUnreadMessages(Boolean(portal))
  if (!portal) return null

  const label = unread > 0 ? `${t('nav')} – ${t('unreadAria', { count: unread })}` : t('nav')
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link href={`/${locale}${messagesPath(portal)}`} aria-label={label} title={t('nav')}>
        <MessageSquare className="h-4 w-4" />
        {unread > 0 && (
          <span className="ml-1 rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Link>
    </Button>
  )
}
