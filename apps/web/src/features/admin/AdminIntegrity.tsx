import { AdminIntegrityCaseSummary, formatAuditTime, PageMeta } from '@evalune/contracts'
import { Chip, EmptyState, Notice, PageHeader } from '@evalune/ui'
import { useEffect, useState } from 'react'
import { getAdminIntegrityCasesPage } from './api'
import { ADMIN_PAGE_SIZE, ADMIN_TH, AdminLoadError, AdminPagination, AdminTableFrame } from './AdminTable'

export interface AdminIntegrityEscalation {
  id: string
  organization: string
  detail: string
}

const CELL = 'h-12 whitespace-nowrap border-b border-line px-4 text-[14px] text-ink-2'
const COLUMN_COUNT = 6

function sourceLabel(source: AdminIntegrityCaseSummary['source']): string {
  return source === 'similarity' ? 'Similar answers' : 'Manual'
}

function CaseStatusChip({ status }: { status: AdminIntegrityCaseSummary['status'] }) {
  if (status === 'open') return <Chip tone="warning" icon="clock">Open</Chip>
  return <Chip tone="success" icon="check">Resolved</Chip>
}

export function AdminIntegrity() {
  const [cases, setCases] = useState<AdminIntegrityCaseSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState<PageMeta>({ page: 1, pageSize: ADMIN_PAGE_SIZE, total: 0, pageCount: 1 })

  useEffect(() => {
    let cancelled = false

    async function loadCases() {
      try {
        setIsLoading(true)
        setError(null)
        const data = await getAdminIntegrityCasesPage({ page, pageSize: ADMIN_PAGE_SIZE })
        if (cancelled) return
        setCases(data.items)
        setMeta(data.meta)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load integrity escalations.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    loadCases()

    return () => { cancelled = true }
  }, [page])

  const totalPages = Math.max(1, meta.pageCount)
  const firstLoad = isLoading && cases.length === 0

  const footer = (
    <AdminPagination
      page={page}
      pageCount={totalPages}
      busy={isLoading}
      onPage={setPage}
      summary={firstLoad ? 'Loading escalations…' : meta.total === 0 ? '0 escalations' : `Page ${page} of ${totalPages} · ${meta.total} ${meta.total === 1 ? 'escalation' : 'escalations'}`}
    />
  )

  return (
    <div className="w-full min-w-0">
      <title>Integrity · Admin · Evalune</title>
      <PageHeader
        eyebrow="Operations"
        title="Integrity"
        description="Platform-wide alert volume. Decisions belong to teachers; admins see aggregates only."
      />
      {error && <AdminLoadError message={error} />}
      <div className="mb-6">
        <Notice tone="info" title="Evidence, not proof">
          Exam owners escalate integrity cases here from a student's integrity
          report. This list is read only: the exam owner makes every decision on
          the attempt.
        </Notice>
      </div>

      <AdminTableFrame label="Escalations" title="Escalations" footer={footer}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr>
              <th scope="col" className={ADMIN_TH}>Escalated (UTC)</th>
              <th scope="col" className={ADMIN_TH}>Organization</th>
              <th scope="col" className={ADMIN_TH}>Exam</th>
              <th scope="col" className={ADMIN_TH}>Source</th>
              <th scope="col" className={ADMIN_TH}>Detail</th>
              <th scope="col" className={ADMIN_TH}>Status</th>
            </tr>
          </thead>
          <tbody>
            {firstLoad ? (
              Array.from({ length: 4 }, (_, row) => (
                <tr key={row}>
                  {Array.from({ length: COLUMN_COUNT }, (_, cell) => (
                    <td key={cell} className={CELL}><div className="skeleton h-3.5 w-full max-w-32" /></td>
                  ))}
                </tr>
              ))
            ) : (
              cases.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-surface-2">
                  <td className={`${CELL} font-mono text-[13px] tnum`}>{formatAuditTime(item.escalatedAt)}</td>
                  <td className={`${CELL} font-medium text-ink`}>{item.organizationName}</td>
                  <td className={CELL}>{item.examTitle}</td>
                  <td className={CELL}>{sourceLabel(item.source)}</td>
                  <td className="h-12 border-b border-line px-4 text-[14px] text-muted">{item.detail}</td>
                  <td className={CELL}><CaseStatusChip status={item.status} /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {!isLoading && !error && cases.length === 0 && (
          <EmptyState
            art="page"
            title="No escalated integrity cases"
            body="Cases escalated to the platform admin across organizations will appear here."
          />
        )}
      </AdminTableFrame>
    </div>
  )
}
