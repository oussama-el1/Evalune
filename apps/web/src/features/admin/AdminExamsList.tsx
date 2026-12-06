import { EmptyState, Icon, PageHeader, Panel } from '@evalune/ui'
import { ExamStatusChip } from './AdminOrganizationDetail'
import { useEffect, useState } from 'react'
import { AdminExamSummary, getVisiblePages, PageMeta } from '@evalune/contracts'
import { getAdminExamsPage } from './api'

export type AdminExamType = 'Remote' | 'On-site'
export type AdminExamStatus =
  | 'Draft'
  | 'Published'
  | 'Open'
  | 'Closed'
  | 'In review'
  | 'Results published'

export interface AdminExamRow {
  id: string
  title: string
  owner: string
  type: AdminExamType
  students: number
  status: AdminExamStatus
}
const PER_PAGE = 10

function formatExamType(type: AdminExamSummary['type']): string {
  return type === 'on_site' ? 'On-site' : 'Remote'
}
export function AdminExamsList()
{
    const [exams , setExams] = useState<AdminExamSummary[]>([])
    const [page , setPage] = useState(1);
    const [meta, setMeta] = useState<PageMeta>({
    page: 1,
    pageSize: PER_PAGE,
    total: 0,
    pageCount: 1,
  })
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [searchQuery, setSearchQuery] = useState('')
    const [debouncedQuery, setDebouncedQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState('')


  useEffect(() => {
  const handler = setTimeout(() => {
    setDebouncedQuery(searchQuery)
  }, 300);
  return () => clearTimeout(handler)}, [searchQuery])


    useEffect(() => {

      let cancelled = false;

      // fetchdata
      async function fetchExams()
      {
         try {
            setIsLoading(true)
            setError(null)
            const data = await getAdminExamsPage({
              page,
              pageSize: PER_PAGE,
              q: debouncedQuery.trim() || undefined,
              status: statusFilter || undefined
            })
            if (cancelled)
                return
              setExams(data.items)
              setMeta(data.meta)

          } catch (err)
          {
            if (!cancelled)
              setError(err instanceof Error ? err.message : 'Unable to load exams.')
          } finally
          {
            if (!cancelled)
              setIsLoading(false)
          }
      }
        fetchExams();

      return () => {cancelled = true}
    }, [page , debouncedQuery , statusFilter]
  )


  const totalPages = Math.max(1, meta.pageCount)
    return (
    <div className="w-full max-w-[1440px] flex-1 px-4 py-6 font-[var(--font-sans)] lg:px-8 lg:py-7">
      <PageHeader
        eyebrow="Operations"
        title="Exams"
        description="Read-only view across organizations. Admins cannot take or edit exams."
      />
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 px-4 py-3 text-[14px] text-[var(--graphite)]"
        >
          <Icon name="alert" className="text-[var(--oxide)]" />
          <span>{error}</span>
        </div>
      )}
      <Panel padded={false} className="overflow-hidden">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
        <div className="relative inline-flex w-full sm:w-72">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
          />
          <input
            type="search"
            placeholder="Search exam or owner"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-[var(--graphite)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--evergreen)]"
          />
        </div>
        <div className="relative inline-flex">
          <select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 cursor-pointer appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-3 pr-9 text-[14px] text-[var(--graphite)] outline-none focus:border-[var(--evergreen)]"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="published">Published</option>
            <option value="in_review">In review</option>
            <option value="results_published">Results published</option>
            <option value="closed">Closed</option>
            <option value="draft">Draft</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <Icon
            name="chevronD"
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
          />
        </div>
      </div>

        <div className="overflow-auto scroll-quiet">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky top-0 z-10 h-10 whitespace-nowrap border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]"
                >
                  Exam
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 h-10 whitespace-nowrap border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]"
                >
                  Owner
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 h-10 whitespace-nowrap border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]"
                >
                  Type
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 h-10 whitespace-nowrap border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-right text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]"
                >
                  Students
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 h-10 whitespace-nowrap border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]"
                >
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td className="h-12 border-b border-[var(--line)] px-4">
                      <div className="h-4 w-48 animate-pulse rounded bg-[var(--line)]" />
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4">
                      <div className="h-4 w-32 animate-pulse rounded bg-[var(--line)]" />
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4">
                      <div className="h-4 w-16 animate-pulse rounded bg-[var(--line)]" />
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-right">
                      <div className="ml-auto h-4 w-10 animate-pulse rounded bg-[var(--line)]" />
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4">
                      <div className="h-6 w-20 animate-pulse rounded-md bg-[var(--line)]" />
                    </td>
                  </tr>
                ))
              ) : (
                exams.map((exam) => (
                  <tr key={exam.id}>
                    <td className="h-12 whitespace-nowrap border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)]">
                      <span className="font-medium text-[var(--graphite)]">
                        {exam.title}
                      </span>
                    </td>
                    <td className="h-12 whitespace-nowrap border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)]">
                      {exam.owner}
                    </td>
                    <td className="h-12 whitespace-nowrap border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)]">
                      {formatExamType(exam.type)}
                    </td>
                    <td className="h-12 whitespace-nowrap border-b border-[var(--line)] px-4 text-right font-mono text-[13px] text-[var(--ink-2)] tnum">
                      {exam.students}
                    </td>
                    <td className="h-12 whitespace-nowrap border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)]">
                      <ExamStatusChip status={exam.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!isLoading && !error && exams.length === 0 && (
          <EmptyState
            art="page"
            title="No exams yet"
            body="Exams created across organizations will appear here."
          />
        )}
        {/* Pagination */}
        <nav
          aria-label="Pagination"
          className="flex h-12 items-center justify-between gap-3 border-t border-[var(--line)] px-4 text-[13px] text-[var(--muted)]"
        >
          <span className="tnum">
            {isLoading && exams.length === 0
              ? 'Loading exams...'
              : meta.total === 0
                ? '0 exams'
                : `Page ${page} of ${totalPages} · ${meta.total} ${meta.total === 1 ? 'exam' : 'exams'}`}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="chevronL" size={16} />
            </button>
            {getVisiblePages(page, totalPages).map((p, idx) => {
              if (p === '...') {
                return (
                  <span key={`ellipsis-${idx}`} className="px-1 text-[var(--muted)]">
                    …
                  </span>
                )
              }
              return (
                <button
                  key={p}
                  type="button"
                  aria-current={p === page ? 'page' : undefined}
                  onClick={() => setPage(p)}
                  className={`h-8 min-w-8 rounded-md px-2 font-mono text-[13px] tnum transition-colors ${
                    p === page
                      ? 'bg-[var(--evergreen-100)] font-semibold text-[var(--evergreen)]'
                      : 'text-[var(--ink-2)] hover:bg-[var(--canvas)]'
                  }`}
                >
                  {p}
                </button>
              )
            })}
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= totalPages || exams.length === 0}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="chevronR" size={16} />
            </button>
          </div>
        </nav>
      </Panel>
    </div>
  )
}
