import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(), escapeHtml: (s: string) => s }))

import { pickDigestRecipients, type DigestRow } from '../digest'

const NOW = new Date('2026-12-17T12:00:00Z')
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000)

function row(overrides: Partial<DigestRow> = {}): DigestRow {
  return {
    userId: 'u1',
    conversationId: 'c1',
    digestMinutes: 30,
    lastReadAt: null,
    lastEmailedAt: minutesAgo(45),
    messageSenderId: 'other',
    messageCreatedAt: minutesAgo(10),
    ...overrides,
  }
}

describe('pickDigestRecipients', () => {
  it('picks a user whose window elapsed and who has a new unread message', () => {
    expect(pickDigestRecipients(NOW, [row()])).toEqual([
      { userId: 'u1', conversations: [{ conversationId: 'c1', unreadCount: 1 }] },
    ])
  })

  it('skips while the digest window has not elapsed', () => {
    expect(pickDigestRecipients(NOW, [row({ lastEmailedAt: minutesAgo(20) })])).toEqual([])
    // exactly at the boundary is due
    expect(pickDigestRecipients(NOW, [row({ lastEmailedAt: minutesAgo(30) })])).toHaveLength(1)
  })

  it('skips messages already read', () => {
    expect(pickDigestRecipients(NOW, [row({ lastReadAt: minutesAgo(5) })])).toEqual([])
  })

  it('0 minutes = never e-mail', () => {
    expect(pickDigestRecipients(NOW, [row({ digestMinutes: 0 })])).toEqual([])
  })

  it('skips when nothing arrived since the last e-mail', () => {
    expect(
      pickDigestRecipients(NOW, [
        row({ lastEmailedAt: minutesAgo(60), messageCreatedAt: minutesAgo(90) }),
      ]),
    ).toEqual([])
  })

  it('ignores the user’s own messages', () => {
    expect(pickDigestRecipients(NOW, [row({ messageSenderId: 'u1' })])).toEqual([])
  })

  it('skips rows without a previous e-mail (the immediate e-mail handles those)', () => {
    expect(pickDigestRecipients(NOW, [row({ lastEmailedAt: null })])).toEqual([])
  })

  it('one digest per user over all conversations; old unread messages still count', () => {
    const picks = pickDigestRecipients(NOW, [
      row({ conversationId: 'c1', messageCreatedAt: minutesAgo(10) }),
      row({ conversationId: 'c1', messageCreatedAt: minutesAgo(50) }), // before last e-mail
      row({ conversationId: 'c2', messageCreatedAt: minutesAgo(3) }),
      row({ conversationId: 'c3', messageCreatedAt: minutesAgo(80) }), // nothing new
      row({ userId: 'u2', conversationId: 'c1', digestMinutes: 15, lastEmailedAt: minutesAgo(16) }),
    ])
    expect(picks).toEqual([
      {
        userId: 'u1',
        conversations: [
          { conversationId: 'c2', unreadCount: 1 },
          { conversationId: 'c1', unreadCount: 2 },
        ],
      },
      { userId: 'u2', conversations: [{ conversationId: 'c1', unreadCount: 1 }] },
    ])
  })
})
