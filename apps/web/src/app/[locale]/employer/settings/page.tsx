import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { resolveActiveMembership } from '@/lib/api-helpers'
import { TEAM_ADMIN_ROLE } from '@/lib/auth/member-scope'
import SettingsClient from './settings-client'

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string }
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'pageMetadata' })
  return {
    title: t('companySettings.title'),
    description: t('companySettings.description'),
  }
}

export default async function SettingsPage() {
  // Finding 2026-11-A1: branches CRUD and billing are ORG_ADMIN-only in the API; the
  // UI hides those actions for everyone else instead of letting them run into a 403.
  const session = await auth()
  const membership = session?.user?.id
    ? await resolveActiveMembership(session.user.id, session.user.activeOrgId)
    : null
  const isOrgAdmin = !!membership && membership.role === TEAM_ADMIN_ROLE

  return <SettingsClient isOrgAdmin={isOrgAdmin} />
}
