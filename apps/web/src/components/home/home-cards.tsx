import Link from 'next/link'
import Image from 'next/image'
import { Briefcase, Building2, Clock, Euro, MapPin } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { isRenderableLogo } from '@/lib/home/search'

/** Square company logo, or the company's initial when there is no renderable logo. */
export function CompanyLogo({
  name,
  logo,
  size = 48,
}: {
  name: string
  logo: string | null
  size?: number
}) {
  if (isRenderableLogo(logo)) {
    return (
      <Image
        src={logo}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-md border bg-white object-contain p-1"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-md bg-primary/10 font-semibold text-primary"
      style={{ width: size, height: size }}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

export interface JobCardData {
  href: string
  title: string
  company: string
  logo: string | null
  location: string | null
  workMode: string
  employmentType: string
  salary: string | null
  postedAgo: string | null
}

export function JobCard({ job }: { job: JobCardData }) {
  return (
    <li className="group relative flex flex-col rounded-xl border bg-card p-5 transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-lg">
      <div className="flex items-start gap-4">
        <CompanyLogo name={job.company} logo={job.logo} />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-base font-semibold leading-snug">
            {/* Stretched link: the whole card is clickable, one tab stop. */}
            <Link
              href={job.href}
              className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-hover:text-primary"
            >
              {job.title}
            </Link>
          </h3>
          <p className="mt-1 truncate text-sm text-muted-foreground">{job.company}</p>
        </div>
      </div>
      <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
        {job.location && (
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{job.location}</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{job.employmentType}</span>
        </div>
        {job.salary && (
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Euro className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{job.salary}</span>
          </div>
        )}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <Badge variant="secondary">{job.workMode}</Badge>
        {job.postedAgo && <span className="text-xs text-muted-foreground">{job.postedAgo}</span>}
      </div>
    </li>
  )
}

export interface GigCardData {
  href: string
  title: string
  company: string
  budget: string
  duration: string | null
  postedAgo: string | null
}

export function GigCard({ gig }: { gig: GigCardData }) {
  return (
    <li className="group relative flex flex-col rounded-xl border bg-card p-5 transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-lg">
      <h3 className="line-clamp-2 text-base font-semibold leading-snug">
        <Link
          href={gig.href}
          className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-hover:text-primary"
        >
          {gig.title}
        </Link>
      </h3>
      <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted-foreground">
        <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        {gig.company}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-sm">
        <span className="font-semibold text-foreground">{gig.budget}</span>
        {gig.duration && (
          <span className="flex items-center gap-1 text-muted-foreground">
            <Clock className="h-4 w-4" aria-hidden="true" />
            {gig.duration}
          </span>
        )}
        {gig.postedAgo && (
          <span className="ml-auto text-xs text-muted-foreground">{gig.postedAgo}</span>
        )}
      </div>
    </li>
  )
}
