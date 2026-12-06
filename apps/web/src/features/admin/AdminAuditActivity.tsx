import { useSearchParams } from 'react-router'
import { getAdminAuditEventsPage, type AdminAuditEvent } from './api'
import { useEffect, useState} from 'react'
import { EmptyArt, Icon } from '@evalune/ui'
import { getVisiblePages } from '@evalune/contracts'

const PER_PAGE = 10
export function AdminAuditActivity() {
  const [events, setEvents] = useState<AdminAuditEvent[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [actionFilter, setActionFilter] = useState<string>('')
  const [queryParams] = useSearchParams()
  const urlQuery = queryParams.get('q') || ''
  const [searchQuery, setSearchQuery] = useState<string>(urlQuery)
  const [page , setPage] = useState(1);
  const [meta, setMeta] = useState({
            page: 1,
            pageSize: PER_PAGE,
            total: 0,
            pageCount: 1,
          })


  useEffect(() => {
    setSearchQuery(urlQuery)
  }, [urlQuery])

  useEffect(() => {
    let cancelled = false

    async function fetchAuditEvents() {
      try {
        setIsLoading(true)
        setError(null)
        const data = await getAdminAuditEventsPage({
          q : searchQuery.trim() || undefined,
          action : actionFilter || undefined ,
          page,
          pageSize : PER_PAGE
        })
        if (cancelled) return
        if (!data) {
          setEvents([])
          return
        }
        setEvents(data.items)
        setMeta(data.meta)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load audit activity.')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }
    fetchAuditEvents()

    return () => {
      cancelled = true
    }
  }, [searchQuery, actionFilter , page])

  return (
    <div className="w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-7 font-[var(--font-sans)]">
      {/* Header with Breadcrumb Navigation */}
        <header className="mb-6">
            <p className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
              Governance
            </p>
            <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
              Audit activity
            </h1>
            <p className="mt-1.5 text-[15px] leading-[23px] text-[var(--muted)] max-w-2xl">
              Every admin edit, role change, suspension, and deletion. Entries cannot be edited.
        </p>
      </header>
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 px-4 py-3 text-[14px] text-[var(--graphite)]"
        >
          <Icon name="alert" className="text-[var(--oxide)]" />
          <span>{error}</span>
        </div>
      )}
      {/* Main Audit Card */}
      <section className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
          {/* Search Input with Icon */}
          <div className="relative inline-flex w-full sm:w-72">
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
            <input
              type="search"
              placeholder="Search actor, target, or ID"
              value={searchQuery}
              onChange={({ target }) =>{ setSearchQuery(target.value); setPage(1)}}
              className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-[var(--graphite)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--evergreen)]"
            />
          </div>
          {/* Action Filter Dropdown with Custom Chevron */}
          <div className="relative inline-flex">
            <select
              aria-label="Action"
              value={actionFilter}
              onChange={({ target }) => {setActionFilter(target.value) ; setPage(1)}}
              className="h-10 appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-3 pr-9 text-[14px] text-[var(--graphite)] outline-none focus:border-[var(--evergreen)] cursor-pointer"
            >
              <option value="">All actions</option>
              <option value="user.role_changed">Changed role</option>
              <option value="user.suspended">Suspended user</option>
              <option value="user.restored">Reactivated user</option>
              <option value="user.deleted">Deleted user</option>
              <option value="user.updated">Edited user</option>
              <option value="organization.deleted">Deleted organization</option>
            </select>
            <Icon
              name="chevronD"
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
          </div>
        </div>
        {/* Table Container */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Time (UTC)
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Entry
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Actor
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Action
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Target
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Detail
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 6 }).map((_, j) => (
                      <td key={j} className="h-12 border-b border-[var(--line)] px-4 whitespace-nowrap">
                        <div className="h-3.5 w-full max-w-32 animate-pulse rounded bg-[var(--line)]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                    events.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <td className="h-12 border-b border-[var(--line)] px-4 font-mono tnum text-[13px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.timestamp}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 font-mono tnum text-[13px] text-[var(--evergreen)] whitespace-nowrap">
                        <span title={item.id} className='cursor-help'>{`AUD-${item.id.length > 5 ? item.id.slice(0, 5) : item.id}…`}</span>
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                        <span title={item.actor} className='cursor-help' > {item.actorN ?? `A-${item.actor.length > 5 ? item.actor.slice(0 , 5) : item.actor}…` }</span>
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md bg-[var(--canvas)] px-2 py-0.5 text-[12px] font-medium text-[var(--ink-2)]">{item.action}</span>
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.target}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--muted)]">
                      {item.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <nav
            aria-label="Pagination"
            className="flex h-12 items-center justify-between gap-3 border-t border-[var(--line)] px-4 text-[13px] text-[var(--muted)]"
          >
            <span className="tnum">
              {isLoading && meta.total === 0
                ? 'Loading audit events...'
                : meta.total === 0
                  ? '0 entries'
                  : `Page ${page} of ${meta.pageCount} · ${meta.total} entries`}
            </span>
            <div className="flex items-center gap-1">
              {/* Previous Page Button */}
              <button
                aria-label="Previous page"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Icon name="chevronL" size={16} />
              </button>
              {/* Numeric Page Buttons */}
              {getVisiblePages(page, meta.pageCount).map((p, idx) => {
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
              {/* Next Page Button */}
              <button
                aria-label="Next page"
                disabled={page >= meta.pageCount || events.length === 0 || isLoading}
                onClick={() => setPage((p) => Math.min(meta.pageCount, p + 1))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Icon name="chevronR" size={16} />
              </button>
            </div>
          </nav>

          {/* Empty State */}
          {events.length === 0 && !isLoading && (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
              <EmptyArt variant="search" />
              <h3 className="mt-4 text-[17px] leading-[25px] font-semibold text-[var(--graphite)]">
                No entries
              </h3>
              <p className="mt-1 text-[14px] text-[var(--muted)]">
                Adjust the search or action filter.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
