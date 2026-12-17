/**
 * Small helpers shared by the chat API routes.
 */

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rate-limit'

export type RouteContext = {
  params?: Record<string, string> | Promise<Record<string, string>>
}

/** Next 15 passes params as a Promise; tests pass a plain object. */
export async function readParam(context: RouteContext | undefined, name: string) {
  const params = await context?.params
  const value = params?.[name]
  return typeof value === 'string' && value.length > 0 && value.length <= 64 ? value : null
}

export const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 })
export const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

const CHAT_TABLES = /(Conversation|ConversationRead|Message|messageDigestMinutes)/

/** True when the messaging migration (20261217_messaging_interviews_regions) is not applied. */
export function isChatSchemaMissing(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { code?: unknown; message?: unknown; meta?: unknown }
  const text = `${typeof e.message === 'string' ? e.message : ''} ${JSON.stringify(e.meta ?? '')}`
  if (e.code === 'P2021' || e.code === 'P2022') return CHAT_TABLES.test(text)
  return /does not exist/i.test(text) && CHAT_TABLES.test(text)
}

/** 503 while the migration is missing, otherwise a logged 500. */
export function chatErrorResponse(label: string, error: unknown) {
  if (isChatSchemaMissing(error)) {
    return NextResponse.json(
      { error: 'Messaging is not available yet', code: 'CHAT_NOT_MIGRATED' },
      { status: 503 },
    )
  }
  logger.error(`Chat API failed: ${label}`, {
    error: error instanceof Error ? error.message : String(error),
  })
  return NextResponse.json({ error: 'Internal error' }, { status: 500 })
}

/**
 * Per-user limit for sending messages, in its own bucket (the generic `withRateLimit`
 * bucket is shared by every authenticated API call, including chat polling).
 */
export async function limitSending(userId: string): Promise<Response | null> {
  const result = await rateLimit({
    identifier: userId,
    limit: 30,
    window: 60,
    prefix: 'ratelimit:chat-send',
  })
  if (result.success) return null
  return NextResponse.json(
    { error: 'Too many messages, slow down', code: 'RATE_LIMITED' },
    { status: 429, headers: { 'Retry-After': '60' } },
  )
}
