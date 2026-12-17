'use client'

/**
 * Admin-only part of <EditableText> (lazy chunk): dashed outline on hover, click / Enter
 * opens an inline editor with Uložiť / Zrušiť / Obnoviť pôvodný text. Saves through
 * /api/admin/cms/texts (PUT = override, DELETE = back to the built-in text), shows the new
 * text optimistically, rolls back with an inline error on failure, then router.refresh().
 *
 * The component can sit inside a <Link>/<button>: every click and key press inside it is
 * kept from reaching the surrounding element, so editing never navigates.
 */

import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, SyntheticEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  CMS_TEXT_MAX_LENGTH,
  isMultilineCmsText,
  type EditableTextProps,
} from '@/lib/cms/text-keys'

type Local = { base: string; value: string; overridden: boolean }

const API = '/api/admin/cms/texts'

function stop(e: SyntheticEvent) {
  e.stopPropagation()
}

function stopAndPrevent(e: SyntheticEvent) {
  e.preventDefault()
  e.stopPropagation()
}

export default function EditableTextAdmin({
  cmsKey,
  value,
  defaultValue,
  locale,
  overridden,
}: EditableTextProps) {
  const t = useTranslations('cmsEditMode')
  const router = useRouter()
  // Optimistic value; dropped as soon as the server sends a different `value` (after refresh).
  const [local, setLocal] = useState<Local | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const triggerRef = useRef<HTMLSpanElement>(null)
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const refocusTrigger = useRef(false)

  const current = local && local.base === value ? local : { base: value, value, overridden }
  const multiline = isMultilineCmsText(cmsKey)

  useEffect(() => {
    if (editing) {
      fieldRef.current?.focus()
      fieldRef.current?.select()
    } else if (refocusTrigger.current) {
      refocusTrigger.current = false
      triggerRef.current?.focus()
    }
  }, [editing])

  function open() {
    setDraft(current.value)
    setError(null)
    setEditing(true)
  }

  function cancel() {
    refocusTrigger.current = true
    setEditing(false)
    setError(null)
  }

  function errorFor(status: number, code?: string): string {
    if (status === 503 || code === 'cms_not_migrated') return t('errors.notMigrated')
    if (status === 401 || status === 403) return t('errors.forbidden')
    if (status === 400) return t('errors.invalid', { max: CMS_TEXT_MAX_LENGTH })
    if (status === 429) return t('errors.rateLimited')
    return t('errors.failed')
  }

  async function write(next: Local, request: () => Promise<Response>) {
    const previous = local
    setLocal(next)
    refocusTrigger.current = true
    setEditing(false)
    setError(null)
    setBusy(true)
    let failure: string | null = null
    try {
      const res = await request()
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { code?: string }
        failure = errorFor(res.status, data.code)
      }
    } catch {
      failure = t('errors.network')
    }
    setBusy(false)
    if (failure) {
      // Roll back the optimistic text and reopen the editor with the draft + the reason.
      refocusTrigger.current = false
      setLocal(previous)
      setError(failure)
      setEditing(true)
      return
    }
    router.refresh()
  }

  function save() {
    const text = draft.trim()
    if (!text) {
      setError(t('errors.empty'))
      return
    }
    if (text.length > CMS_TEXT_MAX_LENGTH) {
      setError(t('errors.invalid', { max: CMS_TEXT_MAX_LENGTH }))
      return
    }
    if (text === current.value && current.overridden) {
      cancel()
      return
    }
    void write({ base: value, value: text, overridden: true }, () =>
      fetch(API, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: cmsKey, locale, value: text }),
      }),
    )
  }

  function reset() {
    const params = new URLSearchParams({ key: cmsKey, locale })
    void write({ base: value, value: defaultValue, overridden: false }, () =>
      fetch(`${API}?${params}`, { method: 'DELETE' }),
    )
  }

  function onFieldKeyDown(e: KeyboardEvent) {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      cancel()
    } else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      save()
    }
  }

  function onTriggerKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      stopAndPrevent(e)
      open()
    }
  }

  if (!editing) {
    return (
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-label={t('editAria', { text: current.value })}
        aria-busy={busy || undefined}
        data-cms-key={cmsKey}
        title={t('editHint')}
        onClick={(e: MouseEvent) => {
          stopAndPrevent(e)
          open()
        }}
        onKeyDown={onTriggerKeyDown}
        className={`cursor-text rounded-sm outline-dashed outline-2 outline-offset-4 outline-transparent transition-[outline-color] hover:outline-primary focus-visible:outline-primary ${
          busy ? 'opacity-60' : ''
        }`}
      >
        {current.value}
      </span>
    )
  }

  const fieldId = `cms-edit-${cmsKey.replace(/\./g, '-')}`
  const errorId = `${fieldId}-error`
  const fieldClass =
    'w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

  return (
    <span
      role="group"
      aria-label={t('editorLabel')}
      data-cms-editor={cmsKey}
      onClick={stopAndPrevent}
      onMouseDown={stop}
      onKeyDown={stop}
      className="relative z-40 my-1 inline-flex w-[min(36rem,85vw)] max-w-full flex-col gap-2 rounded-lg border bg-background p-3 text-left align-middle text-sm font-normal normal-case leading-normal tracking-normal text-foreground shadow-xl"
    >
      <label htmlFor={fieldId} className="text-xs font-medium text-muted-foreground">
        {t('fieldLabel')} <code className="text-[11px]">{cmsKey}</code>
      </label>
      {multiline ? (
        <textarea
          id={fieldId}
          ref={fieldRef}
          rows={3}
          maxLength={CMS_TEXT_MAX_LENGTH}
          value={draft}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onFieldKeyDown}
          className={fieldClass}
        />
      ) : (
        <input
          id={fieldId}
          ref={fieldRef}
          type="text"
          maxLength={CMS_TEXT_MAX_LENGTH}
          value={draft}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onFieldKeyDown}
          className={fieldClass}
        />
      )}
      {error && (
        <span id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {t('save')}
        </button>
        <button
          type="button"
          onClick={cancel}
          className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          {t('cancel')}
        </button>
        {current.overridden && (
          <button
            type="button"
            onClick={reset}
            disabled={busy}
            className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-50"
          >
            {t('reset')}
          </button>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {draft.length}/{CMS_TEXT_MAX_LENGTH}
        </span>
      </span>
      <span className="text-xs text-muted-foreground">
        {multiline ? t('shortcutsMultiline') : t('shortcutsSingle')}
      </span>
    </span>
  )
}
