import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import {
  MAX_INVITES_PER_REQUEST,
  type InviteTeachersResult,
  type OrganizationInvitation,
  type OrganizationMember,
  type OrganizationMembers,
  type UserOrganization,
} from '@evalune/contracts'
import { Button, ConfirmDialog, Notice, PageHeader, Panel, Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { landingPath } from '@/features/auth/landing'
import { ContactPickerDialog } from '@/features/contacts/ContactPickerDialog'
import { useNotifications } from '@/features/notifications/NotificationsProvider'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useCurrentOrganization } from './current-organization'
import { InviteTeachersDialog } from './InviteTeachersDialog'
import { MembersTable, type MemberActions } from './MembersTable'
import { organizationsApi } from './organizations-api'

type Load = { status: 'loading' } | { status: 'ready'; data: OrganizationMembers } | { status: 'failed' }

type Pending = { kind: 'remove'; member: OrganizationMember } | { kind: 'transfer'; member: OrganizationMember } | null

/** /teacher/organization/members. */
export function MembersPage() {
  const { state } = useSession()
  const organization = useCurrentOrganization()
  if (state.status !== 'signed-in') return null

  const { user } = state.session
  if (user.role !== 'teacher') return <Navigate to={landingPath(user)} replace />

  if (!organization) return <Navigate to="/teacher/onboarding" replace />

  return <Members key={organization.id} organization={organization} />
}

function Members({ organization }: { organization: UserOrganization }) {
  const { refresh } = useSession()
  const { subscribe } = useNotifications()
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [inviting, setInviting] = useState(false)
  const [picking, setPicking] = useState(false)
  const [pending, setPending] = useState<Pending>(null)
  const isOwner = organization.role === 'owner'

  const reload = useCallback(async () => {
    try {
      setLoad({ status: 'ready', data: await organizationsApi.members(organization.id) })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status === 401) return
      if (e.status === 403 || e.status === 404) await refresh()
      setLoad({ status: 'failed' })
    }
  }, [organization.id, refresh])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'new' && event.item.type.startsWith('organization.')) void reload()
      }),
    [subscribe, reload],
  )

  async function run(change: () => Promise<unknown>, success: { title: string; body?: string }, failure: string) {
    try {
      await change()
      toast.show({ tone: 'success', ...success })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status !== 401) toast.show({ tone: 'error', title: failure, body: e.message })
    }
    await reload()
  }

  const actions: MemberActions = {
    onMakeOwner: (member) => setPending({ kind: 'transfer', member }),
    onRemove: (member) => setPending({ kind: 'remove', member }),
    onResend: (invitation: OrganizationInvitation) =>
      void run(() => organizationsApi.invite(organization.id, [invitation.email]), { title: 'Invite resent', body: invitation.email }, "The invite wasn't resent"),
    onRevoke: (invitation: OrganizationInvitation) =>
      void run(() => organizationsApi.revokeInvitation(organization.id, invitation.id), { title: 'Invite revoked', body: invitation.email }, "The invite wasn't revoked"),
  }

  async function confirmPending() {
    if (!pending) return
    const { member } = pending
    if (pending.kind === 'remove') {
      await run(() => organizationsApi.removeMember(organization.id, member.id), { title: 'Member removed', body: member.user.name }, "The member wasn't removed")
      return
    }
    await run(
      () => organizationsApi.transferOwnership(organization.id, member.id),
      { title: 'Ownership transferred', body: `${member.user.name} is now the Owner. You are a Member.` },
      "The Owner role wasn't handed over",
    )
    await refresh()
  }

  function onInvited(result: InviteTeachersResult) {
    const sent = result.invitations.length
    if (sent > 0) toast.show({ tone: 'success', title: `${sent} ${sent === 1 ? 'invite' : 'invites'} sent`, body: 'Invites expire in 7 days.' })
    if (result.alreadyMembers.length > 0) {
      toast.show({ tone: 'info', title: 'Already in the organization', body: result.alreadyMembers.join(', ') })
    }
    void reload()
  }

  function pickFromContacts() {
    setInviting(false)
    setPicking(true)
  }

  async function inviteContacts(userIds: string[]): Promise<boolean> {
    try {
      onInvited(await organizationsApi.inviteContacts(organization.id, userIds))
      return true
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status !== 401) toast.show({ tone: 'error', title: "The invites weren't sent", body: e.message })
      return false
    }
  }

  return (
    <>
      <title>Members · Evalune</title>
      <PageHeader
        eyebrow={organization.name}
        title="Members"
        description="The Owner manages members and settings. Every teacher manages only their own questions and exams."
        actions={isOwner && <Button variant="primary" icon="userPlus" onClick={() => setInviting(true)}>Invite teachers</Button>}
      />
      {!isOwner && (
        <div className="mb-4">
          <Notice tone="info" title="View only">You are a Member. Only the Owner can invite, remove or hand over the Owner role.</Notice>
        </div>
      )}
      <Panel padded={false}>
        <MembersContent load={load} actions={isOwner ? actions : null} onRetry={() => void reload()} />
      </Panel>

      {isOwner && (
        <>
          <InviteTeachersDialog
            organizationId={organization.id}
            open={inviting}
            onClose={() => setInviting(false)}
            onInvited={onInvited}
            onFromContacts={pickFromContacts}
          />
          <ContactPickerDialog
            open={picking}
            onClose={() => setPicking(false)}
            role="teacher"
            title="Invite teachers from contacts"
            description="Your contacts who are teachers. They join as Members once they accept."
            max={MAX_INVITES_PER_REQUEST}
            onInvite={inviteContacts}
          />
        </>
      )}
      <ConfirmDialog
        open={pending?.kind === 'remove'}
        onClose={() => setPending(null)}
        onConfirm={confirmPending}
        danger
        title={`Remove ${pending?.member.user.name ?? ''}?`}
        body="They lose access to this organization at once. Their questions and exams stay theirs, and their Evalune account is not affected."
        confirmLabel="Remove"
      />
      <ConfirmDialog
        open={pending?.kind === 'transfer'}
        onClose={() => setPending(null)}
        onConfirm={confirmPending}
        title={`Make ${pending?.member.user.name ?? ''} the Owner?`}
        body="They will manage members and settings. You will become a Member and manage only your own exams."
        confirmLabel="Make Owner"
      />
    </>
  )
}

function MembersContent({ load, actions, onRetry }: { load: Load; actions: MemberActions | null; onRetry: () => void }) {
  if (load.status === 'loading') {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-12 text-[14px] text-muted">
        <Spinner size={16} />
        Loading members…
      </div>
    )
  }
  if (load.status === 'failed') {
    return (
      <div className="p-5">
        <Notice tone="warning" title="The members couldn't be loaded" action={<Button size="sm" onClick={onRetry}>Retry</Button>}>
          Check your connection and try again.
        </Notice>
      </div>
    )
  }
  return <MembersTable members={load.data.members} invitations={load.data.invitations} actions={actions} />
}
