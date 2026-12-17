'use client'

import { useEffect, useRef } from 'react'

/**
 * Calls `callback` every `intervalMs` while the tab is visible, and once immediately when
 * the tab becomes visible again. Polling instead of a socket: a chat reply a few seconds
 * late is fine, a long-lived connection per visitor on serverless is not.
 */
export function useVisiblePolling(callback: () => void, intervalMs: number, enabled = true) {
  const saved = useRef(callback)
  useEffect(() => {
    saved.current = callback
  }, [callback])

  useEffect(() => {
    if (!enabled) return
    const tick = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        saved.current()
      }
    }
    const timer = setInterval(tick, intervalMs)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') saved.current()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [intervalMs, enabled])
}
