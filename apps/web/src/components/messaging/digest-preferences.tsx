'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { DIGEST_MINUTE_OPTIONS } from '@/lib/messaging/constants'

/** Gear + popover: how often unread chat messages are summarized by e-mail. */
export function DigestPreferences() {
  const t = useTranslations('chat.digest')
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || value !== null) return
    fetch('/api/messages/preferences', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { messageDigestMinutes?: number } | null) => {
        if (data && typeof data.messageDigestMinutes === 'number') {
          setValue(data.messageDigestMinutes)
        }
      })
      .catch(() => undefined)
  }, [open, value])

  const save = async (next: number) => {
    const previous = value
    setValue(next)
    setSaving(true)
    try {
      const res = await fetch('/api/messages/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageDigestMinutes: next }),
      })
      if (!res.ok) throw new Error('save failed')
      toast.success(t('saved'))
    } catch {
      setValue(previous)
      toast.error(t('failed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('settings')} title={t('settings')}>
          <Settings className="h-5 w-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <label htmlFor="chat-digest" className="text-sm font-medium">
          {t('label')}
        </label>
        <select
          id="chat-digest"
          className="mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm"
          value={value ?? ''}
          disabled={value === null || saving}
          onChange={(e) => save(Number(e.target.value))}
        >
          {value === null && <option value="">…</option>}
          {DIGEST_MINUTE_OPTIONS.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes === 0 ? t('never') : t('every', { minutes })}
            </option>
          ))}
        </select>
        <p className="mt-2 text-xs text-muted-foreground">{t('hint')}</p>
      </PopoverContent>
    </Popover>
  )
}
