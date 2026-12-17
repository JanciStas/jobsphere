'use client'

/**
 * Live preview of the (unsaved) sections, rendered with the same CareerSections component
 * as the public page. Text bodies are sanitized by /api/cms/preview — the exact HTML the
 * public page renders — debounced so typing does not flood the endpoint.
 */

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { CareerSections } from '@/components/career/career-sections'
import { parseStoredSections, type CareerSectionDraft } from '@/lib/career/sections'

const DEBOUNCE_MS = 600

interface SectionsPreviewProps {
  sections: CareerSectionDraft[]
  brandColor: string
}

export function SectionsPreview({ sections, brandColor }: SectionsPreviewProps) {
  const t = useTranslations('careerSections')
  const valid = useMemo(() => parseStoredSections(sections), [sections])
  const skipped = sections.length - valid.length
  const [textHtml, setTextHtml] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState(false)

  // Stable key of the text bodies, so editing a gallery does not re-render Markdown.
  const texts = useMemo(
    () => valid.flatMap((s) => (s.type === 'text' ? [{ id: s.id, body: s.body }] : [])),
    [valid],
  )
  const textsKey = JSON.stringify(texts)

  useEffect(() => {
    const list = JSON.parse(textsKey) as { id: string; body: string }[]
    if (list.length === 0) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const entries = await Promise.all(
          list.map(async ({ id, body }) => {
            const res = await fetch('/api/cms/preview', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ markdown: body }),
              signal: controller.signal,
            })
            if (!res.ok) throw new Error(String(res.status))
            const data = (await res.json()) as { html: string }
            return [id, data.html] as const
          }),
        )
        setTextHtml(Object.fromEntries(entries))
        setFailed(false)
      } catch (error) {
        if ((error as Error)?.name !== 'AbortError') setFailed(true)
      }
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [textsKey])

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('preview.hint')}</p>
      {skipped > 0 && <p className="text-sm text-amber-600">{t('preview.invalidSkipped')}</p>}
      {failed && <p className="text-sm text-destructive">{t('preview.failed')}</p>}
      <div className="space-y-10 rounded-lg border bg-background p-4 md:p-6">
        {valid.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">{t('preview.empty')}</p>
        ) : (
          <CareerSections
            sections={valid}
            brandColor={brandColor || null}
            textHtml={textHtml}
            fallbackAlt={(n) => t('galleryImageAltGeneric', { n })}
          />
        )}
      </div>
    </div>
  )
}
