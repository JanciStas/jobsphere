'use client'

import { TeamMembersPanel } from '@/components/team-regions/team-members-panel'

/**
 * Settings → Team tab. Same panel as /employer/settings/team, so role, kraje and
 * invitation handling cannot drift apart between the two entry points.
 */
export function TeamTab() {
  return <TeamMembersPanel />
}
