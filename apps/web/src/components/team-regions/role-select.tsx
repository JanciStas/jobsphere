'use client'

import { useTranslations } from 'next-intl'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** Roles offered on the team screen: Hlavný náborár / Náborár / Hiring manager. */
export const ASSIGNABLE_ROLES = ['ORG_ADMIN', 'RECRUITER', 'HIRING_MANAGER'] as const

interface RoleSelectProps {
  id: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

export function RoleSelect({ id, value, onChange, disabled }: RoleSelectProps) {
  const t = useTranslations('teamRegions')
  // A legacy role (SUB_HR, AGENCY) stays selectable for the member who has it, so
  // opening the editor does not silently change it.
  const roles: string[] = (ASSIGNABLE_ROLES as readonly string[]).includes(value)
    ? [...ASSIGNABLE_ROLES]
    : [...ASSIGNABLE_ROLES, value]

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t('role')}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {roles.map((role) => (
            <SelectItem key={role} value={role}>
              <div className="space-y-0.5">
                <div className="font-medium">{roleLabel(t, role)}</div>
                {(ASSIGNABLE_ROLES as readonly string[]).includes(role) && (
                  <div className="text-xs text-muted-foreground">
                    {t(`roleDescriptions.${role as (typeof ASSIGNABLE_ROLES)[number]}`)}
                  </div>
                )}
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const KNOWN_ROLES = ['ORG_ADMIN', 'RECRUITER', 'SUB_HR', 'HIRING_MANAGER', 'AGENCY'] as const

/** Localized role name (`teamRegions.roles.*`); unknown roles are shown as stored. */
export function roleLabel(t: (key: string) => string, role: string) {
  return (KNOWN_ROLES as readonly string[]).includes(role) ? t(`roles.${role}`) : role
}
