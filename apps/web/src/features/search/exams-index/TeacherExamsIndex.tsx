import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { ExamStatus, ExamType, TeacherExamListItem, TeacherExamListResponse, TeacherExamSort } from '@evalune/contracts'
import { Button, EmptyState, Icon, Input, PageHeader, Panel, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { formatShortMoment } from '@/components/exam/exam-dates'
import { examOverviewPath, integrityReviewPath } from '@/components/exam/exam-tabs'
import { pickOrganization, useCurrentOrganization } from '@/features/organizations/current-organization'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import {
  EXAM_INDEX_PAGE_SIZE,
  MAX_EXAM_INDEX_SEARCH_LENGTH,
  normalizeExamIndexSearchParams,
  normalizeExamIndexSearchText,
  parseExamIndexSearch,
  readTeacherExamList,
  type ExamIndexSearch,
} from './exams-index-api'

type LoadState =
  | { scope: string; status: 'loading' }
  | { scope: string; status: 'ready'; data: TeacherExamListResponse }
  | { scope: string; status: 'error'; inaccessible: boolean }

const STATUSES: { value: ExamStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'in_review', label: 'In review' },
  { value: 'results_published', label: 'Results published' },
  { value: 'cancelled', label: 'Cancelled' },
]

const TYPES: { value: ExamType; label: string }[] = [
  { value: 'remote', label: 'Remote' },
  { value: 'on_site', label: 'On-site' },
]

const SORTS: { value: TeacherExamSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'title', label: 'Title A–Z' },
]

const SELECT_CLASS = 'h-10 rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ever/30'
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ever focus-visible:ring-offset-2'

export function TeacherExamsIndex() {
  const { state: session, refresh } = useSession()
  const organization = useCurrentOrganization()
  const [params, setParams] = useSearchParams()
  const searchString = params.toString()
  const query = parseExamIndexSearch(params)
  const normalizedParams = normalizeExamIndexSearchParams(params)
  const normalizedSearchString = normalizedParams.toString()
  const needsNormalization = searchString !== normalizedSearchString
  const userId = session.status === 'signed-in' ? session.session.user.id : undefined
  const authentication = getAuthenticationGeneration()
  const scope = JSON.stringify([
    authentication.id,
    authentication.ended,
    userId,
    organization?.id,
    query.q,
    query.status,
    query.type,
    query.sort,
    query.page,
  ])
  const [search, setSearch] = useState(query.q)
  const [attempt, setAttempt] = useState(0)
  const [load, setLoad] = useState<LoadState>({ scope: '', status: 'loading' })
  const activeRequest = useRef<{ controller: AbortController } | null>(null)
  const [accessRefresh, setAccessRefresh] = useState<{ scope: string; status: 'pending' | 'failed' } | null>(null)
  const refreshStatus = accessRefresh?.scope === scope ? accessRefresh.status : undefined
  const resultsRegion = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (needsNormalization) setParams(normalizedParams, { replace: true })
  }, [needsNormalization, normalizedSearchString, setParams])

  useEffect(() => setSearch(query.q), [query.q])

  useEffect(() => {
    const normalizedSearch = normalizeExamIndexSearchText(search)
    if (normalizedSearch === query.q) return

    const timer = window.setTimeout(() => {
      setParams((current) => {
        const next = new URLSearchParams(current)
        if (normalizedSearch) next.set('q', normalizedSearch)
        else next.delete('q')
        next.delete('page')
        return next
      }, { replace: true })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query.q, search, setParams])

  useEffect(() => {
    if (!organization || !userId || needsNormalization) return

    const controller = new AbortController()
    const request = { controller }
    activeRequest.current = request
    const requestAuthentication = getAuthenticationGeneration()
    const isCurrent = () =>
      activeRequest.current === request &&
      !controller.signal.aborted &&
      requestAuthentication === getAuthenticationGeneration()

    setLoad({ scope, status: 'loading' })
    queueMicrotask(() => {
      if (!isCurrent()) return
      void readTeacherExamList(organization.id, userId, query, controller.signal).then((data) => {
        if (!isCurrent()) return
        if (query.page > data.meta.pageCount) {
          setParams((current) => {
            const next = new URLSearchParams(current)
            if (data.meta.pageCount === 1) next.delete('page')
            else next.set('page', String(data.meta.pageCount))
            return next
          }, { replace: true })
          return
        }
        setLoad({ scope, status: 'ready', data })
      }).catch((error: unknown) => {
        if (!isCurrent() || (error instanceof ApiError && error.status === 401)) return
        setLoad({
          scope,
          status: 'error',
          inaccessible: error instanceof ApiError && (error.status === 403 || error.status === 404),
        })
      })
    })

    return () => {
      controller.abort()
      if (activeRequest.current === request) activeRequest.current = null
    }
  }, [attempt, needsNormalization, organization?.id, query.page, query.q, query.status, query.type, query.sort, scope, setParams, userId])

  async function refreshOrganizationAccess() {
    const request = activeRequest.current
    if (!organization || !request || refreshStatus === 'pending') return

    const pending = { scope, status: 'pending' } as const
    setAccessRefresh(pending)
    const refreshed = await refresh()
    const current = activeRequest.current === request && authentication === getAuthenticationGeneration()
    const sameIdentity = refreshed.status === 'signed-in' && refreshed.session.user.id === userId
    const sameOrganization = pickOrganization(refreshed, organization.id)?.id === organization.id
    const failed = current && refreshed === session
    setAccessRefresh((previous) => {
      if (previous !== pending) return previous
      return failed ? { scope, status: 'failed' } : null
    })
    if (current && !failed && sameIdentity && sameOrganization) setAttempt((value) => value + 1)
  }

  const setFilter = useCallback((key: 'status' | 'type', value: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value) next.set(key, value)
      else next.delete(key)
      next.delete('page')
      return next
    })
  }, [setParams])

  const setSort = useCallback((value: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value === 'newest') next.delete('sort')
      else next.set('sort', value)
      next.delete('page')
      return next
    })
  }, [setParams])

  const clearFilters = useCallback(() => {
    setSearch('')
    setParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('q')
      next.delete('status')
      next.delete('type')
      next.delete('page')
      return next
    })
  }, [setParams])

  const setPage = useCallback((page: number) => {
    resultsRegion.current?.focus()
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (page <= 1) next.delete('page')
      else next.set('page', String(page))
      return next
    })
  }, [setParams])

  const visibleLoad = load.scope === scope ? load : { scope, status: 'loading' as const }
  const activeFilters = Boolean(query.q || query.status || query.type)

  return (
    <div className="@container w-full min-w-0">
      <title>Exams · Evalune</title>
      <PageHeader
        eyebrow="Plan"
        title="Exams"
        actions={
          <>
            <LinkButton className={FOCUS_RING} size="sm" icon="shield" to={integrityReviewPath}>Integrity review</LinkButton>
            <LinkButton className={FOCUS_RING} size="sm" variant="primary" icon="plus" to="/teacher/exams/new">Create exam</LinkButton>
          </>
        }
      />

      {!organization ? (
        <Panel padded={false}>
          <EmptyState
            title="Choose an organization"
            body="Exams are kept in an organization. Create one or join an existing organization to get started."
            action={<LinkButton className={FOCUS_RING} variant="primary" to="/teacher/onboarding">Set up an organization</LinkButton>}
          />
        </Panel>
      ) : (
        <Panel padded={false}>
          <FilterToolbar
            query={query}
            search={search}
            activeFilters={activeFilters}
            onSearch={(value) => setSearch(value.replaceAll('\0', ''))}
            onStatus={(value) => setFilter('status', value)}
            onType={(value) => setFilter('type', value)}
            onSort={setSort}
            onClear={clearFilters}
          />

          <div ref={resultsRegion} role="region" aria-label="Exam results" tabIndex={-1} className={FOCUS_RING}>
            {visibleLoad.status === 'loading' ? (
              <div role="status" aria-live="polite" className="flex min-h-40 flex-col items-center justify-center gap-3 text-ever">
                <Spinner size={24} />
                <p className="text-[14px] text-muted">Loading exams…</p>
              </div>
            ) : visibleLoad.status === 'error' ? (
              <StatusPage
                tone="error"
                icon={visibleLoad.inaccessible ? 'lock' : 'wifi'}
                title={visibleLoad.inaccessible ? 'Organization unavailable' : "The exams didn't load"}
                body={visibleLoad.inaccessible
                  ? refreshStatus === 'failed'
                    ? 'Organization access could not be refreshed. Try again.'
                    : 'You may no longer have access to this organization. Refresh your organization access or try again.'
                  : 'Check your connection and try again.'}
                actions={
                  <>
                    {visibleLoad.inaccessible && (
                      <Button className={FOCUS_RING} variant="secondary" disabled={refreshStatus === 'pending'} onClick={() => void refreshOrganizationAccess()}>
                        {refreshStatus === 'pending' ? 'Refreshing organization access…' : 'Refresh organization access'}
                      </Button>
                    )}
                    <Button className={FOCUS_RING} variant="primary" disabled={refreshStatus === 'pending'} onClick={() => {
                      setAccessRefresh(null)
                      setAttempt((value) => value + 1)
                    }}>Retry</Button>
                  </>
                }
              />
            ) : visibleLoad.data.meta.total === 0 ? (
              <>
                <EmptyState
                  art={activeFilters ? 'search' : 'page'}
                  title={activeFilters ? 'No exams match these filters' : 'No exams yet'}
                  body={activeFilters
                    ? 'Try another search or clear the filters to see your exams.'
                    : 'Create your first exam to see it here.'}
                  action={activeFilters
                    ? <Button className={FOCUS_RING} variant="secondary" onClick={clearFilters}>Clear filters</Button>
                    : <LinkButton className={FOCUS_RING} variant="primary" icon="plus" to="/teacher/exams/new">Create exam</LinkButton>}
                />
                <Pagination data={visibleLoad.data} query={query} onPage={setPage} />
              </>
            ) : (
              <Results
                data={visibleLoad.data}
                query={query}
                onPage={setPage}
              />
            )}
          </div>
        </Panel>
      )}
    </div>
  )
}

function FilterToolbar({ query, search, activeFilters, onSearch, onStatus, onType, onSort, onClear }: {
  query: ExamIndexSearch
  search: string
  activeFilters: boolean
  onSearch: (value: string) => void
  onStatus: (value: string) => void
  onType: (value: string) => void
  onSort: (value: string) => void
  onClear: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
      <label className="relative block w-full sm:w-64">
        <span className="sr-only">Search title or group</span>
        <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          aria-label="Search title or group"
          placeholder="Search title or group"
          value={search}
          maxLength={MAX_EXAM_INDEX_SEARCH_LENGTH}
          className="pl-9"
          onChange={(event) => onSearch(event.target.value)}
        />
      </label>
      <label className="sr-only" htmlFor="exam-status-filter">Status</label>
      <select
        id="exam-status-filter"
        aria-label="Status"
        value={query.status ?? ''}
        onChange={(event) => onStatus(event.target.value)}
        className={`${SELECT_CLASS} min-w-32`}
      >
        <option value="">All statuses</option>
        {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
      </select>
      <label className="sr-only" htmlFor="exam-type-filter">Exam type</label>
      <select
        id="exam-type-filter"
        aria-label="Exam type"
        value={query.type ?? ''}
        onChange={(event) => onType(event.target.value)}
        className={`${SELECT_CLASS} min-w-28`}
      >
        <option value="">All types</option>
        {TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
      </select>
      <label className="sr-only" htmlFor="exam-sort">Sort</label>
      <select id="exam-sort" aria-label="Sort" value={query.sort} onChange={(event) => onSort(event.target.value)} className={`${SELECT_CLASS} min-w-32`}>
        {SORTS.map((sort) => <option key={sort.value} value={sort.value}>{sort.label}</option>)}
      </select>
      {activeFilters && (
        <Button className={FOCUS_RING} variant="tertiary" size="sm" onClick={onClear}>Clear filters</Button>
      )}
    </div>
  )
}

function Results({ data, query, onPage }: {
  data: TeacherExamListResponse
  query: ExamIndexSearch
  onPage: (page: number) => void
}) {
  return (
    <>
      <div role="region" className="hidden overflow-x-auto @min-[62rem]:block" tabIndex={0} aria-label="Exam results table; scroll horizontally to see all columns">
        <table className="w-full min-w-[980px] border-collapse text-left text-[13px]">
          <caption className="sr-only">Exams in the selected organization</caption>
          <thead className="bg-canvas text-[11px] font-medium uppercase tracking-wide text-ink-2">
            <tr className="border-b border-line">
              <th scope="col" className="px-3 py-2.5">Exam</th>
              <th scope="col" className="px-3 py-2.5">Status</th>
              <th scope="col" className="px-3 py-2.5">Type</th>
              <th scope="col" className="px-3 py-2.5">Date</th>
              <th scope="col" className="px-3 py-2.5 text-center">Questions</th>
              <th scope="col" className="px-3 py-2.5 text-center">Submitted</th>
              <th scope="col" className="px-3 py-2.5">Owner</th>
              <th scope="col" className="px-3 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((exam) => (
              <tr key={exam.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                <th scope="row" className="max-w-[280px] px-3 py-1.5 text-left font-medium text-ink">
                  <span className="block truncate" title={exam.title}><ExamTitle exam={exam} /></span>
                  <span className="block truncate text-[11px] font-normal text-muted">{exam.group || '—'}</span>
                </th>
                <td className="px-3 py-1.5"><ExamStatusChip status={exam.status} /></td>
                <td className="px-3 py-1.5">{exam.type === 'on_site' ? 'On-site' : 'Remote'}</td>
                <td className="whitespace-nowrap px-3 py-1.5">{formatExamDate(exam.windowStartsAt)}</td>
                <td className="px-3 py-1.5 text-center tabular-nums">{exam.questionCount}</td>
                <td className="px-3 py-1.5 text-center tabular-nums"><SubmittedCount exam={exam} /></td>
                <td className="max-w-40 truncate px-3 py-1.5" title={exam.owner.name}>{exam.owner.name}</td>
                <td className="px-3 py-1.5 text-right"><ExamAction exam={exam} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-3 p-3 @min-[62rem]:hidden" aria-label="Exam results">
        {data.items.map((exam) => (
          <li key={exam.id} className="rounded-lg border border-line p-4">
            <article aria-labelledby={`exam-title-${exam.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 id={`exam-title-${exam.id}`} className="break-words text-[15px] font-semibold text-ink"><ExamTitle exam={exam} /></h2>
                  <p className="mt-0.5 text-meta text-muted">{exam.group || '—'}</p>
                </div>
                <ExamStatusChip status={exam.status} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-meta">
                <div><dt className="text-muted">Type</dt><dd>{exam.type === 'on_site' ? 'On-site' : 'Remote'}</dd></div>
                <div><dt className="text-muted">Date</dt><dd>{formatExamDate(exam.windowStartsAt)}</dd></div>
                <div><dt className="text-muted">Questions</dt><dd className="tabular-nums">{exam.questionCount}</dd></div>
                <div><dt className="text-muted">Submitted</dt><dd className="tabular-nums"><SubmittedCount exam={exam} /></dd></div>
                <div className="col-span-2"><dt className="text-muted">Owner</dt><dd>{exam.owner.name}</dd></div>
              </dl>
              <div className="mt-3 flex justify-end"><ExamAction exam={exam} /></div>
            </article>
          </li>
        ))}
      </ul>

      <Pagination data={data} query={query} onPage={onPage} />
    </>
  )
}

function ExamTitle({ exam }: { exam: TeacherExamListItem }) {
  if (exam.status === 'draft') return exam.title
  return <Link className={`${FOCUS_RING} underline-offset-2 hover:underline`} to={examOverviewPath(exam.id)}>{exam.title}</Link>
}

function ExamAction({ exam }: { exam: TeacherExamListResponse['items'][number] }) {
  if (exam.status === 'draft') {
    return (
      <LinkButton className={FOCUS_RING} size="sm" to={`/teacher/exams/${exam.id}/edit/basics`}>
        <span aria-hidden="true">Edit</span><span className="sr-only">Edit {exam.title}</span>
      </LinkButton>
    )
  }
  if (exam.status === 'published' || exam.status === 'open') {
    return (
      <LinkButton className={FOCUS_RING} size="sm" to={`/teacher/exams/${exam.id}/invitations`}>
        <span aria-hidden="true">Invitations</span><span className="sr-only">Invitations for {exam.title}</span>
      </LinkButton>
    )
  }
  return <span aria-label={`No available action for ${exam.title}`} className="text-muted">—</span>
}

/** "2/4": submitted attempts out of invited students, as in the design. */
function SubmittedCount({ exam }: { exam: TeacherExamListItem }) {
  const { submittedAttemptCount: submitted, eligibleInvitationCount: invited } = exam
  if (invited === 0 && submitted === 0) return <span aria-label="No students invited">—</span>
  if (invited === 0) return <>{submitted}</>
  return <span aria-label={`${submitted} of ${invited} invited students submitted`}>{submitted}/{invited}</span>
}

function Pagination({ data, query, onPage }: {
  data: TeacherExamListResponse
  query: ExamIndexSearch
  onPage: (page: number) => void
}) {
  const { page, pageCount, total } = data.meta
  const resultLabel = `${new Intl.NumberFormat().format(total)} ${total === 1 ? 'exam' : 'exams'}`
  return (
    <nav aria-label="Exam results pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-meta text-muted">
      <p aria-live="polite">Page {page} of {pageCount} · {resultLabel}</p>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          className={FOCUS_RING}
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <Icon name="chevronL" size={15} />
        </Button>
        <span aria-current="page" className="min-w-8 rounded-md bg-ever-100 px-2 py-1 text-center font-medium text-ever">{page}</span>
        <Button
          size="sm"
          variant="secondary"
          className={FOCUS_RING}
          aria-label="Next page"
          disabled={page >= pageCount || total === 0}
          onClick={() => onPage(page + 1)}
        >
          <Icon name="chevronR" size={15} />
        </Button>
      </div>
      <span className="sr-only">Page size {EXAM_INDEX_PAGE_SIZE}; query page {query.page}</span>
    </nav>
  )
}

function formatExamDate(value: string | null): string {
  return value ? formatShortMoment(value) : 'Not scheduled'
}
