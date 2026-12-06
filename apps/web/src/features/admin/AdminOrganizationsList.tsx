import { useEffect, useState, useMemo } from 'react'
import { Chip, EmptyArt, Icon } from '@evalune/ui'
import { AdminOrganizationsPage, getAdminOrganizationsPage, type AdminOrganization } from './api'
import { useNavigate } from 'react-router'
import { getVisiblePages } from '@evalune/contracts'

/** Status Chip component following Figma design tokens */
function OrgStatusChip({ status }: { status: AdminOrganization['status'] }) {
  const config = {
    Active: {
      tone: 'success' as const,
      iconName: 'check' as const,
    },
    Suspended: {
      tone: 'error' as const,
      iconName: 'lock' as const,
    },
    Pending: {
      tone: 'warning' as const,
      iconName: 'clock' as const,
    },
  }[status] || {
    tone: 'neutral' as const,
    iconName: 'clock' as const,
  }

  return (
    <Chip tone={config.tone} icon={config.iconName}>
      {status}
    </Chip>
  )
}

const PER_PAGE = 8

export function AdminOrganizationsList() {
  const [organizations, setOrganizations] = useState<AdminOrganization[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [error, setError] = useState<string>('')
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState<AdminOrganizationsPage['meta']>({
      page: 1,
      pageSize: PER_PAGE,
      total: 0,
      pageCount: 1,
    })
  const [debouncedQuery, setDebouncedQuery] = useState('')

  const navigate = useNavigate();

  useEffect(() =>
  {
    const handler = setTimeout(() =>
    {
      setDebouncedQuery(searchQuery)
    }, 300)

    return () => clearTimeout(handler);
  }, [searchQuery])



  useEffect(() => {
    let cancelled = false

    async function loadOrganizations() {
      try {
        setIsLoading(true)
        setError('')
        const data = await getAdminOrganizationsPage(
          {
            page ,
            pageSize : PER_PAGE,
            search : debouncedQuery.trim() || undefined,
            status : statusFilter
          }
        )
        if (cancelled) return
        if (!data) {
          setError('No organizations found.')
          return
        }
        setOrganizations(data.items)
        setMeta(data.meta)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load organizations.')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    loadOrganizations()

    return () => {
      cancelled = true
    }
  }, [page, debouncedQuery, statusFilter])


  const totalPages = Math.max(1, meta.pageCount)

  const rows = organizations;
  const totalOrgsCount = meta.total


  return (
    <div className="w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-7 font-[var(--font-sans)]">
      {/* Page Header */}
      <header className="mb-6">
        <p className="mb-1 text-[13px] leading-[18px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
          Directory
        </p>
        <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
          Organizations
        </h1>
        <p className="mt-1.5 text-[15px] leading-[23px] text-[var(--muted)]">
          {isLoading && organizations.length === 0
            ? 'Loading organizations...'
            : `${totalOrgsCount} ${totalOrgsCount === 1 ? 'organization' : 'organizations'}`}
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

      {/* Organizations Card */}
      <section className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
          {/* Search Input with Search Icon */}
          <div className="relative inline-flex w-full sm:w-72">
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
            <input
              type="search"
              placeholder="Search organization or owner"
              className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-[var(--graphite)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--evergreen)]"
              value={searchQuery}
              onChange={({ target }) => {
                setSearchQuery(target.value)
                setPage(1)
              }}
            />
          </div>

          {/* Status Dropdown with Custom Chevron */}
          <div className="relative inline-flex">
            <select
              aria-label="Status"
              className="h-10 appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-3 pr-9 text-[14px] text-[var(--graphite)] outline-none focus:border-[var(--evergreen)] cursor-pointer"
              value={statusFilter}
              onChange={({ target }) => {
                setStatusFilter(target.value)
                setPage(1)
              }}
            >
              <option>All statuses</option>
              <option>Active</option>
              <option>Suspended</option>
            </select>
            <Icon
              name="chevronD"
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
          </div>
        </div>

        {/* Organizations Table */}
        <div className="overflow-x-auto scroll-quiet">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Organization
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Owner
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-right text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Members
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-right text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Exams
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Created
                </th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 6 }).map((_, j) => (
                      <td
                        key={j}
                        className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap"
                      >
                        <div className="skeleton h-3.5 w-full max-w-32" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                rows.map((item) => (
                  <tr
                    key={item.id}
                    className="cursor-pointer hover:bg-[var(--surface-2)] transition-colors"
                    onClick={() => navigate(`/admin/organizations/${item.id}`)}
                  >
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] font-medium text-[var(--graphite)] whitespace-nowrap">
                      {item.name}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.owner}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-right font-mono tnum text-[13px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.members}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-right font-mono tnum text-[13px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.exams}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.created}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 whitespace-nowrap">
                      <OrgStatusChip status={item.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Empty State */}
          {rows.length === 0 && !isLoading && (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
              <EmptyArt variant="search" />
              <h3 className="mt-4 text-[17px] leading-[25px] font-semibold text-[var(--graphite)]">
                No organizations match
              </h3>
              <p className="mt-1 text-[14px] text-[var(--muted)]">
                Try another search.
              </p>
            </div>
          )}
        </div>

        {/* Pagination */}
        <nav
          aria-label="Pagination"
          className="flex h-12 items-center justify-between gap-3 border-t border-[var(--line)] px-4 text-[13px] text-[var(--muted)]"
        >
          <span className="tnum">
            {isLoading && rows.length === 0
              ? 'Loading organizations...'
              : rows.length === 0
                ? '0 organizations'
                : `Page ${page} of ${totalPages} · ${totalOrgsCount} ${totalOrgsCount === 1 ? 'organization' : 'organizations'}`}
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
              disabled={page >= totalPages || rows.length === 0}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="chevronR" size={16} />
            </button>
          </div>
        </nav>
      </section>
    </div>
  )
}
