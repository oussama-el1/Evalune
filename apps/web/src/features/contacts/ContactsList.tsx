import { useCallback, useEffect, useRef, useState } from 'react'
import type { Contact, PresenceUpdate } from '@evalune/contracts'
import { Avatar, Button, ConfirmDialog, EmptyState, IconButton, Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { useNotifications } from '@/features/notifications/NotificationsProvider'
import { ApiError } from '@/lib/api'
import { contactsApi } from './contacts-api'
import { PresenceDot, presenceLabel, useNow } from './presence'

type List =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; items: Contact[]; nextCursor: string | null }

/** Puts a live online / offline change on the matching contact. */
function withPresence(items: Contact[], update: PresenceUpdate): Contact[] {
  return items.map((contact) =>
    contact.user.id === update.userId ? { ...contact, online: update.online, lastSeenAt: update.lastSeenAt } : contact,
  )
}

/**
 * The "Contacts" tab: accepted contacts with a live dot.
 */
export function ContactsList({ query, changes, onChange }: { query: string; changes: number; onChange: () => void }) {
  const { subscribe } = useNotifications()
  const toast = useToast()
  const now = useNow()
  const [list, setList] = useState<List>({ phase: 'loading' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [removing, setRemoving] = useState<Contact | null>(null)
  const request = useRef(0)
  const shownQuery = useRef(query)

  const loadFirst = useCallback(
    async ({ quiet = false }: { quiet?: boolean } = {}) => {
      const current = ++request.current
      if (!quiet) setList({ phase: 'loading' })
      try {
        const page = await contactsApi.list({ query })
        if (current === request.current) setList({ phase: 'ready', items: page.items, nextCursor: page.nextCursor })
      } catch (e) {
        if (!(e instanceof ApiError)) throw e
        if (current === request.current && e.status !== 401) setList({ phase: 'error' })
      }
    },
    [query],
  )

  useEffect(() => {
    const newQuery = shownQuery.current !== query
    shownQuery.current = query
    void loadFirst({ quiet: changes > 0 && !newQuery })
  }, [loadFirst, changes, query])

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'reconnected') return void loadFirst({ quiet: true })
        if (event.type !== 'presence') return
        setList((current) => (current.phase === 'ready' ? { ...current, items: withPresence(current.items, event.update) } : current))
      }),
    [subscribe, loadFirst],
  )

  async function loadMore() {
    if (list.phase !== 'ready' || !list.nextCursor || loadingMore) return
    const current = request.current
    setLoadingMore(true)
    try {
      const page = await contactsApi.list({ query, cursor: list.nextCursor })
      if (current !== request.current) return
      const known = new Set(list.items.map((contact) => contact.user.id))
      const added = page.items.filter((contact) => !known.has(contact.user.id))
      setList({ phase: 'ready', items: [...list.items, ...added], nextCursor: page.nextCursor })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status !== 401) toast.show({ tone: 'error', title: "Couldn't load more contacts", body: e.message })
    } finally {
      setLoadingMore(false)
    }
  }

  function dropFromList(userId: string) {
    setList((current) =>
      current.phase === 'ready' ? { ...current, items: current.items.filter((contact) => contact.user.id !== userId) } : current,
    )
  }

  async function remove(contact: Contact) {
    try {
      await contactsApi.remove(contact.user.id)
      toast.show({ tone: 'success', title: 'Contact removed', body: contact.user.name })
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      if (e.code !== 'CONTACT_NOT_FOUND') {
        toast.show({ tone: 'error', title: "Couldn't remove this contact", body: e.message })
        return
      }
    }
    dropFromList(contact.user.id)
    onChange()
  }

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
        <p role="alert">Couldn't load your contacts.</p>
        <Button size="sm" className="mt-3" onClick={() => void loadFirst()}>Try again</Button>
      </div>
    )
  }
  if (list.items.length === 0) {
    return query ? (
      <EmptyState art="search" title="No contacts match" body="Try a different name." />
    ) : (
      <EmptyState
        art="search"
        title="No contacts yet"
        body="Find a colleague under Add contact. Once they accept, you'll see when they are online."
      />
    )
  }

  return (
    <>
      <ul className="divide-y divide-line" aria-label="Your contacts">
        {list.items.map((contact) => (
          <li key={contact.user.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <span className="relative shrink-0">
              <Avatar name={contact.user.name} src={contact.user.avatarUrl} size={36} />
              <PresenceDot online={contact.online} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium text-ink">{contact.user.name}</p>
              <p className="text-meta text-muted">{presenceLabel(contact, now)}</p>
            </div>
            <IconButton icon="trash" tone="danger" label={`Remove ${contact.user.name}`} onClick={() => setRemoving(contact)} />
          </li>
        ))}
      </ul>
      {list.nextCursor && (
        <div className="border-t border-line p-4 text-center">
          <Button size="sm" loading={loadingMore} onClick={() => void loadMore()}>Load more</Button>
        </div>
      )}
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => (removing ? remove(removing) : undefined)}
        title="Remove contact?"
        body={`${removing?.user.name ?? 'They'} will no longer see when you're online, and you won't see them. They will not be notified. You can add them again later.`}
        confirmLabel="Remove"
        danger
      />
    </>
  )
}
