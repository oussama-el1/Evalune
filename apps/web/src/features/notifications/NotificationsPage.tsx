import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { NotificationFilter, NotificationItem } from '@evalune/contracts'
import { Button, cx, EmptyState, Icon, PageHeader, Panel, Segmented, Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { CATEGORY_ICON, notificationHref, timeAgo } from './notification-meta'
import { notificationsApi } from './notifications-api'
import { useNotifications } from './NotificationsProvider'

const PAGE_SIZE = 20

const TABS: { value: NotificationFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'alerts', label: 'Alerts' },
  { value: 'updates', label: 'Updates' },
]

const EMPTY: Record<NotificationFilter, { title: string; body: string }> = {
  all: { title: 'Nothing here yet', body: 'Notifications about your exams, invitations and results will appear here.' },
  unread: { title: "You're up to date", body: 'You have read everything. New notifications will appear here.' },
  alerts: { title: 'No alerts', body: 'Integrity alerts and other urgent messages will appear here.' },
  updates: { title: 'No updates', body: 'Invitations, results and other updates will appear here.' },
}

/** Does a notification belong in this tab? The same rules as the server (notifications.service.ts). */
function belongsTo(filter: NotificationFilter, item: NotificationItem): boolean {
  if (filter === 'unread') return !item.read
  if (filter === 'alerts') return item.category === 'alert'
  if (filter === 'updates') return item.category !== 'alert'
  return true
}

function filterFrom(value: string | null): NotificationFilter {
  return TABS.some((tab) => tab.value === value) ? (value as NotificationFilter) : 'all'
}

type List =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; items: NotificationItem[]; nextCursor: string | null }

export function NotificationsPage() {
  const { unreadCount, changeUnread, subscribe } = useNotifications()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const filter = filterFrom(params.get('filter'))
  const [list, setList] = useState<List>({ phase: 'loading' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreFailed, setMoreFailed] = useState(false)
  const [focusFrom, setFocusFrom] = useState<number | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const request = useRef(0)
  const unread = unreadCount ?? 0

  const loadFirst = useCallback(async ({ quiet = false }: { quiet?: boolean } = {}) => {
    const current = ++request.current
    if (!quiet) setList({ phase: 'loading' })
    setMoreFailed(false)
    try {
      const page = await notificationsApi.list({ filter, limit: PAGE_SIZE })
      if (current === request.current) setList({ phase: 'ready', items: page.items, nextCursor: page.nextCursor })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (current === request.current && e.status !== 401) setList({ phase: 'error' })
    }
  }, [filter])

  useEffect(() => {
    void loadFirst()
  }, [loadFirst])

  // Live: a new notification on top.
  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'reconnected') return void loadFirst({ quiet: true })
        if (event.type !== 'new' || !belongsTo(filter, event.item)) return
        setList((current) =>
          current.phase === 'ready'
            ? { ...current, items: [event.item, ...current.items.filter((item) => item.id !== event.item.id)] }
            : current,
        )
      }),
    [subscribe, filter, loadFirst],
  )

  useEffect(() => {
    if (focusFrom === null) return
    listRef.current?.querySelectorAll<HTMLAnchorElement>(':scope > li > a')[focusFrom]?.focus()
    setFocusFrom(null)
  }, [focusFrom])

  async function loadMore() {
    if (list.phase !== 'ready' || !list.nextCursor || loadingMore) return
    const current = request.current
    setLoadingMore(true)
    setMoreFailed(false)
    try {
      const page = await notificationsApi.list({ filter, cursor: list.nextCursor, limit: PAGE_SIZE })
      if (current !== request.current) return
      const known = new Set(list.items.map((item) => item.id))
      const added = page.items.filter((item) => !known.has(item.id)) // a live one may already be there
      setList({ phase: 'ready', items: [...list.items, ...added], nextCursor: page.nextCursor })
      if (added.length > 0) setFocusFrom(list.items.length)
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status !== 401) setMoreFailed(true)
    } finally {
      setLoadingMore(false)
    }
  }

  function chooseTab(next: NotificationFilter) {
    setParams(next === 'all' ? {} : { filter: next }, { replace: true })
  }

  function setRead(ids: Set<string> | 'all', read: boolean) {
    setList((current) =>
      current.phase === 'ready'
        ? { ...current, items: current.items.map((item) => (ids === 'all' || ids.has(item.id) ? { ...item, read } : item)) }
        : current,
    )
  }

  /** Optimistic: shown read at once, put back (and said) if the server refuses. */
  async function markRead(item: NotificationItem) {
    if (item.read) return
    setRead(new Set([item.id]), true)
    changeUnread(-1)
    try {
      await notificationsApi.markRead(item.id)
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      setRead(new Set([item.id]), false)
      changeUnread(+1)
      toast.show({ tone: 'error', title: "Couldn't mark it as read", body: e.message })
    }
  }

  async function markAll() {
    if (unread === 0) return
    const before = list
    const count = unread
    setRead('all', true)
    changeUnread(-count)
    try {
      await notificationsApi.markAllRead()
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      setList(before)
      changeUnread(+count)
      toast.show({ tone: 'error', title: "Couldn't mark them as read", body: e.message })
    }
  }

  return (
    <>
      <title>Notifications · Evalune</title>
      <PageHeader
        title="Notifications"
        description="Every create, update and delete that concerns you."
        actions={
          // aria-disabled, not disabled: a disabled button would drop the keyboard focus.
          <Button
            icon="check"
            onClick={() => void markAll()}
            aria-disabled={unread === 0 || undefined}
            className={cx(unread === 0 && 'cursor-default opacity-50')}
          >
            Mark all as read
          </Button>
        }
      />
      <Panel padded={false}>
        <div className="border-b border-line p-4">
          <Segmented label="Filter notifications" options={TABS} value={filter} onChange={chooseTab} />
        </div>

        {list.phase === 'loading' && (
          <p role="status" className="flex items-center justify-center gap-2 px-5 py-12 text-meta text-muted">
            <Spinner /> Loading…
          </p>
        )}
        {list.phase === 'error' && (
          <div className="px-5 py-10 text-center text-[14px] text-muted">
            <p role="alert">Couldn't load your notifications.</p>
            <Button size="sm" className="mt-3" onClick={() => void loadFirst()}>Try again</Button>
          </div>
        )}
        {list.phase === 'ready' && list.items.length === 0 && (
          <div className="p-6">
            <EmptyState title={EMPTY[filter].title} body={EMPTY[filter].body} />
          </div>
        )}
        {list.phase === 'ready' && list.items.length > 0 && (
          <>
            <ul ref={listRef} className="divide-y divide-line">
              {list.items.map((item) => (
                <li key={item.id}>
                  <Link
                    to={notificationHref(item)}
                    onClick={() => void markRead(item)}
                    className="flex w-full items-start gap-4 px-5 py-4 text-left hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
                  >
                    <Icon name={CATEGORY_ICON[item.category]} className={cx('mt-0.5 shrink-0', item.category === 'alert' ? 'text-oxide' : 'text-ever')} />
                    <span className="min-w-0 flex-1">
                      {/* Real spaces between the parts keep them apart in the link's spoken name. */}
                      {!item.read && <><span className="sr-only">Unread:</span>{' '}</>}
                      <span className={cx('block text-[14px] text-ink', !item.read && 'font-semibold')}>{item.title}</span>{' '}
                      {item.body && <><span className="block text-[14px] text-muted">{item.body}</span>{' '}</>}
                    </span>
                    <time
                      dateTime={item.createdAt}
                      title={new Date(item.createdAt).toLocaleString()}
                      className="shrink-0 whitespace-nowrap text-meta text-muted"
                    >
                      {timeAgo(item.createdAt)}
                    </time>
                    {item.read ? <span aria-hidden="true" className="w-2 shrink-0" /> : <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-ever" />}
                  </Link>
                </li>
              ))}
            </ul>
            {(list.nextCursor || moreFailed) && (
              <div className="flex flex-col items-center gap-2 border-t border-line px-5 py-4">
                {moreFailed && <p role="alert" className="text-meta text-oxide">Couldn't load more. Try again.</p>}
                <Button size="sm" loading={loadingMore} onClick={() => void loadMore()}>Load more</Button>
              </div>
            )}
          </>
        )}
      </Panel>
    </>
  )
}
