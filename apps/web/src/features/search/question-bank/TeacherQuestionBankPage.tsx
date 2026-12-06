import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { Button, EmptyState, PageHeader, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { QuestionEditDrawer } from '@/features/question-editor/QuestionEditDrawer'
import { getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { QuestionBankFilters, type QuestionBankFilterChange } from './QuestionBankFilters'
import { QuestionBankResults } from './QuestionBankResults'
import {
  normalizeQuestionBankQuery, parseQuestionBankQuery, serializeQuestionBankQuery, updateQuestionBankQuery,
  type QuestionBankQueryState,
} from './question-bank-query'
import { useQuestionBank } from './use-question-bank'

const searchDelay = 300
export function TeacherQuestionBankPage() {
  const { state: session } = useSession()
  const ownerId = session.status === 'signed-in' ? session.session.user.id : undefined
  const organization = useCurrentOrganization()
  const organizationId = organization?.id
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const authentication = getAuthenticationGeneration()
  const scope = useMemo(() => ({ organizationId, key: location.key, authentication }), [organizationId, location.key, authentication])

  // Use page one immediately on a scope switch, even while its URL replacement is pending.
  const [organizationScope, setOrganizationScope] = useState({
    id: organizationId,
    resetAt: null as string | null,
  })
  if (organizationScope.id !== organizationId) {
    setOrganizationScope({ id: organizationId, resetAt: location.key })
  } else if (organizationScope.resetAt !== null && organizationScope.resetAt !== location.key) {
    setOrganizationScope({ id: organizationId, resetAt: null })
  }
  const resetPage = organizationScope.resetAt === location.key
  const query = useMemo(() => {
    const parsed = parseQuestionBankQuery(params)
    return resetPage ? { ...parsed, page: 1 } : parsed
  }, [params, resetPage])
  const canonical = serializeQuestionBankQuery(query).toString()
  const { state, retry } = useQuestionBank(organizationId, query)
  const editorScope = useMemo(() => ({ organizationId, ownerId, authentication }), [organizationId, ownerId, authentication])
  const [editing, setEditing] = useState<{ id?: string; scope: typeof editorScope } | null>(null)
  if (editing && editing.scope !== editorScope) setEditing(null)
  const [searchDraft, setSearchDraft] = useState<{ scope: typeof scope; text: string } | null>(null)
  const draft = searchDraft?.scope === scope ? searchDraft.text : null
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Router search-param setters don't queue functional updates. Merge rapid actions against the latest intent.
  const latestQuery = useRef(query)

  const cancelSearch = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }, [])

  useLayoutEffect(() => {
    latestQuery.current = query
    return cancelSearch
  }, [scope, query, cancelSearch])

  useLayoutEffect(() => {
    if (location.search.slice(1) !== canonical) {
      setParams(canonical, { replace: true, preventScrollReset: true })
    }
  }, [canonical, location.search, setParams])

  const commit = useCallback((update: (current: QuestionBankQueryState) => QuestionBankQueryState, replace = false) => {
    const current = latestQuery.current
    const next = update(current)
    const search = serializeQuestionBankQuery(next).toString()
    if (search !== serializeQuestionBankQuery(current).toString()) {
      latestQuery.current = next
      setParams(search, { replace, preventScrollReset: true })
    }
  }, [setParams])

  useEffect(() => {
    if (draft === null || !organizationId) return
    timer.current = setTimeout(() => {
      timer.current = null
      if (getAuthenticationGeneration() !== scope.authentication) return
      commit((current) => updateQuestionBankQuery(current, { q: draft }), true)
    }, searchDelay)
    return cancelSearch
  }, [draft, organizationId, scope, commit, cancelSearch])

  const lastPage = state.status === 'ready' && state.pageKind === 'out-of-range' ? state.response.meta.pageCount : null
  useEffect(() => {
    if (lastPage === null) return
    // A correction can only move backwards. Let the new URL drive the next read.
    commit((current) => current === query && current.page > lastPage ? { ...current, page: lastPage } : current, true)
  }, [lastPage, query, commit])

  function changeFilters(change: QuestionBankFilterChange) {
    cancelSearch()
    setSearchDraft(null)
    commit((current) => updateQuestionBankQuery(current, change(current)))
  }

  function changePage(page: number) {
    cancelSearch()
    setSearchDraft(null)
    commit((current) => ({ ...current, page }))
  }

  const closeEditor = useCallback(() => setEditing(null), [])
  const closeEditorAfterSave = useCallback(() => {
    setEditing(null)
    retry()
  }, [retry])

  const headerAction = useRef<HTMLSpanElement>(null)
  const restoreFocusAfterRemoval = useRef(false)
  function closeEditorAfterRemoval() {
    restoreFocusAfterRemoval.current = true
    closeEditorAfterSave()
  }

  useEffect(() => {
    if (editing || !restoreFocusAfterRemoval.current) return
    restoreFocusAfterRemoval.current = false
    headerAction.current?.querySelector('button')?.focus()
  }, [editing])

  const total = state.status === 'ready' && state.pageKind !== 'out-of-range' ? state.response.meta.total : null
  const filtered = Boolean(query.q || query.type || query.difficulty || query.tags.length)
  const count = total === null ? null : `${total.toLocaleString()} ${filtered ? 'matching ' : ''}${total === 1 ? 'question' : 'questions'}`

  return (
    <div className="w-full min-w-0">
      <PageHeader
        eyebrow="Plan"
        title="Question bank"
        description={organization ? (
          <>
            <span className="wrap-anywhere">{count ? `${count} in ${organization.name}.` : `${organization.name}.`}</span>
            {' '}Find and manage your questions.
          </>
        ) : 'Find and manage questions for your organization.'}
        actions={organization && (
          <span ref={headerAction}>
            <Button variant="primary" icon="plus" onClick={() => setEditing({ scope: editorScope })}>New question</Button>
          </span>
        )}
      />
      <Panel padded={false}>
        {organization ? (
          <>
            <QuestionBankFilters
              organizationId={organization.id}
              query={query}
              search={draft ?? query.q ?? ''}
              onSearchChange={(text) => setSearchDraft({ scope, text })}
              onChange={changeFilters}
            />
            <QuestionBankResults
              state={state}
              query={query}
              onPage={changePage}
              onFilterChange={changeFilters}
              onRetry={retry}
              onClearFilters={() => {
                cancelSearch()
                setSearchDraft(null)
                commit((current) => normalizeQuestionBankQuery({
                  sortBy: current.sortBy, sortDir: current.sortDir, pageSize: current.pageSize,
                }))
              }}
              onCreate={() => setEditing({ scope: editorScope })}
              onEdit={(id) => setEditing({ id, scope: editorScope })}
            />
          </>
        ) : (
          <EmptyState
            art="lock"
            title="No organization available"
            body="Join or set up an organization to use your question bank."
            action={<LinkButton to="/teacher/onboarding">Set up organization</LinkButton>}
          />
        )}
      </Panel>
      {editing?.scope === editorScope && organizationId && ownerId && (
        <QuestionEditDrawer key={editing.id ?? 'new'} questionId={editing.id} organizationId={organizationId} ownerId={ownerId}
          onClose={closeEditor} onSaved={closeEditorAfterSave} onRemoved={closeEditorAfterRemoval} />
      )}
    </div>
  )
}
