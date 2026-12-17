'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Link2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { safeMeetingUrl } from '@/lib/interviews/phase'

/**
 * Adds the missing video link to an already scheduled VIDEO interview through the existing
 * PATCH /api/applications/[id]/interviews/[interviewId] (org-scoped, CSRF + rate limited).
 */
export function MeetingLinkDialog({
  applicationId,
  interviewId,
}: {
  applicationId: string
  interviewId: string
}) {
  const t = useTranslations('interviewActions.meetingDialog')
  const tActions = useTranslations('interviewActions')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const url = safeMeetingUrl(value.trim())
    if (!url) {
      setError(t('invalid'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(
        `/api/applications/${encodeURIComponent(applicationId)}/interviews/${encodeURIComponent(interviewId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ meetingUrl: url }),
        },
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success(t('saved'))
      setOpen(false)
      setValue('')
      router.refresh()
    } catch {
      toast.error(t('error'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Link2 className="mr-2 h-4 w-4" aria-hidden="true" />
        {tActions('addMeetingUrl')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={save} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('title')}</DialogTitle>
              <DialogDescription>{t('description')}</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor={`meeting-url-${interviewId}`}>{t('label')}</Label>
              <Input
                id={`meeting-url-${interviewId}`}
                type="url"
                inputMode="url"
                autoComplete="url"
                placeholder={t('placeholder')}
                value={value}
                maxLength={500}
                onChange={(e) => setValue(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `meeting-url-error-${interviewId}` : undefined}
                required
              />
              {error && (
                <p id={`meeting-url-error-${interviewId}`} className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
