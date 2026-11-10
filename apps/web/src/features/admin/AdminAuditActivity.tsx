import { Link, useSearchParams } from 'react-router'
import { getAdminAuditEvents, type AdminAuditEvent } from './api'
import { useEffect, useState, useMemo } from 'react'
import { EmptyArt, Icon } from '@/foundations'

export function AdminAuditActivity() {
  const [events, setEvents] = useState<AdminAuditEvent[] | undefined>([])
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [actionFilter, setActionFilter] = useState<string>('All actions')
  const [queryParams] = useSearchParams()
  const urlQuery = queryParams.get('q') || ''
  const [searchQuery, setSearchQuery] = useState<string>(urlQuery)

  useEffect(() => {
    setSearchQuery(urlQuery)
  }, [urlQuery])

  useEffect(() => {
    let cancelled = false

    async function fetchAuditEvents() {
      try {
        setIsLoading(true)
        setError(null)
        const data = await getAdminAuditEvents()
        if (cancelled) return
        if (!data) {
          setEvents(undefined)
          return
        }
        setEvents(data)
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
  }, [])

  const filtred = useMemo(() => {
    return (events || []).filter((item) => {
      const matchAction =
        actionFilter === 'All actions' || actionFilter === item.action

      const query = searchQuery.toLowerCase()
      const matchQuery =
        !query ||
        item.action.toLowerCase().includes(query) ||
        item.actor.toLowerCase().includes(query) ||
        item.detail.toLowerCase().includes(query) ||
        item.id.toLowerCase().includes(query) ||
        item.target.toLowerCase().includes(query) ||
        item.timestamp.toLowerCase().includes(query)
      return matchAction && matchQuery
    })
  }, [events, searchQuery, actionFilter])

  return (
    <main className="w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-7 font-[var(--font-sans)]">
      {/* Header with Breadcrumb Navigation */}
      <header className="mb-6">
        <nav className="mb-3 flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
          <Link
            to="/admin/users"
            className="hover:text-[var(--graphite)] hover:underline"
          >
            Users
          </Link>
          <Icon name="chevronR" size={12} />
          <span className="font-medium text-[var(--graphite)]">
            Audit activity
          </span>
        </nav>
        <p className="mb-1 text-[13px] leading-[18px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
          Governance
        </p>
        <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
          Audit activity
        </h1>
        <p className="mt-1.5 text-[15px] leading-[23px] text-[var(--muted)] max-w-2xl">
          Every admin edit, role change, suspension, and deletion. Entries
          cannot be edited.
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
              onChange={({ target }) => setSearchQuery(target.value)}
              className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-[var(--graphite)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--evergreen)]"
            />
          </div>
          {/* Action Filter Dropdown with Custom Chevron */}
          <div className="relative inline-flex">
            <select
              aria-label="Action"
              value={actionFilter}
              onChange={({ target }) => setActionFilter(target.value)}
              className="h-10 appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-3 pr-9 text-[14px] text-[var(--graphite)] outline-none focus:border-[var(--evergreen)] cursor-pointer"
            >
              <option>All actions</option>
              <option>Changed role</option>
              <option>Suspended user</option>
              <option>Reactivated user</option>
              <option>Deleted user</option>
              <option>Deleted organization</option>
              <option>Edited user</option>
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
                filtred.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <td className="h-12 border-b border-[var(--line)] px-4 font-mono tnum text-[13px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.timestamp}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 font-mono tnum text-[13px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.id}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.actor}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] whitespace-nowrap">
                      <span className="font-medium text-[var(--graphite)]">{item.action}</span>
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                      {item.target}
                    </td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--muted)] whitespace-nowrap">
                      {item.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {/* Empty State */}
          {filtred.length === 0 && !isLoading && (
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
    </main>
  )
}
