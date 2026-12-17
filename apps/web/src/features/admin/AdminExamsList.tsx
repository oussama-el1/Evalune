import { EmptyState, PageHeader } from '@evalune/ui'
import { ExamStatusChip } from './AdminOrganizationDetail'
import { useEffect, useState } from 'react'
import { AdminExamSummary, PageMeta } from '@evalune/contracts'
import { getAdminExamsPage } from './api'
import { ADMIN_PAGE_SIZE, ADMIN_TH, AdminLoadError, AdminPagination, AdminSearch, AdminSelect, AdminTableFrame } from './AdminTable'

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

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'published', label: 'Published' },
  { value: 'in_review', label: 'In review' },
  { value: 'results_published', label: 'Results published' },
  { value: 'closed', label: 'Closed' },
  { value: 'draft', label: 'Draft' },
  { value: 'cancelled', label: 'Cancelled' },
]

const CELL = 'h-12 whitespace-nowrap border-b border-line px-4 text-[14px] text-ink-2'

function formatExamType(type: AdminExamSummary['type']): string {
  return type === 'on_site' ? 'On-site' : 'Remote'
}

export function AdminExamsList() {
  const [exams, setExams] = useState<AdminExamSummary[]>([])
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState<PageMeta>({ page: 1, pageSize: ADMIN_PAGE_SIZE, total: 0, pageCount: 1 })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchQuery), 300)
    return () => clearTimeout(handler)
  }, [searchQuery])

  useEffect(() => {
    let cancelled = false

    async function fetchExams() {
      try {
        setIsLoading(true)
        setError(null)
        const data = await getAdminExamsPage({
          page,
          pageSize: ADMIN_PAGE_SIZE,
          q: debouncedQuery.trim() || undefined,
          status: statusFilter || undefined,
        })
        if (cancelled) return
        setExams(data.items)
        setMeta(data.meta)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load exams.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    fetchExams()

    return () => { cancelled = true }
  }, [page, debouncedQuery, statusFilter])

  const totalPages = Math.max(1, meta.pageCount)
  const firstLoad = isLoading && exams.length === 0
  const filtered = Boolean(debouncedQuery.trim() || statusFilter)

  const toolbar = (
    <>
      <AdminSearch label="Search exam or owner" value={searchQuery} onChange={(value) => { setSearchQuery(value); setPage(1) }} />
      <AdminSelect label="Status" value={statusFilter} options={STATUS_OPTIONS} onChange={(value) => { setStatusFilter(value); setPage(1) }} />
    </>
  )

  const footer = (
    <AdminPagination
      page={page}
      pageCount={totalPages}
      busy={isLoading}
      onPage={setPage}
      summary={firstLoad ? 'Loading exams…' : meta.total === 0 ? '0 exams' : `Page ${page} of ${totalPages} · ${meta.total} ${meta.total === 1 ? 'exam' : 'exams'}`}
    />
  )

  return (
    <div className="w-full min-w-0">
      <title>Exams · Admin · Evalune</title>
      <PageHeader
        eyebrow="Operations"
        title="Exams"
        description="Read-only view across organizations. Admins cannot take or edit exams."
      />
      {error && <AdminLoadError message={error} />}
      <AdminTableFrame label="Exams" toolbar={toolbar} footer={footer}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr>
              <th scope="col" className={ADMIN_TH}>Exam</th>
              <th scope="col" className={ADMIN_TH}>Owner</th>
              <th scope="col" className={ADMIN_TH}>Type</th>
              <th scope="col" className={`${ADMIN_TH} text-right`}>Students</th>
              <th scope="col" className={ADMIN_TH}>Status</th>
            </tr>
          </thead>
          <tbody>
            {firstLoad ? (
              Array.from({ length: 6 }, (_, row) => (
                <tr key={row}>
                  {Array.from({ length: 5 }, (_, cell) => (
                    <td key={cell} className={CELL}><div className="skeleton h-3.5 w-full max-w-32" /></td>
                  ))}
                </tr>
              ))
            ) : (
              exams.map((exam) => (
                <tr key={exam.id} className="transition-colors hover:bg-surface-2">
                  <td className={`${CELL} font-medium text-ink`}>{exam.title}</td>
                  <td className={CELL}>{exam.owner}</td>
                  <td className={CELL}>{formatExamType(exam.type)}</td>
                  <td className={`${CELL} text-right font-mono text-[13px] tnum`}>{exam.students}</td>
                  <td className={CELL}><ExamStatusChip status={exam.status} /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {!isLoading && !error && exams.length === 0 && (
          <EmptyState
            art={filtered ? 'search' : 'page'}
            title={filtered ? 'No exams match' : 'No exams yet'}
            body={filtered ? 'Try another search or status.' : 'Exams created across organizations will appear here.'}
          />
        )}
      </AdminTableFrame>
    </div>
  )
}
