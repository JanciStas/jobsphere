'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { TeamMembersPanel } from '@/components/team-regions/team-members-panel'

export default function TeamManagementClient() {
  const { status } = useSession()
  const router = useRouter()
  const t = useTranslations('teamSettingsPage')

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login')
    }
  }, [status, router])

  return (
    <div className="container mx-auto py-10">
      <div className="mb-8">
        <h1 className="mb-2 text-3xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground">{t('subtitle')}</p>
      </div>
      <TeamMembersPanel />
    </div>
  )
}
