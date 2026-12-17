import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { candidateAreaRedirect } from '@/lib/portal'
import { CandidateShell } from './candidate-shell'

/**
 * Server-side auth guard (defense-in-depth) for the /dashboard segment.
 *
 * The app also protects these routes via middleware (apps/web/src/middleware.ts),
 * but CVE-2025-29927 demonstrated that Next.js middleware can be bypassed. This
 * layout enforces authentication inside the route tree so the guard runs even if
 * middleware is skipped. Mirrors the pattern in admin/layout.tsx and
 * employer/layout.tsx.
 *
 * /dashboard is the CANDIDATE area. Employer, agency and global-admin accounts
 * without a candidate profile are sent to their own portal home (OAuth sign-ins
 * skip the credentials portal check, and old links/callbacks still point here).
 * Dual-role users who also have a candidate profile keep access.
 */
export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const session = await auth()

  if (!session?.user?.id) {
    redirect(`/${locale}/login/candidate`)
  }

  const user = session.user
  // Fast path: a session with no org and no admin flag is a candidate — no DB round-trip.
  // Otherwise decide from LIVE data so a stale JWT can neither lock a user out nor loop.
  if (user.orgId || user.role || user.isGlobalAdmin) {
    const [candidate, memberships, dbUser] = await Promise.all([
      prisma.candidate.findFirst({ where: { userId: user.id }, select: { id: true } }),
      prisma.userOrgRole.findMany({
        where: { userId: user.id, deletedAt: null, organization: { deletedAt: null } },
        select: { role: true },
      }),
      prisma.user.findUnique({ where: { id: user.id }, select: { isGlobalAdmin: true } }),
    ])
    const target = candidateAreaRedirect(
      {
        hasCandidate: !!candidate,
        orgRoles: memberships.map((m) => m.role),
        isGlobalAdmin: dbUser?.isGlobalAdmin === true,
        activeRole: user.role ?? null,
      },
      locale,
    )
    if (target) redirect(target)
  }

  return <CandidateShell locale={locale}>{children}</CandidateShell>
}
