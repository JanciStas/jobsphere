/**
 * Maps an `Interview` row to the serializable shape the <InterviewActions> client component
 * takes. Deliberately an allow-list: internal fields (notes, invitedUserIds, createdBy, reminder
 * timestamps) never cross the server/client boundary — the candidate view relies on this.
 */
export interface InterviewActionsRow {
  id: string
  applicationId: string
  type: string
  status: string
  scheduledAt: Date
  durationMin: number | null
  location: string | null
  meetingUrl: string | null
}

export function toInterviewActionsData(row: InterviewActionsRow) {
  return {
    id: row.id,
    applicationId: row.applicationId,
    type: row.type,
    status: row.status,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMin: row.durationMin,
    location: row.location,
    meetingUrl: row.meetingUrl,
  }
}
