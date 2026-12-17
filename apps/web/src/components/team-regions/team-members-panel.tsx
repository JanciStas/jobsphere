'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Loader2, MoreHorizontal, Pencil, Send, Trash2, UserPlus, Users } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { InviteMemberDialog } from '@/components/settings/invite-member-dialog'
import { EditMemberDialog } from './edit-member-dialog'
import { roleLabel } from './role-select'
import { apiErrorMessage } from './api-error-message'

export interface TeamMember {
  userId: string
  role: string
  regions: string[]
  createdAt: string
  invitePending: boolean
  user: { id: string; name: string | null; email: string; avatar: string | null }
}

/**
 * Team screen: members with role, kraje and invitation status. Only the main
 * recruiter (ORG_ADMIN) gets the invite / edit / resend / remove actions — the
 * API refuses them for everyone else anyway.
 */
export function TeamMembersPanel() {
  const t = useTranslations('teamRegions')
  const { data: session } = useSession()
  const currentUserId = session?.user?.id
  const [loading, setLoading] = useState(true)
  const [members, setMembers] = useState<TeamMember[]>([])
  const [currentUserRole, setCurrentUserRole] = useState('')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editing, setEditing] = useState<TeamMember | null>(null)
  const [removing, setRemoving] = useState<TeamMember | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/organizations/current/members?limit=100')
      if (!response.ok) throw new Error()
      const data = await response.json()
      setMembers(data.members || [])
      setCurrentUserRole(data.currentUserRole || '')
    } catch {
      toast.error(t('loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    if (currentUserId) load()
  }, [currentUserId, load])

  const isAdmin = currentUserRole === 'ORG_ADMIN'

  const resend = async (member: TeamMember) => {
    try {
      const response = await fetch(
        `/api/organizations/current/members/${member.userId}/resend-invite`,
        { method: 'POST' },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiErrorMessage(t, data, 'resendFailed'))
      if (data.emailSent === false) toast.warning(t('inviteEmailFailed'))
      else toast.success(t('resent'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('resendFailed'))
    }
  }

  const remove = async () => {
    if (!removing) return
    try {
      const response = await fetch(`/api/organizations/current/members/${removing.userId}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error(t('removeFailed'))
      toast.success(t('removed'))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('removeFailed'))
    } finally {
      setRemoving(null)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                {t('title')}
              </CardTitle>
              <CardDescription>
                {t('subtitle')} {t('memberCount', { count: members.length })}
              </CardDescription>
            </div>
            {isAdmin && (
              <Button onClick={() => setInviteOpen(true)}>
                <UserPlus className="mr-2 h-4 w-4" />
                {t('invite')}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {!isAdmin && (
            <Alert className="mb-4">
              <AlertDescription>{t('adminOnly')}</AlertDescription>
            </Alert>
          )}
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('colMember')}</TableHead>
                  <TableHead>{t('colRole')}</TableHead>
                  <TableHead>{t('colRegions')}</TableHead>
                  <TableHead>{t('colStatus')}</TableHead>
                  {isAdmin && <TableHead className="text-right">{t('colActions')}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isAdmin ? 5 : 4}
                      className="py-8 text-center text-muted-foreground"
                    >
                      {t('empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  members.map((member) => {
                    const isSelf = member.userId === currentUserId
                    return (
                      <TableRow key={member.userId}>
                        <TableCell>
                          <div className="font-medium">
                            {member.user.name || member.user.email}
                            {isSelf && (
                              <Badge variant="outline" className="ml-2 text-xs">
                                {t('you')}
                              </Badge>
                            )}
                          </div>
                          {member.user.name && (
                            <div className="text-sm text-muted-foreground">{member.user.email}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={member.role === 'ORG_ADMIN' ? 'default' : 'secondary'}>
                            {roleLabel(t, member.role)}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[260px]">
                          {member.role === 'ORG_ADMIN' || member.regions.length === 0 ? (
                            <span className="text-sm text-muted-foreground">{t('allRegions')}</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {member.regions.map((code) => (
                                <Badge key={code} variant="outline">
                                  {t(`regionNames.${code}`)}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {member.invitePending ? (
                            <Badge variant="outline" className="border-amber-500 text-amber-700">
                              {t('statusPending')}
                            </Badge>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              {t('statusActive')}
                            </span>
                          )}
                        </TableCell>
                        {isAdmin && (
                          <TableCell className="text-right">
                            {!isSelf && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="sm" aria-label={t('colActions')}>
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => setEditing(member)}>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    {t('edit')}
                                  </DropdownMenuItem>
                                  {member.invitePending && (
                                    <DropdownMenuItem onClick={() => resend(member)}>
                                      <Send className="mr-2 h-4 w-4" />
                                      {t('resend')}
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() => setRemoving(member)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    {t('remove')}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {isAdmin && (
        <>
          <InviteMemberDialog
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            onSuccess={() => {
              setInviteOpen(false)
              load()
            }}
          />
          <EditMemberDialog
            member={editing}
            onOpenChange={(open) => !open && setEditing(null)}
            onSuccess={() => {
              setEditing(null)
              load()
            }}
          />
        </>
      )}

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('removeTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('removeConfirm', { name: removing?.user.name || removing?.user.email || '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={remove}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
