import type { OrganizationInvitation, OrganizationMember } from '@evalune/contracts'
import { Avatar, Chip, IconButton, Menu, type ChipTone, type IconName, type MenuItem } from '@evalune/ui'

export interface MemberActions {
  onMakeOwner: (member: OrganizationMember) => void
  onRemove: (member: OrganizationMember) => void
  onResend: (invitation: OrganizationInvitation) => void
  onRevoke: (invitation: OrganizationInvitation) => void
}

const STATES: Record<'active' | 'pending' | 'expired', { label: string; tone: ChipTone; icon: IconName }> = {
  active: { label: 'Active', tone: 'success', icon: 'check' },
  pending: { label: 'Invite pending', tone: 'info', icon: 'clock' },
  expired: { label: 'Invite expired', tone: 'warning', icon: 'clock' },
}

const joinedDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function MembersTable({ members, invitations, actions }: {
  members: OrganizationMember[]
  invitations: OrganizationInvitation[]
  actions: MemberActions | null
}) {
  return (
    <table className="w-full text-left text-[14px]">
        <caption className="sr-only">Teachers of the organization and invitations still waiting</caption>
        <thead className="border-b border-line text-meta uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="px-3 py-3 sm:px-5 font-medium">Teacher</th>
            <th scope="col" className="hidden px-3 py-3 font-medium sm:table-cell sm:px-5">Role</th>
            <th scope="col" className="hidden px-3 py-3 sm:px-5 font-medium sm:table-cell">Joined</th>
            <th scope="col" className="px-3 py-3 sm:px-5 font-medium">State</th>
            {actions && <th scope="col" className="px-3 py-3 sm:px-5"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {members.map((member) => (
            <tr key={member.id}>
              <PersonCell name={member.user.name} email={member.email} avatarUrl={member.user.avatarUrl} role={roleLabel(member.role)} />
              <td className="hidden whitespace-nowrap px-3 py-3 sm:table-cell sm:px-5">{roleLabel(member.role)}</td>
              <td className="hidden whitespace-nowrap px-3 py-3 sm:px-5 text-ink-2 sm:table-cell">{joinedDate.format(new Date(member.createdAt))}</td>
              <td className="whitespace-nowrap px-3 py-3 sm:px-5"><StateChip state="active" /></td>
              {actions && (
                <td className="px-3 py-3 sm:px-5 text-right">
                  {member.role === 'member' && (
                    <RowMenu
                      label={`Actions for ${member.user.name}`}
                      items={[
                        { label: 'Make Owner', icon: 'key', onSelect: () => actions.onMakeOwner(member) },
                        { label: 'Remove member', icon: 'trash', danger: true, onSelect: () => actions.onRemove(member) },
                      ]}
                    />
                  )}
                </td>
              )}
            </tr>
          ))}
          {invitations.map((invitation) => (
            <tr key={invitation.id}>
              <PersonCell name={invitation.email} email={null} avatarUrl={null} role="Member" />
              <td className="hidden whitespace-nowrap px-3 py-3 sm:table-cell sm:px-5">Member</td>
              <td className="hidden px-3 py-3 sm:px-5 text-muted sm:table-cell">—</td>
              <td className="whitespace-nowrap px-3 py-3 sm:px-5"><StateChip state={invitation.status === 'expired' ? 'expired' : 'pending'} /></td>
              {actions && (
                <td className="px-3 py-3 sm:px-5 text-right">
                  <RowMenu
                    label={`Actions for ${invitation.email}`}
                    items={[
                      { label: 'Resend invite', icon: 'send', onSelect: () => actions.onResend(invitation) },
                      { label: 'Revoke invite', icon: 'x', danger: true, onSelect: () => actions.onRevoke(invitation) },
                    ]}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
    </table>
  )
}

const roleLabel = (role: OrganizationMember['role']): string => (role === 'owner' ? 'Owner' : 'Member')

function PersonCell({ name, email, avatarUrl, role }: { name: string; email: string | null; avatarUrl: string | null; role: string }) {
  return (
    <td className="w-full max-w-0 px-3 py-3 sm:px-5">
      <span className="flex items-center gap-3">
        <Avatar name={name} src={avatarUrl} size={28} />
        <span className="min-w-0">
          <span className="block truncate font-medium text-ink">{name}</span>
          {email && <span className="block truncate text-meta text-muted">{email}</span>}
          <span className="block text-meta text-muted sm:hidden">{role}</span>
        </span>
      </span>
    </td>
  )
}

function StateChip({ state }: { state: keyof typeof STATES }) {
  const { label, tone, icon } = STATES[state]
  return <Chip tone={tone} icon={icon}>{label}</Chip>
}

function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  return (
    <Menu
      label={label}
      items={items}
      trigger={(props) => <IconButton {...props} icon="more" label={label} />}
    />
  )
}
