'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowLeft, Download, FileUp, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { templateCsv } from '@/lib/job-import/export'
import { IMPORT_MAX_ROWS } from '@/lib/job-import/constants'

type RowStatus = 'ok' | 'duplicate' | 'error'

interface PreviewRow {
  index: number
  status: RowStatus
  title: string
  externalId: string | null
  errors: string[]
  warnings: string[]
  existingStatus?: string
  job?: {
    city: string | null
    region: string | null
    employmentType: string
    workMode: string
    seniority: string
    salaryMin: number | null
    salaryMax: number | null
    salaryCurrency: string
  }
}

interface Preview {
  format: 'csv' | 'xml'
  rows: PreviewRow[]
  capacity: { limit: number | null; published: number; publishSlots: number | null }
  fits: { draft: number; publish: number }
}

interface CommitResult {
  created: number
  updated: number
  skipped: { index: number; reason: string }[]
}

const ENDPOINT = '/api/employer/jobs/import'

export default function JobImportClient({ locale }: { locale: string }) {
  const t = useTranslations('jobImport')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [mode, setMode] = useState<'draft' | 'publish'>('draft')
  const [result, setResult] = useState<CommitResult | null>(null)

  const importable = useMemo(
    () => (preview?.rows ?? []).filter((r) => r.status !== 'error').map((r) => r.index),
    [preview],
  )

  const counts = useMemo(() => {
    const c = { ok: 0, duplicate: 0, error: 0 }
    for (const r of preview?.rows ?? []) c[r.status]++
    return c
  }, [preview])

  function fileErrorMessage(code: string | undefined) {
    const known = [
      'tooLarge',
      'tooManyRows',
      'empty',
      'unsupportedFormat',
      'malformedCsv',
      'malformedXml',
      'doctypeNotAllowed',
      'unknownEntity',
      'unknownRoot',
      'noTitleColumn',
    ]
    return code && known.includes(code)
      ? t(`fileErrors.${code}`, { max: IMPORT_MAX_ROWS })
      : t('fileErrors.generic')
  }

  async function send(fields: Record<string, string>) {
    if (!file) return null
    const body = new FormData()
    body.append('file', file)
    for (const [k, v] of Object.entries(fields)) body.append(k, v)
    const res = await fetch(ENDPOINT, { method: 'POST', body })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setFileError(
        res.status === 403
          ? t('fileErrors.forbidden')
          : res.status === 429
            ? t('fileErrors.rateLimited')
            : fileErrorMessage(data.code),
      )
      return null
    }
    return data
  }

  async function loadPreview() {
    setBusy(true)
    setFileError(null)
    setResult(null)
    setPreview(null)
    try {
      const data = (await send({ action: 'preview' })) as Preview | null
      if (data) {
        setPreview(data)
        setSelected(new Set(data.rows.filter((r) => r.status !== 'error').map((r) => r.index)))
      }
    } catch {
      setFileError(t('fileErrors.generic'))
    } finally {
      setBusy(false)
    }
  }

  async function commit() {
    if (selected.size === 0) return
    setBusy(true)
    setFileError(null)
    try {
      const data = (await send({
        action: 'commit',
        mode,
        rows: JSON.stringify([...selected].sort((a, b) => a - b)),
      })) as CommitResult | null
      if (data) {
        setResult(data)
        setPreview(null)
        setSelected(new Set())
      }
    } catch {
      setFileError(t('fileErrors.generic'))
    } finally {
      setBusy(false)
    }
  }

  function downloadTemplate() {
    const blob = new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'jobsphere-import-sablona.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  function toggle(index: number, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(index)
      else next.delete(index)
      return next
    })
  }

  const allSelected = importable.length > 0 && importable.every((i) => selected.has(i))
  const fits = preview ? (mode === 'publish' ? preview.fits.publish : preview.fits.draft) : 0

  function statusBadge(r: PreviewRow) {
    if (r.status === 'error') return <Badge variant="destructive">{t('status.error')}</Badge>
    if (r.status === 'duplicate') return <Badge variant="secondary">{t('status.duplicate')}</Badge>
    return <Badge>{t('status.ok')}</Badge>
  }

  function salary(j: NonNullable<PreviewRow['job']>) {
    if (j.salaryMin === null && j.salaryMax === null) return '—'
    return `${j.salaryMin ?? '…'} – ${j.salaryMax ?? '…'} ${j.salaryCurrency}`
  }

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <Link
        href={`/${locale}/employer`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('back')}
      </Link>
      <h1 className="mb-2 text-3xl font-bold">{t('title')}</h1>
      <p className="mb-6 text-muted-foreground">{t('subtitle')}</p>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t('upload.title')}</CardTitle>
            <CardDescription>{t('upload.description', { max: IMPORT_MAX_ROWS })}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="file"
                accept=".csv,.xml,.txt,text/csv,application/xml,text/xml"
                aria-label={t('upload.fileLabel')}
                className="block w-full text-sm file:mr-4 file:rounded-md file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-medium file:text-primary-foreground"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null)
                  setPreview(null)
                  setResult(null)
                  setFileError(null)
                }}
              />
              <Button onClick={loadPreview} disabled={!file || busy}>
                {busy && !preview ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="mr-2 h-4 w-4" />
                )}
                {t('upload.preview')}
              </Button>
            </div>
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="mr-2 h-4 w-4" />
              {t('upload.template')}
            </Button>
            {fileError && (
              <Alert variant="destructive">
                <AlertDescription>{fileError}</AlertDescription>
              </Alert>
            )}
            {result && (
              <Alert>
                <AlertDescription>
                  <p className="font-medium">
                    {t('result.summary', { created: result.created, updated: result.updated })}
                  </p>
                  {result.skipped.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-sm">
                      {result.skipped.map((s) => (
                        <li key={s.index}>
                          {t('result.skippedRow', {
                            row: s.index + 1,
                            reason: t(`skipReasons.${s.reason}`),
                          })}
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link href={`/${locale}/employer`} className="mt-2 inline-block underline">
                    {t('result.goToJobs')}
                  </Link>
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('help.title')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>{t('help.intro')}</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>{t('help.step1')}</li>
              <li>{t('help.step2')}</li>
              <li>{t('help.step3')}</li>
              <li>{t('help.step4')}</li>
            </ol>
            <p>{t('help.columns')}</p>
            <p>{t('help.legal')}</p>
          </CardContent>
        </Card>
      </div>

      {preview && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>{t('preview.title')}</CardTitle>
            <CardDescription>
              {t('preview.counts', {
                total: preview.rows.length,
                ok: counts.ok,
                duplicate: counts.duplicate,
                error: counts.error,
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm">
              {preview.capacity.limit === null
                ? t('capacity.unlimited')
                : t('capacity.limited', {
                    published: preview.capacity.published,
                    limit: preview.capacity.limit,
                  })}{' '}
              {t('capacity.fits', { draft: preview.fits.draft, publish: preview.fits.publish })}
            </p>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label={t('preview.selectAll')}
                        checked={allSelected}
                        onCheckedChange={(v) => setSelected(v ? new Set(importable) : new Set())}
                      />
                    </TableHead>
                    <TableHead>#</TableHead>
                    <TableHead>{t('preview.colTitle')}</TableHead>
                    <TableHead>{t('preview.colLocation')}</TableHead>
                    <TableHead>{t('preview.colType')}</TableHead>
                    <TableHead>{t('preview.colSalary')}</TableHead>
                    <TableHead>{t('preview.colStatus')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.map((r) => (
                    <TableRow key={r.index} className={r.status === 'error' ? 'opacity-70' : ''}>
                      <TableCell>
                        <Checkbox
                          aria-label={t('preview.selectRow', { row: r.index + 1 })}
                          disabled={r.status === 'error'}
                          checked={selected.has(r.index)}
                          onCheckedChange={(v) => toggle(r.index, Boolean(v))}
                        />
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.index + 1}</TableCell>
                      <TableCell className="max-w-xs">
                        <div className="truncate font-medium">{r.title || '—'}</div>
                        {r.externalId && (
                          <div className="truncate text-xs text-muted-foreground">
                            {r.externalId}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {r.job ? [r.job.city, r.job.region].filter(Boolean).join(', ') || '—' : '—'}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.job
                          ? `${t(`employmentTypes.${r.job.employmentType}`)} · ${t(`workModes.${r.job.workMode}`)}`
                          : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {r.job ? salary(r.job) : '—'}
                      </TableCell>
                      <TableCell className="space-y-1">
                        {statusBadge(r)}
                        {r.errors.map((e) => (
                          <div key={e} className="text-xs text-destructive">
                            {t(`rowErrors.${e}`)}
                          </div>
                        ))}
                        {r.warnings.map((w) => (
                          <div key={w} className="text-xs text-muted-foreground">
                            {t(`warnings.${w}`)}
                          </div>
                        ))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <RadioGroup
              value={mode}
              onValueChange={(v) => setMode(v as 'draft' | 'publish')}
              className="gap-2"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="draft" id="mode-draft" />
                <Label htmlFor="mode-draft">{t('mode.draft')}</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="publish" id="mode-publish" />
                <Label htmlFor="mode-publish">{t('mode.publish')}</Label>
              </div>
            </RadioGroup>

            {selected.size > fits && (
              <p className="text-sm text-amber-600">
                {t('capacity.overLimit', { selected: selected.size, fits })}
              </p>
            )}

            <Button onClick={commit} disabled={busy || selected.size === 0}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === 'publish'
                ? t('actions.importPublish', { count: selected.size })
                : t('actions.importDrafts', { count: selected.size })}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
