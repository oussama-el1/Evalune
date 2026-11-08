import { Link } from 'react-router'
import { getAdminAuditEvents, type AdminAuditEvent } from './api'
import { useEffect, useState, useMemo } from 'react'
import { Icon } from '@/foundations'

export function AdminAuditActivity() {
  const [events, setEvents] = useState<AdminAuditEvent[] | undefined>([])
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [actionFilter, setActionFilter] = useState<string>('All actions')

  useEffect(() => {
    async function fetchAuditEvents() {
      setIsLoading(true)
      const data = await getAdminAuditEvents()
      if (!data) {
        setEvents(undefined)
        setIsLoading(false)
        return
      }
      setEvents(data)
      setIsLoading(false)
    }
    fetchAuditEvents()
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
    <main className="min-h-screen bg-[var(--canvas)] p-8 font-[var(--font-sans)]">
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
        <p className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
          Governance
        </p>
        <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
          Audit activity
        </h1>
        <p className="mt-1.5 text-[15px] text-[var(--muted)] max-w-2xl">
          Every admin edit, role change, suspension, and deletion. Entries
          cannot be edited.
        </p>
      </header>
      {/* Main Audit Card */}
      <div className="rounded-xl border border-[var(--line-strong)] bg-white shadow-sm overflow-hidden">
        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
          {/* Search Input with Icon */}
          <div className="relative inline-flex">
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
              className="h-10 w-72 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-[var(--graphite)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--evergreen)]"
            />
          </div>
          {/* Action Filter Dropdown with Custom Chevron */}
          <div className="relative inline-flex">
            <select
              aria-label="Action"
              value={actionFilter}
              onChange={({ target }) => setActionFilter(target.value)}
              className="h-10 appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-3 pr-9 text-[14px] font-medium text-[var(--graphite)] outline-none focus:border-[var(--evergreen)] cursor-pointer"
            >
              <option>All actions</option>
              <option>Changed role</option>
              <option>Suspended user</option>
              <option>Reactivated user</option>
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
          <table className="w-full text-left text-[14px] border-collapse">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--surface-2)] text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <th className="h-10 px-5 text-left whitespace-nowrap">
                  Time (UTC)
                </th>
                <th className="h-10 px-5 text-left whitespace-nowrap">
                  Entry
                </th>
                <th className="h-10 px-5 text-left whitespace-nowrap">
                  Actor
                </th>
                <th className="h-10 px-5 text-left whitespace-nowrap">
                  Action
                </th>
                <th className="h-10 px-5 text-left whitespace-nowrap">
                  Target
                </th>
                <th className="h-10 px-5 text-left w-full">
                  Detail
                </th>
              </tr>
            </thead>
            <tbody>
              {filtred.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-[var(--line)] hover:bg-[var(--surface-2)] transition-colors"
                >
                  <td className="whitespace-nowrap px-5 py-3.5 font-mono text-[12px] text-[var(--muted)]">
                    {item.timestamp}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 font-mono text-[12px] text-[var(--muted)]">
                    {item.id}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5">
                    {item.actor}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 font-medium text-[var(--graphite)]">
                    {item.action}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5">
                    {item.target}
                  </td>
                  <td className="px-5 py-3.5 text-[var(--muted)]">
                    {item.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* Empty State */}
          {filtred.length === 0 && (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
              <h3 className="text-[16px] font-semibold text-[var(--graphite)]">
                No entries
              </h3>
              <p className="mt-1 text-[14px] text-[var(--muted)]">
                Adjust the search or action filter.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
