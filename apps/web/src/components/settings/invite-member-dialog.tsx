'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslations } from 'next-intl'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2 } from 'lucide-react'
import { RoleSelect } from '@/components/team-regions/role-select'
import { RegionCheckboxes } from '@/components/team-regions/region-checkboxes'
import { apiErrorMessage } from '@/components/team-regions/api-error-message'

interface InviteMemberDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

/**
 * Invite a colleague by e-mail (ORG_ADMIN only — the API enforces it). A new
 * address gets a set-password link; an existing account is just added to the team.
 */
export function InviteMemberDialog({ open, onOpenChange, onSuccess }: InviteMemberDialogProps) {
  const t = useTranslations('teamRegions')
  const [loading, setLoading] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('RECRUITER')
  const [regions, setRegions] = useState<string[]>([])

  const reset = () => {
    setEmail('')
    setRole('RECRUITER')
    setRegions([])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const response = await fetch('/api/organizations/current/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, role, regions: role === 'ORG_ADMIN' ? [] : regions }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(apiErrorMessage(t, data, 'inviteFailed'))
      }

      if (data.emailSent === false) {
        toast.warning(t('inviteEmailFailed'))
      } else if (data.isNewUser === false) {
        toast.success(t('memberAdded', { email }))
      } else {
        toast.success(t('inviteSent', { email }))
      }

      reset()
      onSuccess()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('inviteFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{t('inviteTitle')}</DialogTitle>
          <DialogDescription>{t('inviteDescription')}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="invite-email">{t('email')}</Label>
            <Input
              id="invite-email"
              type="email"
              placeholder="kolega@firma.sk"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <RoleSelect id="invite-role" value={role} onChange={setRole} disabled={loading} />

          {role === 'ORG_ADMIN' ? (
            <p className="text-sm text-muted-foreground">{t('adminSeesAll')}</p>
          ) : (
            <RegionCheckboxes
              idPrefix="invite"
              value={regions}
              onChange={setRegions}
              disabled={loading}
            />
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {loading ? t('sending') : t('send')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
