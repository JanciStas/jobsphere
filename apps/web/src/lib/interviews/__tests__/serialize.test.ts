import { describe, it, expect } from 'vitest'
import { toInterviewActionsData } from '../serialize'

describe('toInterviewActionsData', () => {
  it('keeps only the public fields and serializes the date', () => {
    const row = {
      id: 'i1',
      applicationId: 'a1',
      orgId: 'o1',
      type: 'VIDEO',
      status: 'SCHEDULED',
      scheduledAt: new Date('2026-12-17T10:00:00.000Z'),
      durationMin: 45,
      location: null,
      meetingUrl: 'https://meet.example.com/x',
      notes: 'internal: weak on SQL',
      invitedUserIds: ['u2'],
      createdBy: 'u1',
    }
    expect(toInterviewActionsData(row)).toEqual({
      id: 'i1',
      applicationId: 'a1',
      type: 'VIDEO',
      status: 'SCHEDULED',
      scheduledAt: '2026-12-17T10:00:00.000Z',
      durationMin: 45,
      location: null,
      meetingUrl: 'https://meet.example.com/x',
    })
  })
})
