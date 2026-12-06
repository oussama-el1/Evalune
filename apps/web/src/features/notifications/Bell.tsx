import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { NotificationItem } from '@evalune/contracts'
import { Button, cx, Icon, Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { CATEGORY_ICON, notificationHref, timeAgo } from './notification-meta'
import { notificationsApi } from './notifications-api'
import { useNotifications } from './NotificationsProvider'

const SHOWN = 6

export function Bell() {
  const { unreadCount, changeUnread, subscribe } = useNotifications()
  const toast = useToast()
  const panelId = useId()
  const headingId = useId()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotificationItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const unread = unreadCount ?? 0

  const load = useCallback(async () => {
    setFailed(false)
    try {
      setItems((await notificationsApi.list({ limit: SHOWN })).items)
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status !== 401) setFailed(true)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setItems(null)
    void load()
  }, [open, load])

  useEffect(() => {
    if (!open) return
    return subscribe((event) => {
      if (event.type === 'reconnected') return void load()
      if (event.type !== 'new') return
      setItems((list) => (list ? [event.item, ...list.filter((item) => item.id !== event.item.id)].slice(0, SHOWN) : list))
    })
  }, [open, subscribe, load])

  // A click anywhere outside closes it.
  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  function close(returnFocus: boolean) {
    setOpen(false)
    if (returnFocus) button.current?.focus()
  }

  async function markRead(item: NotificationItem) {
    if (item.read) return
    const setRead = (read: boolean) => setItems((list) => list?.map((each) => (each.id === item.id ? { ...each, read } : each)) ?? list)
    setRead(true)
    changeUnread(-1)
    try {
      await notificationsApi.markRead(item.id)
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      setRead(false)
      changeUnread(+1)
      toast.show({ tone: 'error', title: "Couldn't mark it as read", body: e.message })
    }
  }

  async function markAll() {
    const before = items
    const count = unread
    setItems((list) => list?.map((each) => ({ ...each, read: true })) ?? list)
    changeUnread(-count)
    try {
      await notificationsApi.markAllRead()
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      setItems(before)
      changeUnread(+count)
      toast.show({ tone: 'error', title: "Couldn't mark them as read", body: e.message })
    }
  }

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation()
          close(true)
        }
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null
        if (open && next && !root.current?.contains(next)) setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-canvas hover:text-ink"
      >
        <Icon name="bell" size={20} />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="tnum absolute right-1 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-signal px-1 font-mono text-[11px] font-semibold text-ink"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-labelledby={headingId}
          className="fixed inset-x-4 top-16 z-50 animate-pop-in rounded-xl border border-line bg-surface shadow-[0_16px_40px_-16px_rgba(23,27,26,.3)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[360px]"
        >
          <div className="flex h-12 items-center justify-between border-b border-line px-4">
            <h2 id={headingId} className="text-[15px] font-semibold text-ink">Notifications</h2>
            <button
              type="button"
              onClick={() => {
                if (unread > 0) void markAll()
              }}
              aria-disabled={unread === 0 || undefined}
              className="rounded text-meta font-medium text-ever hover:underline aria-disabled:cursor-default aria-disabled:text-muted aria-disabled:no-underline"
            >
              Mark all as read
            </button>
          </div>

          {items === null && !failed && (
            <p role="status" className="flex items-center justify-center gap-2 px-4 py-8 text-meta text-muted">
              <Spinner /> Loading…
            </p>
          )}
          {failed && (
            <div className="px-4 py-6 text-center text-meta text-muted">
              <p role="alert">Couldn't load your notifications.</p>
              <Button size="sm" className="mt-3" onClick={() => void load()}>Try again</Button>
            </div>
          )}
          {items && items.length === 0 && (
            <p className="px-4 py-8 text-center text-meta text-muted">You're all caught up. New notifications will appear here.</p>
          )}
          {items && items.length > 0 && (
            <ul className="max-h-[360px] overflow-y-auto">
              {items.map((item) => (
                <li key={item.id} className="border-b border-line/70 last:border-b-0">
                  <Link
                    to={notificationHref(item)}
                    onClick={() => {
                      void markRead(item)
                      close(false)
                    }}
                    className="flex w-full gap-3 px-4 py-3 text-left hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none"
                  >
                    <Icon
                      name={CATEGORY_ICON[item.category]}
                      size={16}
                      className={cx('mt-0.5 shrink-0', item.category === 'alert' ? 'text-oxide' : 'text-muted')}
                    />
                    <span className="min-w-0 flex-1">
                      {!item.read && <><span className="sr-only">Unread:</span>{' '}</>}
                      <span className={cx('block text-[14px]', item.read ? 'text-ink-2' : 'font-semibold text-ink')}>{item.title}</span>{' '}
                      {item.body && <><span className="block truncate text-meta text-muted">{item.body}</span>{' '}</>}
                      <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString()} className="mt-0.5 block text-[12px] text-muted">
                        {timeAgo(item.createdAt)}
                      </time>
                    </span>
                    {!item.read && <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-ever" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <Link
            to="/notifications"
            onClick={() => close(false)}
            className="block h-11 rounded-b-xl border-t border-line text-center text-[14px] font-medium leading-[44px] text-ever hover:bg-canvas"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  )
}
