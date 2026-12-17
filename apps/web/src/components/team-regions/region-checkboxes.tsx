'use client'

import { useTranslations } from 'next-intl'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { SK_REGION_CODES } from '@/lib/regions'

interface RegionCheckboxesProps {
  value: string[]
  onChange: (value: string[]) => void
  idPrefix: string
  disabled?: boolean
}

/** Multi-select of the 8 Slovak kraje. Nothing selected = every region. */
export function RegionCheckboxes({ value, onChange, idPrefix, disabled }: RegionCheckboxesProps) {
  const t = useTranslations('teamRegions')

  const toggle = (code: string, checked: boolean) => {
    const next = checked ? [...value, code] : value.filter((c) => c !== code)
    onChange(SK_REGION_CODES.filter((c) => next.includes(c)))
  }

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium">{t('regions')}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {SK_REGION_CODES.map((code) => {
          const id = `${idPrefix}-region-${code}`
          return (
            <div key={code} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={value.includes(code)}
                onCheckedChange={(checked) => toggle(code, checked === true)}
                disabled={disabled}
              />
              <Label htmlFor={id} className="font-normal">
                {t(`regionNames.${code}`)}
              </Label>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t('regionsHint')}</p>
    </fieldset>
  )
}
