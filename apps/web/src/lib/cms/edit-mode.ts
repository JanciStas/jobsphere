'use client'

/**
 * "Režim úprav" (on-page text editing) client state: one boolean shared by the floating
 * toggle and every <EditableText>, remembered in localStorage. No provider needed.
 * Only meaningful for global admins — the API still enforces authorization on every write.
 */

import { useSyncExternalStore } from 'react'
import { useSession } from 'next-auth/react'

export const EDIT_MODE_STORAGE_KEY = 'jobsphere:cms-edit-mode'

const listeners = new Set<() => void>()
let memoryValue: boolean | null = null

function readStored(): boolean {
  if (memoryValue !== null) return memoryValue
  try {
    memoryValue = window.localStorage.getItem(EDIT_MODE_STORAGE_KEY) === '1'
  } catch {
    memoryValue = false
  }
  return memoryValue
}

export function setEditMode(on: boolean): void {
  memoryValue = on
  try {
    if (on) window.localStorage.setItem(EDIT_MODE_STORAGE_KEY, '1')
    else window.localStorage.removeItem(EDIT_MODE_STORAGE_KEY)
  } catch {
    // Private mode / blocked storage: keep the in-memory value for this page view.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Current edit-mode flag (always false during SSR, so the static HTML never changes). */
export function useEditModeFlag(): boolean {
  return useSyncExternalStore(subscribe, readStored, () => false)
}

/** True for a signed-in platform admin (User.isGlobalAdmin, exposed on the JWT session). */
export function useIsGlobalAdmin(): boolean {
  const { data } = useSession()
  return data?.user?.isGlobalAdmin === true
}

/** Test helper: forget the cached value so the next read hits localStorage again. */
export function resetEditModeForTests(): void {
  memoryValue = null
}
