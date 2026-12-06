import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Contact, ContactRoleFilter } from '@evalune/contracts'
import { Avatar, Button, Checkbox, Dialog, EmptyState, Icon, Input, Spinner } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { contactsApi } from './contacts-api'
import { useDebounced } from './presence'

type List =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; items: Contact[]; nextCursor: string | null }

const NOUN: Record<ContactRoleFilter, { one: string; many: string }> = {
  student: { one: 'student', many: 'students' },
  teacher: { one: 'teacher', many: 'teachers' },
}

/** Picks contacts with one role */
export function ContactPickerDialog({ open, onClose, role, title, description, max, onInvite }: {
  open: boolean
  onClose: () => void
  role: ContactRoleFilter
  title: string
  description: string
  max: number
  onInvite: (userIds: string[]) => Promise<boolean>
}) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [sending, setSending] = useState(false)
  const query = useDebounced(search.trim())
  const pages = useContactPages(role, query, open)

  function reset() {
    setSearch('')
    setSelected(new Set())
  }

  function close() {
    if (sending) return
    reset()
    onClose()
  }

  function toggle(userId: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(userId)
      else next.delete(userId)
      return next
    })
  }

  async function invite() {
    setSending(true)
    const ok = await onInvite([...selected])
    setSending(false)
    setSelected(new Set())
    if (!ok) return void pages.reload()
    reset()
    onClose()
  }

  const tooMany = selected.size > max

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      description={description}
      size="md"
      footer={
        <>
          <Button onClick={close} disabled={sending}>Cancel</Button>
          <Button variant="primary" icon="send" loading={sending} disabled={selected.size === 0 || tooMany} onClick={() => void invite()}>
            {inviteLabel(selected.size, NOUN[role])}
          </Button>
        </>
      }
    >
      <span className="relative mt-4 block">
        <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          aria-label="Search contacts"
          placeholder="Search contacts"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
          className="pl-9"
        />
      </span>
      <div className="mt-3 max-h-80 overflow-y-auto rounded-lg border border-line">
        <PickerBody role={role} query={query} pages={pages} selected={selected} onToggle={toggle} />
      </div>
      <p className="mt-2 text-meta text-muted tnum" aria-live="polite">
        {selected.size} selected
        {tooMany && <span className="text-oxide"> · Choose {max} at most at a time.</span>}
      </p>
    </Dialog>
  )
}

function PickerBody({ role, query, pages, selected, onToggle }: {
  role: ContactRoleFilter
  query: string
  pages: ContactPages
  selected: Set<string>
  onToggle: (userId: string, checked: boolean) => void
}) {
  const { list } = pages

  if (list.phase === 'loading') {
    return (
      <p role="status" className="flex items-center justify-center gap-2 px-4 py-10 text-meta text-muted">
        <Spinner /> Loading…
      </p>
    )
  }
  if (list.phase === 'error') {
    return (
      <div className="px-4 py-8 text-center text-[14px] text-muted">
        <p role="alert">Couldn't load your contacts.</p>
        <Button size="sm" className="mt-3" onClick={() => void pages.reload()}>Try again</Button>
      </div>
    )
  }
  if (list.items.length === 0) return <NoContacts role={role} query={query} />

  return (
    <>
      <ul className="divide-y divide-line" aria-label="Contacts to invite">
        {list.items.map((contact) => (
          <li key={contact.user.id} className="px-4 py-2.5">
            <Checkbox
              checked={selected.has(contact.user.id)}
              onChange={(checked) => onToggle(contact.user.id, checked)}
              label={
                <span className="flex items-center gap-3">
                  <Avatar name={contact.user.name} src={contact.user.avatarUrl} size={28} />
                  <span className="truncate font-medium text-ink">{contact.user.name}</span>
                </span>
              }
            />
          </li>
        ))}
      </ul>
      {list.nextCursor && (
        <div className="border-t border-line p-3 text-center">
          <Button size="sm" loading={pages.loadingMore} onClick={() => void pages.loadMore()}>Load more</Button>
        </div>
      )}
    </>
  )
}

function NoContacts({ role, query }: { role: ContactRoleFilter; query: string }) {
  if (query) return <EmptyState art="search" title="No contacts match" body="Try a different name." />
  return (
    <EmptyState
      art="search"
      title={`No ${NOUN[role].one} contacts yet`}
      body={`Only your contacts who are ${NOUN[role].many} are listed here.`}
      action={<Link to="/contacts" className="text-[14px] font-medium text-ever hover:underline">Go to Contacts</Link>}
    />
  )
}

function inviteLabel(count: number, noun: { one: string; many: string }): string {
  if (count === 0) return 'Invite'
  return count === 1 ? `Invite 1 ${noun.one}` : `Invite ${count} ${noun.many}`
}

interface ContactPages {
  list: List
  loadingMore: boolean
  reload: () => Promise<void>
  loadMore: () => Promise<void>
}

/** My contacts with this role */
function useContactPages(role: ContactRoleFilter, query: string, enabled: boolean): ContactPages {
  const [list, setList] = useState<List>({ phase: 'loading' })
  const [loadingMore, setLoadingMore] = useState(false)
  const request = useRef(0)

  const reload = useCallback(async () => {
    const current = ++request.current
    setList({ phase: 'loading' })
    try {
      const page = await contactsApi.list({ role, query })
      if (current === request.current) setList({ phase: 'ready', items: page.items, nextCursor: page.nextCursor })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (current === request.current && error.status !== 401) setList({ phase: 'error' })
    }
  }, [role, query])

  useEffect(() => {
    if (enabled) void reload()
  }, [enabled, reload])

  async function loadMore() {
    if (list.phase !== 'ready' || !list.nextCursor || loadingMore) return
    const current = request.current
    setLoadingMore(true)
    try {
      const page = await contactsApi.list({ role, query, cursor: list.nextCursor })
      if (current !== request.current) return
      const known = new Set(list.items.map((contact) => contact.user.id))
      const added = page.items.filter((contact) => !known.has(contact.user.id))
      setList({ phase: 'ready', items: [...list.items, ...added], nextCursor: page.nextCursor })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (current === request.current && error.status !== 401) setList({ phase: 'error' })
    } finally {
      setLoadingMore(false)
    }
  }

  return { list, loadingMore, reload, loadMore }
}
