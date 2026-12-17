'use client'

import { useEffect, useState } from 'react'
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
import { Loader2 } from 'lucide-react'
import { RoleSelect } from './role-select'
import { RegionCheckboxes } from './region-checkboxes'
import { apiErrorMessage } from './api-error-message'
import type { TeamMember } from './team-members-panel'

interface EditMemberDialogProps {
  member: TeamMember | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

/** Change a member's role and kraje (ORG_ADMIN only — the API enforces it). */
export function EditMemberDialog({ member, onOpenChange, onSuccess }: EditMemberDialogProps) {
  const t = useTranslations('teamRegions')
  const [saving, setSaving] = useState(false)
  const [role, setRole] = useState('RECRUITER')
  const [regions, setRegions] = useState<string[]>([])

  useEffect(() => {
    if (member) {
      setRole(member.role)
      setRegions(member.regions)
    }
  }, [member])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!member) return
    setSaving(true)
    try {
      const response = await fetch(`/api/organizations/current/members/${member.userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, regions: role === 'ORG_ADMIN' ? [] : regions }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(apiErrorMessage(t, data, 'updateFailed'))
      }
      toast.success(t('updated'))
      onSuccess()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('updateFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!member} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{t('editTitle')}</DialogTitle>
          <DialogDescription>
            {member ? `${member.user.name || member.user.email} · ` : ''}
            {t('editDescription')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <RoleSelect id="edit-role" value={role} onChange={setRole} disabled={saving} />

          {role === 'ORG_ADMIN' ? (
            <p className="text-sm text-muted-foreground">{t('adminSeesAll')}</p>
          ) : (
            <RegionCheckboxes
              idPrefix="edit"
              value={regions}
              onChange={setRegions}
              disabled={saving}
            />
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? t('saving') : t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
