import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { homeWithoutOrganization, portalHome } from '@/lib/portal'

export default async function EmployerLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const session = await auth()

  // Require authentication
  if (!session?.user?.id) {
    redirect(`/${locale}/login/employer`)
  }

  // Require organization membership (employers only). Without one the user goes to their own
  // area — a candidate gets the dashboard with an explanation, an admin/freelancer their portal.
  if (!session?.user?.orgId) {
    const home = homeWithoutOrganization(session.user, locale)
    redirect(home === portalHome('candidate', locale) ? `${home}?error=no_organization` : home)
  }

  return <>{children}</>
}
