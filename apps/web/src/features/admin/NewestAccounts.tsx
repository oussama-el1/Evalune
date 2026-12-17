import { Link } from 'react-router'
import { Avatar, Chip } from '@evalune/ui'
import { formatShortDate, type AdminUser } from './api'
import { isNewAccount, roleLabel } from './AdminUsersList'

const DAY_MS = 24 * 60 * 60 * 1000

/** "Joined today", "Joined yesterday", "Joined 3 days ago", then the date. */
function joinedLabel(createdAt: string): string {
  const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / DAY_MS)
  if (days <= 0) return 'Joined today'
  if (days === 1) return 'Joined yesterday'
  if (days < 7) return `Joined ${days} days ago`
  return `Joined ${formatShortDate(createdAt)}`
}

/** The last sign-ups on the platform, newest first, each linking to its profile. */
export function NewestAccounts({ users }: { users: AdminUser[] }) {
  if (users.length === 0) {
    return <p className="px-5 py-6 text-[14px] text-muted">No accounts yet.</p>
  }

  return (
    <ul className="divide-y divide-line">
      {users.map((user) => (
        <li key={user.id}>
          <Link to={`/admin/users/${user.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2">
            <Avatar name={user.name} src={user.avatarUrl} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium text-ink">{user.name}</span>
              <span className="block truncate text-[13px] leading-[18px] text-muted">
                {roleLabel(user.role)} · {user.createdAt ? joinedLabel(user.createdAt) : user.email}
              </span>
            </span>
            {isNewAccount(user.createdAt) && <Chip tone="brand">New</Chip>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
