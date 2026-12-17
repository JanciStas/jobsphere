'use client'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ProfileTab } from '@/components/settings/profile-tab'
import { TeamTab } from '@/components/settings/team-tab'
import { BranchesTab } from '@/components/settings/branches-tab'
import { BillingTab } from '@/components/settings/billing-tab'
import { NotificationsTab } from '@/components/settings/notifications-tab'
import { CareerPageTab } from '@/components/settings/career-page-tab'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

export default function SettingsClient({ isOrgAdmin = false }: { isOrgAdmin?: boolean }) {
  const params = useParams()
  const locale = params.locale as string
  const t = useTranslations('employer')
  const tp = useTranslations('employerPages')

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="container mx-auto max-w-6xl px-4 py-8">
        {/* Back Button */}
        <Button variant="ghost" asChild className="mb-6">
          <Link href={`/${locale}/employer`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {tp('backToDashboard')}
          </Link>
        </Button>

        <div className="mb-8">
          <h1 className="mb-2 text-3xl font-bold">{t('companySettings')}</h1>
          <p className="text-muted-foreground">{tp('settingsDescription')}</p>
        </div>

        <Tabs defaultValue="profile" className="space-y-6">
          <TabsList
            className={`grid w-full grid-cols-3 lg:w-auto ${isOrgAdmin ? 'sm:grid-cols-6' : 'sm:grid-cols-5'}`}
          >
            <TabsTrigger value="profile">{t('settingsTabs.profile')}</TabsTrigger>
            <TabsTrigger value="team">{t('settingsTabs.team')}</TabsTrigger>
            <TabsTrigger value="branches">{t('branches')}</TabsTrigger>
            {/* Billing (subscription, invoices) is ORG_ADMIN-only — finding 2026-11-A1. */}
            {isOrgAdmin && <TabsTrigger value="billing">{t('settingsTabs.billing')}</TabsTrigger>}
            <TabsTrigger value="notifications">{t('settingsTabs.notifications')}</TabsTrigger>
            <TabsTrigger value="career">{t('careerPageTab')}</TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <ProfileTab />
          </TabsContent>

          <TabsContent value="team">
            <TeamTab />
          </TabsContent>

          <TabsContent value="branches">
            <BranchesTab canManage={isOrgAdmin} />
          </TabsContent>

          {isOrgAdmin && (
            <TabsContent value="billing">
              <BillingTab />
            </TabsContent>
          )}

          <TabsContent value="notifications">
            <NotificationsTab />
          </TabsContent>

          <TabsContent value="career">
            <CareerPageTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
