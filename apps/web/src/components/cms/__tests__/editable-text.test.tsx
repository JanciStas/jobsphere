/**
 * "Režim úprav": visitors and non-admins get plain text only; a global admin with edit mode
 * on can edit in place (PUT / DELETE /api/admin/cms/texts), sees the new text optimistically,
 * gets the old text back with an inline error on failure, and Escape cancels.
 */

import React from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { useSession, refresh, pathname } = vi.hoisted(() => ({
  useSession: vi.fn(),
  refresh: vi.fn(),
  pathname: { value: '/sk' },
}))

vi.mock('next-auth/react', () => ({ useSession }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: vi.fn() }),
  usePathname: () => pathname.value,
}))
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
  useLocale: () => 'sk',
}))
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

import { EditableText } from '../editable-text'
import { EditModeToggle, isAdminPath } from '../edit-mode-toggle'
import { EDIT_MODE_STORAGE_KEY, resetEditModeForTests, setEditMode } from '@/lib/cms/edit-mode'
import type { EditableTextProps } from '@/lib/cms/text-keys'

const PROPS: EditableTextProps = {
  cmsKey: 'homePage.gigs.title',
  value: 'Jednorazové úlohy',
  defaultValue: 'Jednorazové úlohy',
  locale: 'sk',
  overridden: false,
}

const fetchMock = vi.fn()
const asAdmin = () =>
  useSession.mockReturnValue({ data: { user: { id: 'a', isGlobalAdmin: true } } })
const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  resetEditModeForTests()
  pathname.value = '/sk'
  useSession.mockReturnValue({ data: null, status: 'unauthenticated' })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function openEditor(text = PROPS.value) {
  const trigger = await screen.findByRole('button', { name: `editAria:{"text":"${text}"}` })
  fireEvent.click(trigger)
  return screen.findByLabelText(/fieldLabel/)
}

describe('visitors and non-admins', () => {
  it('renders the plain text only, even with edit mode stored', () => {
    window.localStorage.setItem(EDIT_MODE_STORAGE_KEY, '1')
    const { container } = render(
      <h2>
        <EditableText {...PROPS} />
      </h2>,
    )
    expect(container.innerHTML).toBe('<h2>Jednorazové úlohy</h2>')

    useSession.mockReturnValue({ data: { user: { id: 'u', isGlobalAdmin: false } } })
    const second = render(<EditableText {...PROPS} />)
    expect(second.container.innerHTML).toBe('Jednorazové úlohy')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('the toggle is not rendered for non-admins', () => {
    useSession.mockReturnValue({ data: { user: { id: 'u', isGlobalAdmin: false } } })
    const { container } = render(<EditModeToggle />)
    expect(container.innerHTML).toBe('')
  })

  it('admins without edit mode still see plain text', () => {
    asAdmin()
    const { container } = render(<EditableText {...PROPS} />)
    expect(container.innerHTML).toBe('Jednorazové úlohy')
  })
})

describe('global admin in edit mode', () => {
  beforeEach(() => {
    asAdmin()
    setEditMode(true)
  })

  it('saves through PUT, shows the new text optimistically and refreshes the page', async () => {
    fetchMock.mockResolvedValue(json(201, { text: {} }))
    render(<EditableText {...PROPS} />)
    const field = await openEditor()
    fireEvent.change(field, { target: { value: '  Brigády a zákazky  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'save' }))

    expect(await screen.findByText('Brigády a zákazky')).toBeTruthy()
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/cms/texts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: 'homePage.gigs.title',
        locale: 'sk',
        value: 'Brigády a zákazky',
      }),
    })
  })

  it('a click inside a link opens the editor without navigating', async () => {
    render(
      <a href="/sk/gigs" data-testid="link">
        <EditableText {...PROPS} />
      </a>,
    )
    const trigger = await screen.findByRole('button')
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    act(() => {
      trigger.dispatchEvent(click)
    })
    expect(click.defaultPrevented).toBe(true)
    expect(await screen.findByLabelText(/fieldLabel/)).toBeTruthy()
  })

  it('rolls back and shows the cms_not_migrated error inline', async () => {
    fetchMock.mockResolvedValue(json(503, { code: 'cms_not_migrated' }))
    render(<EditableText {...PROPS} />)
    const field = await openEditor()
    fireEvent.change(field, { target: { value: 'Nový nadpis' } })
    fireEvent.click(screen.getByRole('button', { name: 'save' }))

    expect((await screen.findByRole('alert')).textContent).toBe('errors.notMigrated')
    // The editor is back with the draft; the page text is not replaced.
    expect((screen.getByLabelText(/fieldLabel/) as HTMLInputElement).value).toBe('Nový nadpis')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('shows a permission error for 403', async () => {
    fetchMock.mockResolvedValue(json(403, { error: 'Forbidden' }))
    render(<EditableText {...PROPS} />)
    const field = await openEditor()
    fireEvent.change(field, { target: { value: 'X' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect((await screen.findByRole('alert')).textContent).toBe('errors.forbidden')
  })

  it('does not send an empty text', async () => {
    render(<EditableText {...PROPS} />)
    const field = await openEditor()
    fireEvent.change(field, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'save' }))
    expect((await screen.findByRole('alert')).textContent).toBe('errors.empty')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('Escape cancels without saving and restores the text', async () => {
    render(<EditableText {...PROPS} />)
    const field = await openEditor()
    fireEvent.change(field, { target: { value: 'Neuložené' } })
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(await screen.findByRole('button', { name: /editAria/ })).toBeTruthy()
    expect(screen.queryByText('Neuložené')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('"Obnoviť pôvodný text" deletes the override and shows the built-in text', async () => {
    fetchMock.mockResolvedValue(json(200, { success: true, reset: true }))
    render(<EditableText {...PROPS} value="Vlastný nadpis" overridden />)
    await openEditor('Vlastný nadpis')
    fireEvent.click(screen.getByRole('button', { name: 'reset' }))

    expect(await screen.findByText('Jednorazové úlohy')).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/cms/texts?key=homePage.gigs.title&locale=sk',
      { method: 'DELETE' },
    )
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('the reset button is hidden when there is no override', async () => {
    render(<EditableText {...PROPS} />)
    await openEditor()
    expect(screen.queryByRole('button', { name: 'reset' })).toBeNull()
  })
})

describe('EditModeToggle', () => {
  it('admin: toggles edit mode, remembers it and links to the texts admin', async () => {
    asAdmin()
    render(
      <>
        <EditModeToggle />
        <EditableText {...PROPS} />
      </>,
    )
    const toggle = screen.getByRole('button', { name: /toggle/ })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(window.localStorage.getItem(EDIT_MODE_STORAGE_KEY)).toBe('1')
    expect(screen.getByRole('link', { name: 'allTexts' }).getAttribute('href')).toBe(
      '/sk/admin/content/texts?lang=sk',
    )
    expect(await screen.findByRole('button', { name: /editAria/ })).toBeTruthy()

    fireEvent.keyDown(toggle, { key: 'Escape' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(window.localStorage.getItem(EDIT_MODE_STORAGE_KEY)).toBeNull()
  })

  it('is hidden inside the admin area', () => {
    asAdmin()
    pathname.value = '/sk/admin/content/texts'
    const { container } = render(<EditModeToggle />)
    expect(container.innerHTML).toBe('')
    expect(isAdminPath('/en/admin')).toBe(true)
    expect(isAdminPath('/en/administrator-jobs')).toBe(false)
    expect(isAdminPath('/en/pricing')).toBe(false)
  })

  it('survives blocked localStorage', () => {
    asAdmin()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<EditModeToggle />)
    const toggle = screen.getByRole('button', { name: /toggle/ })
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    spy.mockRestore()
  })
})
