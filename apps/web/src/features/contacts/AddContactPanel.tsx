import { useEffect, useRef, useState } from 'react'
import type { ContactCandidate, ContactRelation } from '@evalune/contracts'
import { Avatar, Button, Chip, Field, Icon, Input, Panel, Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError, type ApiErrorCode } from '@/lib/api'
import { contactsApi } from './contacts-api'
import { useDebounced } from './presence'

const MIN_LENGTH = 3 // UserSearchPolicy.minLength (A10)

type Results =
  | { phase: 'idle' }
  | { phase: 'too-short' }
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; items: ContactCandidate[] }

const RELATION_FROM_CONFLICT: Partial<Record<ApiErrorCode, ContactRelation>> = {
  CONTACT_EXISTS: 'contact',
  CONTACT_REQUEST_EXISTS: 'sent',
  CONTACT_REQUEST_INCOMING: 'incoming',
}

/**
 * "Add contact": find someone by name or exact email.
 */
export function AddContactPanel({ changes, onChange }: { changes: number; onChange: () => void }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const query = useDebounced(text.trim())
  const [results, setResults] = useState<Results>({ phase: 'idle' })
  const [busyId, setBusyId] = useState<string | null>(null)
  const request = useRef(0)
  const shownQuery = useRef(query)

  useEffect(() => {
    const newQuery = shownQuery.current !== query
    shownQuery.current = query
    const current = ++request.current
    if (query.length === 0) return setResults({ phase: 'idle' })
    if (query.length < MIN_LENGTH) return setResults({ phase: 'too-short' })
    if (newQuery || changes === 0) setResults({ phase: 'loading' })
    contactsApi.search(query).then(
      (list) => current === request.current && setResults({ phase: 'ready', items: list.items }),
      (e: unknown) => {
        if (!(e instanceof ApiError)) throw e
        if (current === request.current && e.status !== 401) setResults({ phase: 'error' })
      },
    )
  }, [query, changes])

  function setRelation(userId: string, relation: ContactRelation | null) {
    setResults((current) => {
      if (current.phase !== 'ready') return current
      const items = relation
        ? current.items.map((item) => (item.user.id === userId ? { ...item, relation } : item))
        : current.items.filter((item) => item.user.id !== userId)
      return { phase: 'ready', items }
    })
  }

  async function sendRequest(candidate: ContactCandidate) {
    setBusyId(candidate.user.id)
    try {
      await contactsApi.send(candidate.user.id)
      setRelation(candidate.user.id, 'sent')
      toast.show({ tone: 'success', title: 'Request sent', body: `${candidate.user.name} can accept it from their Contacts page.` })
      onChange()
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      showProblem(candidate, e)
    } finally {
      setBusyId(null)
    }
  }

  async function accept(candidate: ContactCandidate) {
    setBusyId(candidate.user.id)
    try {
      await contactsApi.accept(candidate.user.id)
      setRelation(candidate.user.id, 'contact')
      toast.show({ tone: 'success', title: `${candidate.user.name} is now a contact` })
      onChange()
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 401) return
      if (e.code === 'CONTACT_REQUEST_NOT_FOUND') setRelation(candidate.user.id, 'none')
      toast.show({ tone: 'error', title: "Couldn't accept this request", body: e.message })
    } finally {
      setBusyId(null)
    }
  }

  function showProblem(candidate: ContactCandidate, e: ApiError) {
    const relation = RELATION_FROM_CONFLICT[e.code]
    if (relation) {
      setRelation(candidate.user.id, relation)
      toast.show({ tone: 'info', title: e.message })
      return
    }
    if (e.code === 'USER_NOT_FOUND') setRelation(candidate.user.id, null)
    toast.show({ tone: 'error', title: "Couldn't send the request", body: e.message })
  }

  function actionFor(candidate: ContactCandidate) {
    const busy = busyId === candidate.user.id
    switch (candidate.relation) {
      case 'none':
        return <Button size="sm" icon="userPlus" loading={busy} disabled={!!busyId} onClick={() => void sendRequest(candidate)}>Send request</Button>
      case 'incoming':
        return <Button size="sm" variant="primary" loading={busy} disabled={!!busyId} onClick={() => void accept(candidate)}>Accept</Button>
      case 'sent':
        return <Chip>Requested</Chip>
      case 'contact':
        return <Chip tone="success" icon="check">Contact</Chip>
    }
  }

  return (
    <Panel title="Add contact">
      <form role="search" onSubmit={(event) => event.preventDefault()}>
        <Field label="Name or email" hint="They must already have an Evalune account.">
          <span className="relative block">
            <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input
              type="search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Ana Silva or ana@school.edu"
              autoComplete="off"
              maxLength={254}
              className="pl-9"
            />
          </span>
        </Field>
      </form>

      <div className="mt-4" aria-live="polite">
        {results.phase === 'too-short' && <p className="text-meta text-muted">Type at least {MIN_LENGTH} characters.</p>}
        {results.phase === 'loading' && (
          <p role="status" className="flex items-center gap-2 text-meta text-muted"><Spinner /> Searching…</p>
        )}
        {results.phase === 'error' && <p role="alert" className="text-meta text-oxide">Couldn't search right now. Try again.</p>}
        {results.phase === 'ready' && results.items.length === 0 && (
          <p className="text-meta text-muted">Nobody found. Check the spelling, or use their exact email.</p>
        )}
        {results.phase === 'ready' && results.items.length > 0 && (
          <ul className="-mx-2 space-y-1" aria-label="Search results">
            {results.items.map((candidate) => (
              <li key={candidate.user.id} className="flex items-center gap-3 rounded-lg px-2 py-2">
                <Avatar name={candidate.user.name} src={candidate.user.avatarUrl} size={32} />
                <p className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">{candidate.user.name}</p>
                {actionFor(candidate)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
