import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cmsTexts } from '@/lib/cms/texts'
import { EditableText } from '@/components/cms/editable-text'
import { HeroSearch } from '@/components/home/hero-search'
import { CompanyLogo, GigCard, JobCard } from '@/components/home/home-cards'
import {
  getFeaturedCompanies,
  getHomeStats,
  getLatestGigs,
  getLatestJobs,
  type HomeJob,
} from '@/lib/home/queries'
import {
  JOB_TYPES,
  SK_REGIONS,
  WORK_MODES,
  buildJobSearchUrl,
  formatPostedAgo,
  formatSalaryRange,
} from '@/lib/home/search'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'pageMetadata' })
  return { title: t('home.title'), description: t('home.description') }
}

function workModeOf(job: Pick<HomeJob, 'remote' | 'hybrid'>) {
  return job.remote ? 'REMOTE' : job.hybrid ? 'HYBRID' : 'ONSITE'
}

function SectionHeader({
  id,
  title,
  subtitle,
  href,
  linkLabel,
}: {
  id: string
  title: ReactNode
  subtitle?: ReactNode
  href: string
  linkLabel: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 id={id} className="text-2xl font-bold tracking-tight sm:text-3xl">
          {title}
        </h2>
        {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
      </div>
      <Link
        href={href}
        className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
      >
        {linkLabel}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  )
}

const chipClass =
  'inline-flex items-center rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur-sm transition-colors hover:bg-white hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'

export default async function HomePage({ params }: Props) {
  const { locale } = await params
  // This is an async Server Component — must use the async getTranslations(),
  // NOT the useTranslations() hook (calling a hook here crashes the render).
  const t = await getTranslations({ locale })
  const h = await getTranslations({ locale, namespace: 'homePage' })
  // Admin overrides (CMS "Texty webu") for the whitelisted keys, else the built-in text;
  // <EditableText {...tx.edit(key)} /> makes them editable in place for global admins.
  const tx = await cmsTexts(locale, t)

  const [stats, latestJobs, latestGigs, companies] = await Promise.all([
    getHomeStats(),
    getLatestJobs(),
    getLatestGigs(),
    getFeaturedCompanies(),
  ])

  const regions = SK_REGIONS.map((r) => ({ code: r.code, label: h(`regions.${r.code}`) }))
  const regionLabel = (value: string | null) => {
    const match = SK_REGIONS.find((r) => r.code === value)
    return match ? h(`regions.${match.code}`) : value
  }
  const salaryLabels = { from: h('latestJobs.salaryFrom'), upTo: h('latestJobs.salaryUpTo') }
  const numberFmt = new Intl.NumberFormat(locale)
  const jobsUrl = `/${locale}/jobs`

  const jobCards = latestJobs.map((job) => {
    const workMode = workModeOf(job)
    const employmentType = (JOB_TYPES as readonly string[]).includes(job.employmentType)
      ? h(`jobTypes.${job.employmentType}`)
      : job.employmentType
    return {
      href: `/${locale}/jobs/${job.id}`,
      title: job.title,
      company: job.company.name,
      logo: job.company.logo,
      location: job.city ?? regionLabel(job.region),
      workMode: h(`workModes.${workMode}`),
      employmentType,
      salary: formatSalaryRange(
        job.salaryMin,
        job.salaryMax,
        job.salaryCurrency,
        locale,
        salaryLabels,
      ),
      postedAgo: formatPostedAgo(job.postedAt, locale),
    }
  })

  const gigCards = latestGigs.map((gig) => ({
    href: `/${locale}/gigs/${gig.id}`,
    title: gig.title,
    company: gig.company,
    budget:
      gig.budget && gig.budget > 0
        ? `${h('gigs.budget')}: ${formatSalaryRange(gig.budget, gig.budget, gig.currency, locale, salaryLabels)}`
        : h('gigs.budgetNegotiable'),
    duration: gig.durationDays ? h('gigs.duration', { days: gig.durationDays }) : null,
    postedAgo: formatPostedAgo(gig.postedAt, locale),
  }))

  const statItems = [
    { value: stats.jobs, label: h('stats.jobs'), href: jobsUrl },
    { value: stats.companies, label: h('stats.companies'), href: `/${locale}/companies` },
    { value: stats.gigs, label: h('stats.gigs'), href: `/${locale}/gigs` },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Hero + search */}
      <section className="relative overflow-hidden pb-12 pt-16 sm:pb-16 sm:pt-24">
        <div className="absolute inset-0 z-0">
          <Image
            src="/images/jobsphere_homepage.jpg"
            alt=""
            fill
            sizes="100vw"
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-black/65" />
        </div>

        <div className="container relative z-10">
          <div className="mx-auto max-w-4xl text-center">
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
              <EditableText {...tx.edit('hero.title')} />
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-white/90 sm:text-xl">
              <EditableText {...tx.edit('hero.subtitle')} />
            </p>
          </div>

          <div className="mx-auto mt-8 max-w-4xl">
            <HeroSearch
              locale={locale}
              regions={regions}
              labels={{
                formLabel: h('search.formLabel'),
                keywordLabel: h('search.keywordLabel'),
                keywordPlaceholder: h('search.keywordPlaceholder'),
                locationLabel: h('search.locationLabel'),
                anywhere: h('search.anywhere'),
                remote: h('search.remote'),
                regionsGroup: h('search.regionsGroup'),
                submit: h('search.submit'),
              }}
            />
          </div>

          <nav aria-label={h('heroLinks')} className="mx-auto mt-6 max-w-4xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-medium text-white/80">
                {h('quickLinks.regions')}:
              </span>
              {regions.map((r) => (
                <Link
                  key={r.code}
                  href={buildJobSearchUrl(locale, { location: r.code })}
                  className={chipClass}
                >
                  {r.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-medium text-white/80">
                {h('quickLinks.workModes')}:
              </span>
              {WORK_MODES.map((mode) => (
                <Link
                  key={mode}
                  href={buildJobSearchUrl(locale, { workMode: mode })}
                  className={chipClass}
                >
                  {h(`workModes.${mode}`)}
                </Link>
              ))}
              <span className="ml-2 mr-1 text-sm font-medium text-white/80">
                {h('quickLinks.jobTypes')}:
              </span>
              {JOB_TYPES.map((type) => (
                <Link
                  key={type}
                  href={buildJobSearchUrl(locale, { jobType: type })}
                  className={chipClass}
                >
                  {h(`jobTypes.${type}`)}
                </Link>
              ))}
            </div>
          </nav>

          <div className="mx-auto mt-8 flex max-w-4xl flex-col items-center justify-between gap-6 sm:flex-row">
            <ul aria-label={h('stats.label')} className="grid w-full grid-cols-3 gap-3 sm:w-auto">
              {statItems.map((s) => (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    className="block rounded-lg px-2 py-1 text-center text-white hover:bg-white/10 sm:text-left"
                  >
                    <span className="block text-2xl font-bold sm:text-3xl">
                      {numberFmt.format(s.value)}
                    </span>
                    <span className="block text-xs text-white/80 sm:text-sm">{s.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="secondary" asChild>
                <Link href={jobsUrl}>
                  <EditableText {...tx.edit('hero.ctaPrimary')} />
                </Link>
              </Button>
              <Button
                variant="outline"
                className="border-white bg-transparent text-white hover:bg-white hover:text-foreground"
                asChild
              >
                <Link href={`/${locale}/for-employers`}>
                  <EditableText {...tx.edit('hero.ctaSecondary')} />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Latest jobs */}
      <section aria-labelledby="home-latest-jobs" className="bg-muted/30 py-14 sm:py-20">
        <div className="container">
          <SectionHeader
            id="home-latest-jobs"
            title={<EditableText {...tx.edit('homePage.latestJobs.title')} />}
            subtitle={<EditableText {...tx.edit('homePage.latestJobs.subtitle')} />}
            href={jobsUrl}
            linkLabel={<EditableText {...tx.edit('homePage.latestJobs.viewAll')} />}
          />
          {jobCards.length === 0 ? (
            <div className="mt-8 flex flex-col items-center gap-4 rounded-xl border bg-background py-12 text-center">
              <p className="text-muted-foreground">{h('latestJobs.empty')}</p>
              <Button asChild>
                <Link href={`/${locale}/post-job`}>{h('latestJobs.emptyCta')}</Link>
              </Button>
            </div>
          ) : (
            <>
              <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {jobCards.map((job) => (
                  <JobCard key={job.href} job={job} />
                ))}
              </ul>
              <div className="mt-8 text-center">
                <Button size="lg" asChild>
                  <Link href={jobsUrl}>{tx('homePage.latestJobs.viewAll')}</Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* One-off tasks / gigs */}
      <section aria-labelledby="home-gigs" className="py-14 sm:py-20">
        <div className="container">
          <SectionHeader
            id="home-gigs"
            title={<EditableText {...tx.edit('homePage.gigs.title')} />}
            subtitle={<EditableText {...tx.edit('homePage.gigs.subtitle')} />}
            href={`/${locale}/gigs`}
            linkLabel={<EditableText {...tx.edit('homePage.gigs.viewAll')} />}
          />
          {gigCards.length === 0 ? (
            <div className="mt-8 flex flex-col items-center gap-4 rounded-xl border bg-muted/30 py-10 text-center">
              <p className="text-muted-foreground">{h('gigs.empty')}</p>
              <Button variant="outline" asChild>
                <Link href={`/${locale}/freelancer`}>{h('gigs.emptyCta')}</Link>
              </Button>
            </div>
          ) : (
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gigCards.map((gig) => (
                <GigCard key={gig.href} gig={gig} />
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Companies */}
      {companies.length > 0 && (
        <section aria-labelledby="home-companies" className="border-y bg-muted/30 py-14 sm:py-20">
          <div className="container">
            <SectionHeader
              id="home-companies"
              title={<EditableText {...tx.edit('homePage.companies.title')} />}
              subtitle={<EditableText {...tx.edit('homePage.companies.subtitle')} />}
              href={`/${locale}/companies`}
              linkLabel={<EditableText {...tx.edit('homePage.companies.viewAll')} />}
            />
            <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {companies.map((company) => (
                <li key={company.id}>
                  <Link
                    href={
                      company.careerSlug
                        ? `/${locale}/careers/${company.careerSlug}`
                        : `/${locale}/company/${company.id}`
                    }
                    className="flex h-full flex-col items-center gap-2 rounded-xl border bg-background p-4 text-center transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CompanyLogo name={company.name} logo={company.logo} size={56} />
                    <span className="line-clamp-2 text-sm font-medium">{company.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {h('companies.openJobs', { count: company.openJobs })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* For employers */}
      <section aria-labelledby="home-employers" className="py-14 sm:py-20">
        <div className="container">
          <div className="grid items-center gap-8 rounded-2xl bg-primary/5 p-6 sm:p-10 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <h2 id="home-employers" className="text-2xl font-bold tracking-tight sm:text-3xl">
                <EditableText {...tx.edit('homePage.employers.title')} />
              </h2>
              <p className="mt-3 text-muted-foreground">
                <EditableText {...tx.edit('homePage.employers.subtitle')} />
              </p>
              <ul className="mt-5 space-y-2">
                {(['point1', 'point2', 'point3'] as const).map((key) => (
                  <li key={key} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      <EditableText {...tx.edit(`homePage.employers.${key}`)} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Button size="lg" asChild>
                <Link href={`/${locale}/post-job`}>
                  <EditableText {...tx.edit('homePage.employers.postJob')} />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href={`/${locale}/pricing`}>
                  <EditableText {...tx.edit('homePage.employers.pricing')} />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-gradient-to-br from-primary/5 to-background py-16 sm:py-24">
        <div className="container">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              <EditableText {...tx.edit('page.cta.title')} />
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              <EditableText {...tx.edit('page.cta.subtitle')} />
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Button size="lg" className="px-8" asChild>
                <Link href={`/${locale}/signup`}>{t('nav.signup')}</Link>
              </Button>
              <Button size="lg" variant="outline" className="px-8" asChild>
                <Link href={`/${locale}/pricing`}>{t('nav.pricing')}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
