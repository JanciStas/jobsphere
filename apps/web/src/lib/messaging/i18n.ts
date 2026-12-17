/**
 * Translator for the `chat` namespace outside a request (e-mails, cron): the recipient's
 * locale, not the sender's, decides the language.
 */

import { createTranslator } from 'next-intl'

export const CHAT_LOCALES = ['sk', 'en', 'de', 'cs', 'pl'] as const
export type ChatLocale = (typeof CHAT_LOCALES)[number]

export const CHAT_TIME_ZONE = 'Europe/Bratislava'

export function normalizeLocale(locale: string | null | undefined): ChatLocale {
  const short = (locale ?? '').slice(0, 2).toLowerCase()
  return (CHAT_LOCALES as readonly string[]).includes(short) ? (short as ChatLocale) : 'sk'
}

type Messages = Record<string, unknown>

async function loadMessages(locale: ChatLocale): Promise<Messages> {
  switch (locale) {
    case 'en':
      return (await import('../../../messages/en.json')).default as Messages
    case 'de':
      return (await import('../../../messages/de.json')).default as Messages
    case 'cs':
      return (await import('../../../messages/cs.json')).default as Messages
    case 'pl':
      return (await import('../../../messages/pl.json')).default as Messages
    default:
      return (await import('../../../messages/sk.json')).default as Messages
  }
}

export type ChatTranslator = (key: string, values?: Record<string, string | number>) => string

export async function getChatTranslator(locale: string | null | undefined): Promise<{
  locale: ChatLocale
  t: ChatTranslator
}> {
  const resolved = normalizeLocale(locale)
  const messages = await loadMessages(resolved)
  const translator = createTranslator({
    locale: resolved,
    messages: messages as never,
    namespace: 'chat' as never,
    timeZone: CHAT_TIME_ZONE,
  })
  const t: ChatTranslator = (key, values) =>
    (translator as unknown as (k: string, v?: Record<string, string | number>) => string)(
      key,
      values,
    )
  return { locale: resolved, t }
}
