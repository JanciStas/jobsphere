'use client'

import { useId, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { MapPin, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ANYWHERE, REMOTE, buildJobSearchUrl } from '@/lib/home/search'

export interface HeroSearchLabels {
  formLabel: string
  keywordLabel: string
  keywordPlaceholder: string
  locationLabel: string
  anywhere: string
  remote: string
  regionsGroup: string
  submit: string
}

interface HeroSearchProps {
  locale: string
  labels: HeroSearchLabels
  regions: { code: string; label: string }[]
}

/**
 * Homepage job search. Translated strings come from the server as props, so this island
 * ships no message catalogue — just a form, two fields and a router push.
 */
export function HeroSearch({ locale, labels, regions }: HeroSearchProps) {
  const router = useRouter()
  const id = useId()
  const [keyword, setKeyword] = useState('')
  const [location, setLocation] = useState<string>(ANYWHERE)

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    router.push(buildJobSearchUrl(locale, { keyword, location }))
  }

  return (
    <form
      role="search"
      aria-label={labels.formLabel}
      onSubmit={onSubmit}
      // Without JS the browser still submits a plain GET with the listing's `search` param.
      action={`/${locale}/jobs`}
      method="get"
      className="grid gap-3 rounded-2xl bg-background p-3 text-left shadow-2xl sm:grid-cols-[1fr_minmax(12rem,16rem)_auto] sm:p-4"
    >
      <div className="relative">
        <label htmlFor={`${id}-q`} className="mb-1 block text-xs font-medium text-muted-foreground">
          {labels.keywordLabel}
        </label>
        <Search
          className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          id={`${id}-q`}
          name="search"
          type="search"
          maxLength={100}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder={labels.keywordPlaceholder}
          autoComplete="off"
          className="h-11 w-full rounded-md border border-input bg-background pl-10 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <div className="relative">
        <label
          htmlFor={`${id}-loc`}
          className="mb-1 block text-xs font-medium text-muted-foreground"
        >
          {labels.locationLabel}
        </label>
        <MapPin
          className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 text-muted-foreground"
          aria-hidden="true"
        />
        {/* No `name`: the region code is mapped to the listing's params in onSubmit. */}
        <select
          id={`${id}-loc`}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="h-11 w-full appearance-none rounded-md border border-input bg-background pl-10 pr-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value={ANYWHERE}>{labels.anywhere}</option>
          <option value={REMOTE}>{labels.remote}</option>
          <optgroup label={labels.regionsGroup}>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
      <Button type="submit" size="lg" className="h-11 self-end px-6 text-base font-semibold">
        <Search className="mr-2 h-5 w-5" aria-hidden="true" />
        {labels.submit}
      </Button>
    </form>
  )
}
