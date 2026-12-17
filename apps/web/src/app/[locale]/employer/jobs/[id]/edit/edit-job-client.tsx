'use client'

import { useEffect, useState } from 'react'
import { ALLOWED_TRANSITIONS, isJobStatus, type JobStatus } from '@/lib/job-status'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AlertCircle, ArrowLeft, Briefcase, MapPin, DollarSign, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import { logger } from '@/lib/logger'
import { toRegionCode } from '@/lib/regions'
import { JobRegionSelect } from '@/components/team-regions/job-region-select'

// Validation schema (same as create form)
const jobSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(100),
  description: z.string().min(50, 'Description must be at least 50 characters').max(5000),
  requirements: z.string().min(20, 'Requirements must be at least 20 characters').max(3000),
  benefits: z.string().optional(),
  location: z.string().min(2, 'Location is required'),
  salaryMin: z.number().min(0).optional().or(z.literal('')),
  salaryMax: z.number().min(0).optional().or(z.literal('')),
  currency: z.string().default('EUR'),
  workMode: z.enum(['REMOTE', 'HYBRID', 'ONSITE']),
  type: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP']),
  seniority: z.enum(['JUNIOR', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE']),
})

type JobFormData = z.infer<typeof jobSchema>

export default function EditJobClient({
  params,
  allowedRegions = [],
}: {
  params: { locale: string; id: string }
  allowedRegions?: readonly string[]
}) {
  const router = useRouter()
  const t = useTranslations()
  // Kraj, kept outside the zod form: '' = no region (only for unrestricted members).
  const [region, setRegion] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isDeleting, setIsDeleting] = useState(false)
  // Current status, so the lifecycle buttons know which moves to offer. Until
  // now the edit form neither showed nor sent it: `status` was absent from
  // updateJobSchema, so a posting could not be paused or reopened at all.
  const [status, setStatus] = useState<JobStatus | null>(null)
  const [isChangingStatus, setIsChangingStatus] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    reset,
    watch,
  } = useForm<JobFormData>({
    resolver: zodResolver(jobSchema),
  })

  const watchType = watch('type')
  const watchSeniority = watch('seniority')
  const watchWorkMode = watch('workMode')
  const watchCurrency = watch('currency')

  // Load job data
  useEffect(() => {
    const loadJob = async () => {
      try {
        const response = await fetch(`/api/jobs/${params.id}`)
        if (!response.ok) {
          throw new Error(t('employer.editJob.notFound'))
        }

        const job = await response.json()
        setStatus(isJobStatus(job.status) ? job.status : null)
        setRegion(toRegionCode(job.region) ?? '')

        // Determine work mode from remote/hybrid flags
        let workMode: 'REMOTE' | 'HYBRID' | 'ONSITE' = 'ONSITE'
        if (job.remote) workMode = 'REMOTE'
        else if (job.hybrid) workMode = 'HYBRID'

        // Reset form with job data
        reset({
          title: job.title,
          description: job.description || '',
          requirements: job.requirements || '',
          benefits: job.benefits || '',
          location: job.city || '',
          salaryMin: job.salaryMin || '',
          salaryMax: job.salaryMax || '',
          currency: job.salaryCurrency || 'EUR',
          workMode,
          type: job.employmentType || 'FULL_TIME',
          seniority: job.seniority || 'MID',
        })

        setIsLoading(false)
      } catch (error) {
        logger.error('Failed to load job', error)
        toast.error(t('employer.editJob.loadFailed'))
        router.push(`/${params.locale}/employer`)
      }
    }

    loadJob()
  }, [params.id, params.locale, reset, router, t])

  const onSubmit = async (data: JobFormData) => {
    setIsSubmitting(true)

    try {
      // Convert form data to API format matching database schema
      const processedData = {
        title: data.title,
        description: data.description,
        requirements: data.requirements,
        benefits: data.benefits || null,
        city: data.location,
        remote: data.workMode === 'REMOTE',
        hybrid: data.workMode === 'HYBRID',
        employmentType: data.type,
        seniority: data.seniority,
        salaryMin: data.salaryMin === '' ? null : Number(data.salaryMin),
        salaryMax: data.salaryMax === '' ? null : Number(data.salaryMax),
        salaryCurrency: data.currency,
        region: region || null,
      }

      const response = await fetch(`/api/jobs/${params.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(processedData),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || t('employer.editJob.updateFailed'))
      }

      toast.success(t('employer.editJob.updated'))
      router.push(`/${params.locale}/employer`)
      router.refresh()
    } catch (error) {
      logger.error('Failed to update job', error)
      toast.error(error instanceof Error ? error.message : t('employer.editJob.updateFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const changeStatus = async (next: JobStatus) => {
    setIsChangingStatus(true)
    try {
      const response = await fetch(`/api/jobs/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(error.error || t('employer.editJob.statusFailed'))
      }
      setStatus(next)
      router.refresh()
    } catch (error) {
      alert(error instanceof Error ? error.message : t('employer.editJob.statusFailed'))
    } finally {
      setIsChangingStatus(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm(t('employer.editJob.confirmClose'))) {
      return
    }

    setIsDeleting(true)

    try {
      const response = await fetch(`/api/jobs/${params.id}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || t('employer.editJob.closeFailed'))
      }

      toast.success(t('employer.editJob.closed'))
      router.push(`/${params.locale}/employer`)
    } catch (error) {
      logger.error('Failed to close job', error)
      toast.error(error instanceof Error ? error.message : t('employer.editJob.closeFailed'))
    } finally {
      setIsDeleting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/30">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>{t('employer.editJob.loading')}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="container mx-auto max-w-4xl px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <Button variant="ghost" size="sm" asChild className="mb-4">
            <Link href={`/${params.locale}/employer`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t('employer.backToDashboard')}
            </Link>
          </Button>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="mb-2 text-3xl font-bold">{t('employer.editJob.title')}</h1>
              <p className="text-muted-foreground">{t('employer.editJob.subtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {status && (
                <span className="rounded-full border px-3 py-1 text-xs font-medium">
                  {t(`common.jobStatus.${status}`)}
                </span>
              )}
              {/* Only moves the API will accept — the same table it validates
                  against, so the UI cannot offer a button that returns 400. */}
              {status &&
                ALLOWED_TRANSITIONS[status]
                  .filter((next) => next !== 'CLOSED')
                  .map((next) => (
                    <Button
                      key={next}
                      variant="outline"
                      disabled={isChangingStatus}
                      onClick={() => changeStatus(next)}
                    >
                      {next === 'PUBLISHED' &&
                        status === 'PAUSED' &&
                        t('employer.editJob.statusActions.resume')}
                      {next === 'PUBLISHED' &&
                        status === 'DRAFT' &&
                        t('employer.editJob.statusActions.publish')}
                      {next === 'PAUSED' && t('employer.editJob.statusActions.pause')}
                      {next === 'DRAFT' && t('employer.editJob.statusActions.backToDraft')}
                    </Button>
                  ))}
              {status !== 'CLOSED' && (
                <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
                  {isDeleting ? t('employer.editJob.closing') : t('employer.editJob.closeJob')}
                </Button>
              )}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* Basic Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="h-5 w-5" />
                {t('employer.newJob.basicInfo')}
              </CardTitle>
              <CardDescription>{t('employer.newJob.basicInfoDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">{t('employer.newJob.jobTitle')} *</Label>
                <Input
                  id="title"
                  placeholder={t('employer.newJob.jobTitlePlaceholder')}
                  {...register('title')}
                />
                {errors.title && (
                  <p className="flex items-center gap-1 text-sm text-destructive">
                    <AlertCircle className="h-3 w-3" />
                    {errors.title.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="type">{t('employer.newJob.employmentType')} *</Label>
                  <Select
                    onValueChange={(value) => setValue('type', value as any)}
                    value={watchType}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FULL_TIME">{t('employer.newJob.fullTime')}</SelectItem>
                      <SelectItem value="PART_TIME">{t('employer.newJob.partTime')}</SelectItem>
                      <SelectItem value="CONTRACT">{t('employer.newJob.contract')}</SelectItem>
                      <SelectItem value="FREELANCE">{t('employer.newJob.freelance')}</SelectItem>
                      <SelectItem value="INTERNSHIP">{t('employer.newJob.internship')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="seniority">{t('employer.newJob.seniorityLevel')} *</Label>
                  <Select
                    onValueChange={(value) => setValue('seniority', value as any)}
                    value={watchSeniority}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="JUNIOR">{t('employer.newJob.junior')}</SelectItem>
                      <SelectItem value="MID">{t('employer.newJob.mid')}</SelectItem>
                      <SelectItem value="SENIOR">{t('employer.newJob.senior')}</SelectItem>
                      <SelectItem value="LEAD">{t('employer.newJob.lead')}</SelectItem>
                      <SelectItem value="EXECUTIVE">{t('employer.newJob.executive')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Location & Work Mode */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-5 w-5" />
                {t('employer.newJob.locationWorkMode')}
              </CardTitle>
              <CardDescription>{t('employer.newJob.locationWorkModeDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="location">{t('employer.newJob.location')} *</Label>
                <Input
                  id="location"
                  placeholder={t('employer.newJob.locationPlaceholder')}
                  {...register('location')}
                />
                {errors.location && (
                  <p className="flex items-center gap-1 text-sm text-destructive">
                    <AlertCircle className="h-3 w-3" />
                    {errors.location.message}
                  </p>
                )}
              </div>

              <JobRegionSelect
                value={region}
                onChange={setRegion}
                allowedRegions={allowedRegions}
              />

              <div className="space-y-2">
                <Label htmlFor="workMode">{t('employer.newJob.workMode')} *</Label>
                <Select
                  onValueChange={(value) => setValue('workMode', value as any)}
                  value={watchWorkMode}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ONSITE">{t('employer.newJob.onsite')}</SelectItem>
                    <SelectItem value="HYBRID">{t('employer.newJob.hybrid')}</SelectItem>
                    <SelectItem value="REMOTE">{t('employer.newJob.remote')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Job Description */}
          <Card>
            <CardHeader>
              <CardTitle>{t('employer.newJob.jobDescription')}</CardTitle>
              <CardDescription>{t('employer.newJob.jobDescriptionDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="description">{t('employer.newJob.description')} *</Label>
                <Textarea
                  id="description"
                  placeholder={t('employer.newJob.descriptionPlaceholder')}
                  rows={8}
                  {...register('description')}
                />
                {errors.description && (
                  <p className="flex items-center gap-1 text-sm text-destructive">
                    <AlertCircle className="h-3 w-3" />
                    {errors.description.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="requirements">{t('employer.newJob.requirements')} *</Label>
                <Textarea
                  id="requirements"
                  placeholder={t('employer.newJob.requirementsPlaceholder')}
                  rows={6}
                  {...register('requirements')}
                />
                {errors.requirements && (
                  <p className="flex items-center gap-1 text-sm text-destructive">
                    <AlertCircle className="h-3 w-3" />
                    {errors.requirements.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="benefits">{t('employer.newJob.benefits')}</Label>
                <Textarea
                  id="benefits"
                  placeholder={t('employer.newJob.benefitsPlaceholder')}
                  rows={4}
                  {...register('benefits')}
                />
              </div>
            </CardContent>
          </Card>

          {/* Compensation */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5" />
                {t('employer.newJob.compensation')}
              </CardTitle>
              <CardDescription>{t('employer.newJob.compensationDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="salaryMin">{t('employer.newJob.minSalary')}</Label>
                  <Input
                    id="salaryMin"
                    type="number"
                    placeholder="3000"
                    {...register('salaryMin', { valueAsNumber: true })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="salaryMax">{t('employer.newJob.maxSalary')}</Label>
                  <Input
                    id="salaryMax"
                    type="number"
                    placeholder="5000"
                    {...register('salaryMax', { valueAsNumber: true })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="currency">{t('employer.newJob.currency')}</Label>
                  <Select
                    onValueChange={(value) => setValue('currency', value)}
                    value={watchCurrency}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EUR">EUR</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="GBP">GBP</SelectItem>
                      <SelectItem value="CZK">CZK</SelectItem>
                      <SelectItem value="PLN">PLN</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              disabled={isSubmitting}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t('employer.editJob.saving') : t('employer.editJob.save')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
