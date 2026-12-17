'use client'

/**
 * Floating "Režim úprav" switch (bottom-right) for global admins on public pages. Turning it
 * on makes every <EditableText> on the page clickable; the state is remembered in
 * localStorage. Renders nothing for everyone else and inside the admin area.
 */

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { Pencil } from 'lucide-react'
import { setEditMode, useEditModeFlag, useIsGlobalAdmin } from '@/lib/cms/edit-mode'

/** The admin area has its own editors; the toggle is only for public pages. */
export function isAdminPath(pathname: string | null): boolean {
  return /^\/[a-z]{2}\/admin(\/|$)/.test(pathname ?? '')
}

export function EditModeToggle() {
  const isAdmin = useIsGlobalAdmin()
  const on = useEditModeFlag()
  const pathname = usePathname()
  const locale = useLocale()
  const t = useTranslations('cmsEditMode')

  if (!isAdmin || isAdminPath(pathname)) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2 print:hidden">
      {on && (
        <div
          id="cms-edit-mode-hint"
          role="status"
          className="w-80 max-w-full rounded-lg border bg-background p-3 text-sm text-foreground shadow-lg"
        >
          <p>{t('hint', { locale: locale.toUpperCase() })}</p>
          <Link
            href={`/${locale}/admin/content/texts?lang=${locale}`}
            className="mt-2 inline-block font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('allTexts')}
          </Link>
        </div>
      )}
      <button
        type="button"
        aria-pressed={on}
        aria-describedby={on ? 'cms-edit-mode-hint' : undefined}
        onClick={() => setEditMode(!on)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && on) setEditMode(false)
        }}
        className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
          on
            ? 'bg-primary text-primary-foreground hover:bg-primary/90'
            : 'border bg-background text-foreground hover:bg-muted'
        }`}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
        {t('toggle')}
        <span className="rounded-full bg-black/10 px-2 py-0.5 text-xs font-medium">
          {on ? t('on') : t('off')}
        </span>
      </button>
    </div>
  )
}
