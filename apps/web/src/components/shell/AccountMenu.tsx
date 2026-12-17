import { useNavigate } from 'react-router'
import { Avatar, Icon, Menu } from '@evalune/ui'
import type { CurrentUser } from '@evalune/contracts'
import { useTheme } from '@/lib/theme'
import { accountLinks } from './navigation'
import type { SignOutControls } from './useSignOut'

/** Admins have no contacts (A29), so they don't get the link. */
function accountLinksFor(user: CurrentUser) {
  return user.role === 'admin' ? accountLinks.filter((link) => link.to !== '/contacts') : accountLinks
}

export function AccountMenu({ user, roleLabel, signOut }: { user: CurrentUser; roleLabel: string; signOut: SignOutControls }) {
  const navigate = useNavigate()
  const { theme, setPreference } = useTheme()
  const themeItem = theme === 'dark'
    ? { label: 'Light mode', icon: 'sun' as const, onSelect: () => setPreference('light') }
    : { label: 'Dark mode', icon: 'moon' as const, onSelect: () => setPreference('dark') }
  return (
    <Menu
      label="Account menu"
      items={[
        ...accountLinksFor(user).map((link) => ({ label: link.label, icon: link.icon, onSelect: () => navigate(link.to) })),
        themeItem,
        { label: 'Sign out', icon: 'logout' as const, danger: true, disabled: signOut.signingOut, onSelect: () => void signOut.signOut() },
      ]}
      trigger={(props) => (
        <button
          {...props}
          type="button"
          aria-label={`Account menu, ${user.name}`}
          className="inline-flex h-10 items-center gap-2 rounded-lg pl-1 pr-2 hover:bg-canvas"
        >
          <Avatar name={user.name} src={user.avatarUrl} size={30} />
          <span className="hidden text-left leading-tight lg:block">
            <span className="block max-w-[10rem] truncate text-[13px] font-medium text-ink">{user.name}</span>
            <span className="block text-[12px] text-muted">{roleLabel}</span>
          </span>
          <Icon name="chevronD" size={14} className="text-muted" />
        </button>
      )}
    />
  )
}
