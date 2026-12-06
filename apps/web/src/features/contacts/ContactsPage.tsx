import { useCallback, useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Icon, Input, PageHeader, Panel, Segmented } from '@evalune/ui'
import { useNotifications } from '@/features/notifications/NotificationsProvider'
import { useSession } from '@/lib/session'
import { AddContactPanel } from './AddContactPanel'
import { ContactsList } from './ContactsList'
import { useDebounced } from './presence'
import { RequestsList } from './RequestsList'

type Tab = 'contacts' | 'incoming' | 'sent'

const TABS: { value: Tab; label: string }[] = [
  { value: 'contacts', label: 'Contacts' },
  { value: 'incoming', label: 'Incoming' },
  { value: 'sent', label: 'Sent' },
]

/** `?tab=incoming` is the link in the "wants to add you" notification. */
function tabFrom(value: string | null): Tab {
  return TABS.some((tab) => tab.value === value) ? (value as Tab) : 'contacts'
}

/**
 * Contacts (US-04): accepted contacts with a live online dot, incoming and sent requests, and
 * "Add contact". Students and teachers only; admins have no contacts (A29).
 */
export function ContactsPage() {
  const { state } = useSession()
  const isAdmin = state.status === 'signed-in' && state.session.user.role === 'admin'
  if (isAdmin) return <Navigate to="/403" replace />
  return <Contacts />
}

function Contacts() {
  const { subscribe } = useNotifications()
  const [params, setParams] = useSearchParams()
  const tab = tabFrom(params.get('tab'))
  const [search, setSearch] = useState('')
  const query = useDebounced(search.trim())
  const [changes, setChanges] = useState(0)
  const changed = useCallback(() => setChanges((count) => count + 1), [])

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'new' && event.item.type.startsWith('contact.')) changed()
      }),
    [subscribe, changed],
  )

  function chooseTab(next: Tab) {
    setParams(next === 'contacts' ? {} : { tab: next }, { replace: true })
  }

  return (
    <>
      <title>Contacts · Evalune</title>
      <PageHeader title="Contacts" description="People you work with. Their online status updates live." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel padded={false}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <Segmented label="Contact lists" options={TABS} value={tab} onChange={chooseTab} />
            {tab === 'contacts' && (
              <span className="relative block w-full sm:w-64">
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
            )}
          </div>
          {tab === 'contacts' ? (
            <ContactsList query={query} changes={changes} onChange={changed} />
          ) : (
            <RequestsList direction={tab} changes={changes} onChange={changed} />
          )}
        </Panel>
        <AddContactPanel changes={changes} onChange={changed} />
      </div>
    </>
  )
}
