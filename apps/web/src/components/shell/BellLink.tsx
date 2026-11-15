import { Link } from 'react-router'
import { Icon, Tooltip } from '@evalune/ui'

/**
 * The top bar's bell, for now a plain link to the notification center.
 */
export function BellLink() {
  return (
    <Tooltip label="Notifications">
      <Link
        to="/notifications"
        aria-label="Notifications"
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-canvas hover:text-ink"
      >
        <Icon name="bell" size={20} />
      </Link>
    </Tooltip>
  )
}
