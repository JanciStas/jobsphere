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
import { SK_REGION_CODES } from '@/lib/regions'

const NONE = '__none__'

interface JobRegionSelectProps {
  value: string
  onChange: (value: string) => void
  /** Regions the member may post into; empty = every region (and "no region"). */
  allowedRegions: readonly string[]
}

/**
 * Kraj of a job posting. A regional recruiter must pick one of their own regions
 * (the API refuses anything else); an unrestricted member may leave it empty.
 */
export function JobRegionSelect({ value, onChange, allowedRegions }: JobRegionSelectProps) {
  const t = useTranslations('teamRegions')
  const restricted = allowedRegions.length > 0
  const options = restricted
    ? SK_REGION_CODES.filter((code) => allowedRegions.includes(code))
    : SK_REGION_CODES

  return (
    <div className="space-y-2">
      <Label htmlFor="job-region">
        {t('jobRegion')}
        {restricted ? ' *' : ''}
      </Label>
      <Select value={value || NONE} onValueChange={(next) => onChange(next === NONE ? '' : next)}>
        <SelectTrigger id="job-region">
          <SelectValue placeholder={t('jobRegionPlaceholder')} />
        </SelectTrigger>
        <SelectContent>
          {!restricted && <SelectItem value={NONE}>{t('noRegion')}</SelectItem>}
          {options.map((code) => (
            <SelectItem key={code} value={code}>
              {t(`regionNames.${code}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {restricted ? t('jobRegionRestrictedHint') : t('jobRegionHint')}
      </p>
    </div>
  )
}
