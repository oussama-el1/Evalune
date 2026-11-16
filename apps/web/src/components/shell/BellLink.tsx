import { Link } from 'react-router'
import { Icon, Tooltip } from '@evalune/ui'
import { useNotifications } from '@/features/notifications/NotificationsProvider'

/**
 * The top bar's Bell
 */
export function BellLink() {
  const { unreadCount } = useNotifications()
  const unread = unreadCount ?? 0
  return (
    <Tooltip label="Notifications">
      <Link
        to="/notifications"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-canvas hover:text-ink"
      >
        <Icon name="bell" size={20} />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-oxide px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-surface"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Link>
    </Tooltip>
  )
}
