import { AdminIntegrityCaseSummary, getVisiblePages, PageMeta } from '@evalune/contracts'
import { Chip, EmptyState, Icon, Notice, PageHeader, Panel } from '@evalune/ui'
import { useEffect, useState } from 'react'
import { getAdminIntegrityCasesPage } from './api'

export interface AdminIntegrityEscalation {
  id: string
  organization: string
  detail: string
}
const PER_PAGE = 10

export function AdminIntegrity()
{

    const [cases, setCases] = useState<AdminIntegrityCaseSummary[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [page, setPage] = useState(1)
    const [meta, setMeta] = useState<PageMeta>({
      page: 1,
      pageSize: PER_PAGE,
      total: 0,
      pageCount: 1,
    })

      useEffect(() => {
    let cancelled = false
    async function loadCases() {
      try {
        setIsLoading(true)
        setError(null)
        const data = await getAdminIntegrityCasesPage({
          page,
          pageSize: PER_PAGE,
        })
        if (!cancelled) {
          setCases(data.items)
          setMeta(data.meta)
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load integrity escalations.',
          )
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }
    loadCases()
    return () => {
      cancelled = true
    }
  }, [page])

    const totalPages = Math.max(1, meta.pageCount)




  return (
    <div className="w-full max-w-[1440px] flex-1 px-4 py-6 font-[var(--font-sans)] lg:px-8 lg:py-7">
      <PageHeader
        eyebrow="Operations"
        title="Integrity"
        description="Platform-wide alert volume. Decisions belong to teachers; admins see aggregates only."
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
      <Notice tone="info" title="Evidence, not proof">
        Admins can escalate abnormal patterns (for example, a spike of
        OUT_OF_AREA at one site) but cannot change attempt decisions.
      </Notice>
      <Panel className="mt-6 overflow-hidden" title="Escalations" padded={false}>
        {isLoading ? (
          <ul className="divide-y divide-[var(--line)]">
            {Array.from({ length: 3 }).map((_, i) => (
              <li key={i} className="flex h-14 items-center gap-3 px-5">
                <div className="h-4 w-4 animate-pulse rounded bg-[var(--line)]" />
                <div className="h-4 flex-1 max-w-md animate-pulse rounded bg-[var(--line)]" />
                <div className="h-6 w-16 animate-pulse rounded-md bg-[var(--line)]" />
              </li>
            ))}
          </ul>
        ) : cases.length > 0 ? (
          <ul className="divide-y divide-[var(--line)] text-[14px]">
            {cases.map((item) => (
              <li key={item.id} className="flex h-14 items-center gap-3 px-5">
                <Icon
                  name="alert"
                  size={18}
                  className={
                    item.status === 'open'
                      ? 'shrink-0 text-[var(--signal-ink)]'
                      : 'shrink-0 text-[var(--muted)]'
                  }
                />
                <span className="flex-1 truncate text-[var(--ink-2)]">
                  <span className="font-medium text-[var(--graphite)]">
                    {item.organizationName}
                  </span>{' '}
                  · {item.detail}
                </span>
                {item.status === 'open' ? (
                  <Chip tone="warning" icon="clock">
                    Open
                  </Chip>
                ) : (
                  <Chip tone="success" icon="check">
                    Resolved
                  </Chip>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            art="page"
            title="No escalated integrity cases"
            body="Cases escalated to the platform admin across organizations will appear here."
          />
        )}
        {/* Pagination */}
        <nav
          aria-label="Pagination"
          className="flex h-12 items-center justify-between gap-3 border-t border-[var(--line)] px-4 text-[13px] text-[var(--muted)]"
        >
          <span className="tnum">
            {isLoading && cases.length === 0
              ? 'Loading escalations...'
              : meta.total === 0
                ? '0 escalations'
                : `Page ${page} of ${totalPages} · ${meta.total} ${meta.total === 1 ? 'escalation' : 'escalations'}`}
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
              disabled={page >= totalPages || cases.length === 0}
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
