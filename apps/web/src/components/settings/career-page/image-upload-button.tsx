'use client'

/** Upload one image through the career page upload route and hand back its URL. */

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { ImagePlus, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

import { CAREER_UPLOAD_URL } from './cover-image-field'

/** Translation key (namespace careerSections.upload) for a failed upload response. */
export function uploadErrorKey(code: string | undefined, status: number) {
  if (status === 429 || code === 'quota_exceeded') return 'quotaExceeded'
  if (code === 'too_large') return 'tooLarge'
  if (code === 'invalid_type') return 'invalidType'
  return 'failed'
}

interface ImageUploadButtonProps {
  onUploaded: (url: string) => void
  label?: string
  disabled?: boolean
}

export function ImageUploadButton({ onUploaded, label, disabled }: ImageUploadButtonProps) {
  const t = useTranslations('careerSections.upload')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await fetch(CAREER_UPLOAD_URL, { method: 'POST', body })
      const data = (await res.json().catch(() => ({}))) as { url?: string; code?: string }
      if (!res.ok || !data.url) {
        toast.error(t(uploadErrorKey(data.code, res.status)))
        return
      }
      onUploaded(data.url)
      toast.success(t('uploaded'))
    } catch {
      toast.error(t('failed'))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const text = uploading ? t('uploading') : label || t('upload')
  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={upload}
        tabIndex={-1}
        aria-hidden="true"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => fileRef.current?.click()}
        disabled={disabled || uploading}
      >
        {uploading ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <ImagePlus className="mr-2 h-4 w-4" />
        )}
        {text}
      </Button>
    </>
  )
}
