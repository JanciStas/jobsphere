import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { LinkifiedText } from '../linkified-text'

describe('LinkifiedText', () => {
  it('renders HTML in messages as text, never as markup', () => {
    const { container } = render(
      <LinkifiedText text={'<img src=x onerror="alert(1)"><script>alert(2)</script>'} />,
    )
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<script>alert(2)</script>')
  })

  it('links http(s) URLs with safe rel and new tab', () => {
    const { container } = render(<LinkifiedText text="Viac na https://jobsphere.eu/sk/jobs." />)
    const a = container.querySelector('a')
    expect(a?.getAttribute('href')).toBe('https://jobsphere.eu/sk/jobs')
    expect(a?.getAttribute('rel')).toBe('noopener noreferrer nofollow')
    expect(a?.getAttribute('target')).toBe('_blank')
  })

  it('does not link javascript: URLs', () => {
    const { container } = render(<LinkifiedText text="javascript:alert(1)" />)
    expect(container.querySelector('a')).toBeNull()
  })
})
