'use client'

/**
 * A whitelisted site text (CmsText) that a global admin can edit in place ("Režim úprav").
 *
 * Normal visitors get the plain text and nothing else: the editor UI is a lazily loaded
 * chunk that is only requested for a signed-in global admin with edit mode on. Public pages
 * stay statically cacheable — the admin check happens on the client via useSession(), and
 * every write is authorized again by /api/admin/cms/texts.
 */

import { lazy, Suspense } from 'react'
import type { EditableTextProps } from '@/lib/cms/text-keys'
import { useEditModeFlag, useIsGlobalAdmin } from '@/lib/cms/edit-mode'

const EditableTextAdmin = lazy(() => import('./editable-text-admin'))

export function EditableText(props: EditableTextProps) {
  const isAdmin = useIsGlobalAdmin()
  const editMode = useEditModeFlag()
  if (!isAdmin || !editMode) return <>{props.value}</>
  return (
    <Suspense fallback={<>{props.value}</>}>
      <EditableTextAdmin {...props} />
    </Suspense>
  )
}
