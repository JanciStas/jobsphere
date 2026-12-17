/**
 * HTML for chat e-mails (first-message notice and digest). Every dynamic value is
 * escaped here; callers pass plain text.
 */

import { escapeHtml } from '@/lib/email'
import { messagesPath, type ChatPortal } from './constants'
import type { ChatLocale } from './i18n'

export function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '')
}

export function messagesUrl(locale: ChatLocale, portal: ChatPortal): string {
  return `${appBaseUrl()}/${locale}${messagesPath(portal)}`
}

export function conversationUrl(
  locale: ChatLocale,
  portal: ChatPortal,
  conversationId: string,
): string {
  return `${messagesUrl(locale, portal)}?c=${encodeURIComponent(conversationId)}`
}

export interface ChatEmailItem {
  title: string
  subtitle?: string
  snippet: string
  url: string
}

export function renderChatEmail(input: {
  heading: string
  intro: string
  items: ChatEmailItem[]
  ctaLabel: string
  ctaUrl: string
  footer: string
}): { html: string; text: string } {
  const items = input.items
    .map(
      (item) => `
        <div style="border:1px solid #e5e7eb;border-radius:8px;padding:12px 16px;margin:12px 0;background:#ffffff;">
          <p style="margin:0;font-weight:600;">${escapeHtml(item.title)}</p>
          ${item.subtitle ? `<p style="margin:2px 0 0;color:#6b7280;font-size:13px;">${escapeHtml(item.subtitle)}</p>` : ''}
          <p style="margin:8px 0 0;color:#374151;white-space:pre-wrap;">${escapeHtml(item.snippet)}</p>
          <p style="margin:8px 0 0;"><a href="${escapeHtml(item.url)}" style="color:#4f46e5;">${escapeHtml(input.ctaLabel)}</a></p>
        </div>`,
    )
    .join('')

  const html = `<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"></head>
  <body style="font-family:Arial,sans-serif;line-height:1.5;color:#111827;background:#f9fafb;margin:0;padding:24px;">
    <div style="max-width:600px;margin:0 auto;">
      <h1 style="font-size:20px;margin:0 0 12px;">${escapeHtml(input.heading)}</h1>
      <p style="margin:0 0 8px;">${escapeHtml(input.intro)}</p>
      ${items}
      <p style="margin:20px 0;">
        <a href="${escapeHtml(input.ctaUrl)}" style="display:inline-block;background:#4f46e5;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;">${escapeHtml(input.ctaLabel)}</a>
      </p>
      <p style="color:#6b7280;font-size:12px;">${escapeHtml(input.footer)}</p>
    </div>
  </body>
</html>`

  const text = [
    input.heading,
    '',
    input.intro,
    '',
    ...input.items.flatMap((i) => [
      i.title + (i.subtitle ? ` — ${i.subtitle}` : ''),
      i.snippet,
      i.url,
      '',
    ]),
    input.footer,
  ].join('\n')

  return { html, text }
}
