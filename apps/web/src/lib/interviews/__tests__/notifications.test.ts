import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const { sendEmail, notify } = vi.hoisted(() => ({
  sendEmail: vi.fn(),
  notify: vi.fn(),
}))
vi.mock('@/lib/email', async () => {
  const actual = await vi.importActual<typeof import('@/lib/email')>('@/lib/email')
  return { escapeHtml: actual.escapeHtml, sendEmail }
})
vi.mock('@/lib/notifications', () => ({ notify }))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    interview: { findUnique: vi.fn() },
    user: { findMany: vi.fn() },
  },
}))

import { prisma } from '@/lib/prisma'
import {
  getInterviewTranslator,
  interviewChangedMaterially,
  normalizeLocale,
  notifyInterviewCanceled,
  notifyInterviewReminder,
  notifyInterviewScheduled,
  renderInterviewEmail,
  type InterviewEmailInput,
} from '../notifications'

const XSS = '<script>alert(1)</script>'

const baseInput: InterviewEmailInput = {
  kind: 'scheduled',
  audience: 'candidate',
  locale: 'sk',
  recipientName: 'Ján Novák',
  company: 'Acme s.r.o.',
  jobTitle: 'Backend vývojár',
  candidateName: 'Ján Novák',
  type: 'VIDEO',
  // 09:00 UTC = 10:00 in Bratislava (CET)
  scheduledAt: new Date('2026-12-18T09:00:00.000Z'),
  durationMin: 45,
  meetingUrl: 'https://meet.example.com/abc',
  notes: 'TAJNÁ INTERNÁ POZNÁMKA',
}

describe('renderInterviewEmail', () => {
  it('renders a Slovak VIDEO invitation with link, checklist and Bratislava time', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail(baseInput, t)
    expect(r.subject).toBe('Pozvánka na pohovor: Backend vývojár – Acme s.r.o.')
    expect(r.html).toContain('href="https://meet.example.com/abc"')
    expect(r.html).toContain('Otestujte si vopred kameru a mikrofón.')
    expect(r.html).toContain('Pripojte sa 5 minút pred začiatkom.')
    expect(r.html).toContain('Majte po ruke svoj životopis (CV).')
    expect(r.text).toContain('10:00')
    expect(r.text).toContain('45 min')
  })

  it('never puts internal notes into the candidate e-mail', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail(baseInput, t)
    expect(r.html).not.toContain('TAJNÁ')
    expect(r.text).not.toContain('TAJNÁ')
  })

  it('shows notes to internal attendees', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail({ ...baseInput, audience: 'internal' }, t)
    expect(r.html).toContain('TAJNÁ INTERNÁ POZNÁMKA')
  })

  it('escapes every user-supplied value', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail(
      {
        ...baseInput,
        type: 'ONSITE',
        recipientName: XSS,
        company: XSS,
        jobTitle: XSS,
        location: `Hlavná 1 ${XSS}`,
        receptionName: XSS,
      },
      t,
    )
    expect(r.html).not.toContain('<script>')
    expect(r.html).toContain('&lt;script&gt;')
    const internal = renderInterviewEmail(
      { ...baseInput, audience: 'internal', candidateName: XSS, notes: XSS },
      t,
    )
    expect(internal.html).not.toContain('<script>')
  })

  it('never links a non-http meeting URL', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail({ ...baseInput, meetingUrl: 'javascript:alert(1)' }, t)
    expect(r.html).not.toContain('javascript:')
  })

  it('keeps the subject on one line', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail({ ...baseInput, jobTitle: 'A\r\nBcc: x@evil.com' }, t)
    expect(r.subject).not.toMatch(/[\r\n]/)
  })

  it('renders ONSITE address, map link, what to bring and reception contact', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail(
      {
        ...baseInput,
        type: 'ONSITE',
        meetingUrl: null,
        location: 'Hlavná 1, Bratislava',
        receptionName: 'Eva Personalistka',
      },
      t,
    )
    expect(r.html).toContain('Hlavná 1, Bratislava')
    expect(r.html).toContain(
      'https://www.google.com/maps/search/?api=1&amp;query=Hlavn%C3%A1%201%2C%20Bratislava',
    )
    expect(r.html).toContain('doklad totožnosti')
    expect(r.html).toContain('Na recepcii sa ohláste u: Eva Personalistka.')
    expect(r.html).toContain('10 minút vopred')
    expect(r.html).not.toContain('kameru')
  })

  it('renders PHONE guidance with the candidate number', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail(
      { ...baseInput, type: 'PHONE', meetingUrl: null, candidatePhone: '+421 900 123 456' },
      t,
    )
    expect(r.html).toContain('vám zavoláme na číslo +421 900 123 456')
    expect(r.html).toContain('tichom mieste')
  })

  it('omits the joining details from a cancellation', async () => {
    const t = await getInterviewTranslator('sk')
    const r = renderInterviewEmail({ ...baseInput, kind: 'canceled' }, t)
    expect(r.subject).toContain('Pohovor zrušený')
    expect(r.html).not.toContain('meet.example.com')
    expect(r.html).not.toContain('kameru')
  })

  it('translates into the recipient locale', async () => {
    const t = await getInterviewTranslator('de')
    const r = renderInterviewEmail({ ...baseInput, locale: 'de' }, t)
    expect(r.subject).toContain('Einladung zum Vorstellungsgespräch')
    expect(r.html).toContain('Dezember')
  })

  it('falls back to Slovak for unknown locales', () => {
    expect(normalizeLocale('fr')).toBe('sk')
    expect(normalizeLocale(null)).toBe('sk')
    expect(normalizeLocale('en-GB')).toBe('en')
  })
})

describe('interviewChangedMaterially', () => {
  const before = {
    scheduledAt: new Date('2026-12-18T09:00:00Z'),
    durationMin: 45,
    type: 'VIDEO',
    location: null,
    meetingUrl: 'https://a',
  }
  it('detects time, type, location and link changes only', () => {
    expect(interviewChangedMaterially(before, { ...before })).toBe(false)
    expect(
      interviewChangedMaterially(before, {
        ...before,
        scheduledAt: new Date('2026-12-18T10:00:00Z'),
      }),
    ).toBe(true)
    expect(interviewChangedMaterially(before, { ...before, type: 'PHONE' })).toBe(true)
    expect(interviewChangedMaterially(before, { ...before, location: 'X' })).toBe(true)
    expect(interviewChangedMaterially(before, { ...before, meetingUrl: 'https://b' })).toBe(true)
  })
})

describe('notifyInterviewEvent', () => {
  const interviewRow = {
    id: 'int-1',
    orgId: 'org-1',
    type: 'VIDEO',
    status: 'SCHEDULED',
    scheduledAt: new Date('2026-12-18T09:00:00.000Z'),
    durationMin: 30,
    location: null,
    meetingUrl: 'https://meet.example.com/abc',
    createdBy: 'rec-1',
    invitedUserIds: ['col-1', 'outsider'],
    notes: 'TAJNÁ POZNÁMKA',
    createdAt: new Date('2026-12-10T00:00:00Z'),
    updatedAt: new Date('2026-12-10T00:00:10Z'),
    application: {
      id: 'app-1',
      job: { title: 'Backend vývojár', organization: { name: 'Acme' } },
      candidate: {
        userId: 'cand-user',
        user: {
          id: 'cand-user',
          email: 'jan@example.com',
          name: 'Ján',
          locale: 'sk',
          phone: null,
        },
        contacts: [
          { fullName: 'Ján Novák', email: 'jan2@example.com', phone: null, primaryLocale: null },
        ],
      },
    },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    sendEmail.mockResolvedValue({ success: true })
    vi.mocked(prisma.interview.findUnique).mockResolvedValue(interviewRow as any)
    // 'outsider' is filtered out by the org-membership condition in the query.
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: 'rec-1', email: 'rec@acme.sk', name: 'Eva', locale: 'en' },
      { id: 'col-1', email: 'col@acme.sk', name: 'Peter', locale: 'sk' },
    ] as any)
  })

  it('e-mails candidate and org attendees with an .ics invite; no notes for the candidate', async () => {
    const res = await notifyInterviewScheduled('int-1', { actorUserId: 'rec-1' })
    expect(res).toEqual({ sent: 3, failed: 0 })

    const where = vi.mocked(prisma.user.findMany).mock.calls[0][0]!.where as any
    expect(where.organizations).toEqual({ some: { orgId: 'org-1', deletedAt: null } })
    expect(where.id.in).toEqual(['rec-1', 'col-1', 'outsider'])

    const calls = sendEmail.mock.calls.map((c) => c[0])
    expect(calls.map((c) => c.to).sort()).toEqual(['col@acme.sk', 'jan@example.com', 'rec@acme.sk'])

    const candidateMail = calls.find((c) => c.to === 'jan@example.com')
    expect(candidateMail.html).not.toContain('TAJNÁ')
    expect(candidateMail.attachments[0].content).not.toContain('TAJN')
    expect(candidateMail.attachments[0].content).toContain('METHOD:REQUEST')
    expect(candidateMail.attachments[0].filename).toBe('interview.ics')
    expect(candidateMail.throwOnError).toBe(false)

    // Locale per recipient: the recruiter reads English.
    const recruiterMail = calls.find((c) => c.to === 'rec@acme.sk')
    expect(recruiterMail.subject).toContain('Interview invitation')
  })

  it('creates in-app notifications for everyone except the actor', async () => {
    await notifyInterviewScheduled('int-1', { actorUserId: 'rec-1' })
    const users = notify.mock.calls.map((c) => c[0].userId).sort()
    expect(users).toEqual(['cand-user', 'col-1'])
    expect(notify.mock.calls.every((c) => c[0].type === 'INTERVIEW_SCHEDULED')).toBe(true)
  })

  it('attaches a CANCEL calendar update on cancellation', async () => {
    await notifyInterviewCanceled('int-1')
    const mail = sendEmail.mock.calls[0][0]
    expect(mail.attachments[0].content).toContain('METHOD:CANCEL')
    expect(mail.attachments[0].contentType).toContain('method=CANCEL')
  })

  it('reminds everyone, including the creator', async () => {
    await notifyInterviewReminder('int-1', 'HOUR_BEFORE')
    expect(sendEmail).toHaveBeenCalledTimes(3)
    expect(notify).toHaveBeenCalledTimes(3)
  })

  it('falls back to the contact e-mail for candidates without an account', async () => {
    vi.mocked(prisma.interview.findUnique).mockResolvedValue({
      ...interviewRow,
      application: {
        ...interviewRow.application,
        candidate: { ...interviewRow.application.candidate, userId: null, user: null },
      },
    } as any)
    await notifyInterviewScheduled('int-1')
    expect(sendEmail.mock.calls.map((c) => c[0].to)).toContain('jan2@example.com')
  })

  it('never throws, even when sending or loading fails', async () => {
    sendEmail.mockRejectedValue(new Error('down'))
    await expect(notifyInterviewScheduled('int-1')).resolves.toEqual({ sent: 0, failed: 3 })
    vi.mocked(prisma.interview.findUnique).mockRejectedValue(new Error('db'))
    await expect(notifyInterviewScheduled('int-1')).resolves.toEqual({ sent: 0, failed: 0 })
  })

  it('does nothing for a missing interview', async () => {
    vi.mocked(prisma.interview.findUnique).mockResolvedValue(null)
    await notifyInterviewScheduled('nope')
    expect(sendEmail).not.toHaveBeenCalled()
  })
})
