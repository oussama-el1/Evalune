import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { NotificationItem } from '@evalune/contracts'
import { Button, Icon, Panel, Spinner, cx } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { notificationsApi } from '@/features/notifications/notifications-api'
import { CATEGORY_ICON, notificationHref, timeAgo } from '@/features/notifications/notification-meta'
import { ApiError } from '@/lib/api'
import { ScrollFade } from './ScrollFade'

const ACTIVITY_ROWS = 20

type Load =
  | { status: 'loading' }
  | { status: 'ready'; items: NotificationItem[] }
  | { status: 'error' }

/** The teacher's latest notifications, newest first (decision E18). */
export function RecentActivityPanel({ className, bodyClassName }: { className: string; bodyClassName: string }) {
  const [attempt, setAttempt] = useState(0)
  const [load, setLoad] = useState<Load>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setLoad({ status: 'loading' })
    notificationsApi.list({ limit: ACTIVITY_ROWS }).then(
      (page) => { if (!cancelled) setLoad({ status: 'ready', items: page.items }) },
      (error: unknown) => {
        // A 401 is handled by the session: the page is replaced by the signed-out screen.
        if (cancelled || (error instanceof ApiError && error.status === 401)) return
        setLoad({ status: 'error' })
      },
    )
    return () => { cancelled = true }
  }, [attempt])

  const allLink = <LinkButton size="sm" variant="tertiary" to="/notifications">All notifications</LinkButton>
  return (
    <Panel title="Recent activity" padded={false} actions={allLink} className={className} bodyClassName={bodyClassName}>
      <ScrollFade className="flex-1">
        <ActivityContent load={load} onRetry={() => setAttempt((value) => value + 1)} />
      </ScrollFade>
    </Panel>
  )
}

function ActivityContent({ load, onRetry }: { load: Load; onRetry: () => void }) {
  if (load.status === 'loading') {
    return (
      <div role="status" className="flex items-center justify-center gap-2 px-5 py-8 text-[14px] text-muted">
        <Spinner size={16} /> Loading activity…
      </div>
    )
  }
  if (load.status === 'error') {
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-8 text-center text-[14px] text-muted">
        <p>The activity didn't load.</p>
        <Button size="sm" onClick={onRetry}>Retry</Button>
      </div>
    )
  }
  if (load.items.length === 0) {
    return <p className="px-5 py-8 text-center text-[14px] text-muted">No recent activity. Join requests, new members and other updates appear here.</p>
  }
  return (
    <ul className="divide-y divide-line">
      {load.items.map((item) => <ActivityRow key={item.id} item={item} />)}
    </ul>
  )
}

function ActivityRow({ item }: { item: NotificationItem }) {
  return (
    <li>
      <Link to={notificationHref(item)} className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-surface-2">
        <Icon name={CATEGORY_ICON[item.category]} size={16} className={cx('mt-0.5 shrink-0', item.read ? 'text-muted' : 'text-ever')} />
        <span className="min-w-0 flex-1 wrap-anywhere text-[14px] text-ink">{item.title}</span>
        <span className="shrink-0 font-mono text-meta text-muted">{timeAgo(item.createdAt)}</span>
      </Link>
    </li>
  )
}
