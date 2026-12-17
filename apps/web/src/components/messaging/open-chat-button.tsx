'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Loader2, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { messagesPath, type ChatPortal } from '@/lib/messaging/constants'
import { cn } from '@/lib/utils'

/**
 * "Send a message" on an application detail: opens (or creates) the application's
 * conversation and navigates to the portal's messages page.
 */
export function OpenChatButton({
  applicationId,
  portal,
  className,
}: {
  applicationId: string
  portal: ChatPortal
  className?: string
}) {
  const t = useTranslations('chat')
  const locale = useLocale()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  const open = async () => {
    setBusy(true)
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId }),
      })
      if (res.status === 409) {
        setUnavailable(true)
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { conversationId: string }
      router.push(`/${locale}${messagesPath(portal)}?c=${encodeURIComponent(data.conversationId)}`)
    } catch {
      toast.error(t('openChatFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('w-full space-y-2', className)}>
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={open}
        disabled={busy || unavailable}
      >
        {busy ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <MessageSquare className="mr-2 h-4 w-4" />
        )}
        {t('openChat')}
      </Button>
      {unavailable && (
        <p className="text-sm text-muted-foreground" role="status">
          {t('noCandidateAccount')}
        </p>
      )}
    </div>
  )
}
