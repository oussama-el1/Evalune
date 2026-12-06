import { useCallback, useEffect, useRef, useState } from 'react'
import type { ContactRequest, ContactRequestDirection } from '@evalune/contracts'
import { Avatar, Button, EmptyState, Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { timeAgo } from '@/features/notifications/notification-meta'
import { useNotifications } from '@/features/notifications/NotificationsProvider'
import { ApiError } from '@/lib/api'
import { contactsApi } from './contacts-api'
import { useNow } from './presence'

type List =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; items: ContactRequest[]; nextCursor: string | null }

type Action = 'accept' | 'decline' | 'cancel'

const EMPTY: Record<ContactRequestDirection, { title: string; body: string }> = {
  incoming: { title: 'No incoming requests', body: 'Requests from colleagues appear here.' },
  sent: { title: 'No pending requests', body: 'Requests you send appear here until they are accepted.' },
}

const DONE: Record<Action, (name: string) => { tone: 'success' | 'info'; title: string }> = {
  accept: (name) => ({ tone: 'success', title: `${name} is now a contact` }),
  decline: () => ({ tone: 'info', title: 'Request declined' }),
  cancel: () => ({ tone: 'info', title: 'Request cancelled' }),
}

function run(action: Action, userId: string): Promise<unknown> {
  if (action === 'accept') return contactsApi.accept(userId)
  if (action === 'decline') return contactsApi.decline(userId)
  return contactsApi.cancel(userId)
}

/**
 * The "Incoming" and "Sent" tabs: pending requests, newest first (A27, A32).
 * Incoming rows can be accepted or declined; sent rows can be cancelled. Decline and cancel notify
 * nobody (A30).
 */
export function RequestsList({ direction, changes, onChange }: {
  direction: ContactRequestDirection
  changes: number
  onChange: () => void
}) {
  const { subscribe } = useNotifications()
  const toast = useToast()
  const now = useNow()
  const [list, setList] = useState<List>({ phase: 'loading' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [busy, setBusy] = useState<{ userId: string; action: Action } | null>(null)
  const request = useRef(0)
  const shownDirection = useRef(direction)

  const loadFirst = useCallback(
    async ({ quiet = false }: { quiet?: boolean } = {}) => {
      const current = ++request.current
      if (!quiet) setList({ phase: 'loading' })
      try {
        const page = await contactsApi.listRequests(direction)
        if (current === request.current) setList({ phase: 'ready', items: page.items, nextCursor: page.nextCursor })
      } catch (e) {
        if (!(e instanceof ApiError)) throw e
        if (current === request.current && e.status !== 401) setList({ phase: 'error' })
      }
    },
    [direction],
  )

  // A new tab shows "Loading…"; a change elsewhere on the page reloads quietly.
  useEffect(() => {
    const newTab = shownDirection.current !== direction
    shownDirection.current = direction
    void loadFirst({ quiet: changes > 0 && !newTab })
  }, [loadFirst, changes, direction])

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'reconnected') void loadFirst({ quiet: true })
      }),
    [subscribe, loadFirst],
  )

  async function loadMore() {
    if (list.phase !== 'ready' || !list.nextCursor || loadingMore) return
    const current = request.current
    setLoadingMore(true)
    try {
      const page = await contactsApi.listRequests(direction, list.nextCursor)
      if (current !== request.current) return
      const known = new Set(list.items.map((item) => item.user.id))
      const added = page.items.filter((item) => !known.has(item.user.id))
      setList({ phase: 'ready', items: [...list.items, ...added], nextCursor: page.nextCursor })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status !== 401) toast.show({ tone: 'error', title: "Couldn't load more requests", body: e.message })
    } finally {
      setLoadingMore(false)
    }
  }

  function dropFromList(userId: string) {
    setList((current) =>
      current.phase === 'ready' ? { ...current, items: current.items.filter((item) => item.user.id !== userId) } : current,
    )
  }

  async function act(action: Action, item: ContactRequest) {
    if (busy) return
    setBusy({ userId: item.user.id, action })
    try {
      await run(action, item.user.id)
      toast.show(DONE[action](item.user.name))
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      if (e.code !== 'CONTACT_REQUEST_NOT_FOUND') {
        toast.show({ tone: 'error', title: "Couldn't update this request", body: e.message })
        return
      }
      toast.show({ tone: 'info', title: 'This request is no longer pending', body: 'It was answered or withdrawn.' })
    } finally {
      setBusy(null)
    }
    dropFromList(item.user.id)
    onChange()
  }

  const isBusy = (item: ContactRequest, action: Action) => busy?.userId === item.user.id && busy.action === action

  if (list.phase === 'loading') {
    return (
      <p role="status" className="flex items-center justify-center gap-2 px-5 py-12 text-meta text-muted">
        <Spinner /> Loading…
      </p>
    )
  }
  if (list.phase === 'error') {
    return (
      <div className="px-5 py-10 text-center text-[14px] text-muted">
        <p role="alert">Couldn't load your requests.</p>
        <Button size="sm" className="mt-3" onClick={() => void loadFirst()}>Try again</Button>
      </div>
    )
  }
  if (list.items.length === 0) {
    return <EmptyState title={EMPTY[direction].title} body={EMPTY[direction].body} />
  }

  return (
    <>
      <ul className="divide-y divide-line" aria-label={direction === 'incoming' ? 'Incoming requests' : 'Sent requests'}>
        {list.items.map((item) => (
          <li key={item.user.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-5">
            <Avatar name={item.user.name} src={item.user.avatarUrl} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium text-ink">{item.user.name}</p>
              <p className="text-meta text-muted">
                {direction === 'incoming' ? 'Asked' : 'Sent'} {timeAgo(item.createdAt, now)}
              </p>
            </div>
            <div className="flex gap-2">
              {direction === 'incoming' ? (
                <>
                  <Button size="sm" variant="primary" loading={isBusy(item, 'accept')} disabled={!!busy} onClick={() => void act('accept', item)}>
                    Accept
                  </Button>
                  <Button size="sm" loading={isBusy(item, 'decline')} disabled={!!busy} onClick={() => void act('decline', item)}>
                    Decline
                  </Button>
                </>
              ) : (
                <Button size="sm" loading={isBusy(item, 'cancel')} disabled={!!busy} onClick={() => void act('cancel', item)}>
                  Cancel
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {list.nextCursor && (
        <div className="border-t border-line p-4 text-center">
          <Button size="sm" loading={loadingMore} onClick={() => void loadMore()}>Load more</Button>
        </div>
      )}
    </>
  )
}
