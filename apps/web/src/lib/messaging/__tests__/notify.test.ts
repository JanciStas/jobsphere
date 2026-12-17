import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }))
vi.mock('@/lib/email', () => ({
  sendEmail,
  escapeHtml: (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    application: { findUnique: vi.fn() },
    message: { findMany: vi.fn() },
    userOrgRole: { findMany: vi.fn() },
    conversationRead: { upsert: vi.fn(), updateMany: vi.fn() },
    user: { findMany: vi.fn(), findUnique: vi.fn() },
  },
}))

import { prisma } from '@/lib/prisma'
import { notifyNewMessage, resolveOrgRecipients, resolveRecipients } from '../notify'

const p = prisma as any
const CONV = {
  conversationId: 'c1',
  applicationId: 'app-1',
  orgId: 'org-1',
  candidateUserId: 'cand',
}

beforeEach(() => {
  vi.clearAllMocks()
  p.application.findUnique.mockResolvedValue({
    assignedTo: null,
    job: { assignedRecruiterId: null, createdBy: 'creator' },
  })
  p.message.findMany.mockResolvedValue([])
  p.userOrgRole.findMany.mockResolvedValue([])
  p.conversationRead.upsert.mockResolvedValue({})
  p.conversationRead.updateMany.mockResolvedValue({ count: 1 })
  sendEmail.mockResolvedValue({ success: true })
})

describe('resolveOrgRecipients', () => {
  it('assignee first, plus colleagues who already wrote', async () => {
    p.application.findUnique.mockResolvedValue({
      assignedTo: 'assignee',
      job: { assignedRecruiterId: 'recruiter', createdBy: 'creator' },
    })
    p.message.findMany.mockResolvedValue([{ senderId: 'writer' }])
    p.userOrgRole.findMany.mockResolvedValue([
      { userId: 'assignee', role: 'RECRUITER' },
      { userId: 'recruiter', role: 'RECRUITER' },
      { userId: 'writer', role: 'HIRING_MANAGER' },
      { userId: 'admin', role: 'ORG_ADMIN' },
    ])
    const ids = (await resolveOrgRecipients(CONV)).map((r) => r.userId).sort()
    expect(ids).toEqual(['assignee', 'writer'])
  })

  it('skips former members and falls back to ORG_ADMINs', async () => {
    p.application.findUnique.mockResolvedValue({
      assignedTo: 'gone',
      job: { assignedRecruiterId: null, createdBy: 'gone-too' },
    })
    p.userOrgRole.findMany.mockResolvedValue([
      { userId: 'admin-a', role: 'ORG_ADMIN' },
      { userId: 'admin-b', role: 'ORG_ADMIN' },
    ])
    const ids = (await resolveOrgRecipients(CONV)).map((r) => r.userId).sort()
    expect(ids).toEqual(['admin-a', 'admin-b'])
  })

  it('agency members get the agency portal link', async () => {
    p.userOrgRole.findMany.mockResolvedValue([{ userId: 'creator', role: 'AGENCY' }])
    expect(await resolveOrgRecipients(CONV)).toEqual([{ userId: 'creator', portal: 'agency' }])
  })
})

describe('resolveRecipients', () => {
  it('org message goes to the candidate only, never to the sender', async () => {
    expect(await resolveRecipients({ ...CONV, senderId: 'creator' })).toEqual([
      { userId: 'cand', portal: 'candidate' },
    ])
  })

  it('candidate message goes to the org side without the sender', async () => {
    p.userOrgRole.findMany.mockResolvedValue([{ userId: 'creator', role: 'RECRUITER' }])
    const r = await resolveRecipients({ ...CONV, senderId: 'cand' })
    expect(r.map((x) => x.userId)).toEqual(['creator'])
  })
})

describe('notifyNewMessage', () => {
  const message = { id: 'm1', senderId: 'creator', kind: 'TEXT', body: '<b>Ahoj</b> https://x.sk' }

  beforeEach(() => {
    p.user.findMany.mockResolvedValue([
      { id: 'cand', email: 'cand@example.com', locale: 'sk', messageDigestMinutes: 30 },
    ])
    p.application.findUnique.mockImplementation(async (args: any) =>
      args.select.job?.select?.organization
        ? {
            job: { title: 'Vývojár', organization: { name: 'Acme' } },
            candidate: { user: { name: 'Jana' }, contacts: [] },
          }
        : { assignedTo: null, job: { assignedRecruiterId: null, createdBy: 'creator' } },
    )
    p.user.findUnique.mockResolvedValue({ name: 'Recruiter' })
  })

  it('first message: registers the recipient, claims and sends one escaped e-mail', async () => {
    await notifyNewMessage({ ...CONV, message })
    expect(p.conversationRead.upsert).toHaveBeenCalledTimes(1)
    expect(p.conversationRead.updateMany).toHaveBeenCalledWith({
      where: { conversationId: 'c1', userId: 'cand', lastEmailedAt: null },
      data: { lastEmailedAt: expect.any(Date) },
    })
    expect(sendEmail).toHaveBeenCalledTimes(1)
    const mail = sendEmail.mock.calls[0][0]
    expect(mail.to).toBe('cand@example.com')
    expect(mail.subject).toContain('Acme')
    expect(mail.html).not.toContain('<b>Ahoj</b>')
    expect(mail.html).toContain('&lt;b&gt;Ahoj&lt;/b&gt;')
    expect(mail.html).toContain('/sk/dashboard/messages?c=c1')
  })

  it('no e-mail once the recipient was already e-mailed (claim fails)', async () => {
    p.conversationRead.updateMany.mockResolvedValue({ count: 0 })
    await notifyNewMessage({ ...CONV, message })
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('digest 0 = never e-mail', async () => {
    p.user.findMany.mockResolvedValue([
      { id: 'cand', email: 'cand@example.com', locale: 'sk', messageDigestMinutes: 0 },
    ])
    await notifyNewMessage({ ...CONV, message })
    expect(p.conversationRead.updateMany).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('never throws', async () => {
    p.conversationRead.upsert.mockRejectedValue(new Error('db down'))
    await expect(notifyNewMessage({ ...CONV, message })).resolves.toBeUndefined()
  })
})
