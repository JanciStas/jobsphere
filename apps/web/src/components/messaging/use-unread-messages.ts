'use client'

import { useCallback, useEffect, useState } from 'react'
import { useVisiblePolling } from './use-visible-polling'

/** Fired by the chat UI after it marks a conversation as read, so badges refresh at once. */
export const UNREAD_CHANGED_EVENT = 'chat:unread-changed'

export function notifyUnreadChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(UNREAD_CHANGED_EVENT))
}

/** Total unread chat messages of the signed-in user (0 while unknown). */
export function useUnreadMessages(enabled = true, intervalMs = 45_000): number {
  const [unread, setUnread] = useState(0)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/messages/unread-count', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { unread?: number }
      setUnread(typeof data.unread === 'number' ? data.unread : 0)
    } catch {
      // A failed poll only means a stale badge until the next one.
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    load()
    window.addEventListener(UNREAD_CHANGED_EVENT, load)
    return () => window.removeEventListener(UNREAD_CHANGED_EVENT, load)
  }, [enabled, load])

  useVisiblePolling(load, intervalMs, enabled)
  return unread
}
