import { useSearchParams } from 'react-router'
import { useEffect, useState } from 'react'
import { EmptyState, PageHeader } from '@evalune/ui'
import { getAdminAuditEventsPage, type AdminAuditEvent } from './api'
import { ADMIN_PAGE_SIZE, ADMIN_TH, AdminLoadError, AdminPagination, AdminSearch, AdminSelect, AdminTableFrame } from './AdminTable'

const ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  { value: 'user.role_changed', label: 'Changed role' },
  { value: 'user.suspended', label: 'Suspended user' },
  { value: 'user.restored', label: 'Reactivated user' },
  { value: 'user.deleted', label: 'Deleted user' },
  { value: 'user.updated', label: 'Edited user' },
  { value: 'organization.suspended', label: 'Suspended organization' },
  { value: 'organization.restored', label: 'Reactivated organization' },
  { value: 'organization.deleted', label: 'Deleted organization' },
]

const CELL = 'h-12 whitespace-nowrap border-b border-line px-4 text-[14px] text-ink-2'
const COLUMN_COUNT = 6

/** Ids start with their creation time, so the end is the part that tells entries apart. */
function shortEntryId(id: string): string {
  return `AUD-${id.slice(-6).toUpperCase()}`
}

function shortActorId(id: string): string {
  return `A-${id.slice(-6).toUpperCase()}`
}

export function AdminAuditActivity() {
  const [events, setEvents] = useState<AdminAuditEvent[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionFilter, setActionFilter] = useState('')
  const [queryParams] = useSearchParams()
  const urlQuery = queryParams.get('q') || ''
  const [searchQuery, setSearchQuery] = useState(urlQuery)
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery)
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ page: 1, pageSize: ADMIN_PAGE_SIZE, total: 0, pageCount: 1 })

  useEffect(() => {
    setSearchQuery(urlQuery)
    setDebouncedQuery(urlQuery)
  }, [urlQuery])

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchQuery), 300)
    return () => clearTimeout(handler)
  }, [searchQuery])

  useEffect(() => {
    let cancelled = false

    async function fetchAuditEvents() {
      try {
        setIsLoading(true)
        setError(null)
        const data = await getAdminAuditEventsPage({
          q: debouncedQuery.trim() || undefined,
          action: actionFilter || undefined,
          page,
          pageSize: ADMIN_PAGE_SIZE,
        })
        if (cancelled) return
        setEvents(data.items)
        setMeta(data.meta)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load audit activity.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    fetchAuditEvents()

    return () => { cancelled = true }
  }, [debouncedQuery, actionFilter, page])

  const firstLoad = isLoading && events.length === 0
  const filtered = Boolean(debouncedQuery.trim() || actionFilter)

  const toolbar = (
    <>
      <AdminSearch label="Search actor, target, or ID" value={searchQuery} onChange={(value) => { setSearchQuery(value); setPage(1) }} />
      <AdminSelect label="Action" value={actionFilter} options={ACTION_OPTIONS} onChange={(value) => { setActionFilter(value); setPage(1) }} />
    </>
  )

  const footer = (
    <AdminPagination
      page={page}
      pageCount={meta.pageCount}
      busy={isLoading}
      onPage={setPage}
      summary={firstLoad ? 'Loading audit events…' : meta.total === 0 ? '0 entries' : `Page ${page} of ${meta.pageCount} · ${meta.total.toLocaleString()} ${meta.total === 1 ? 'entry' : 'entries'}`}
    />
  )

  return (
    <div className="w-full min-w-0">
      <title>Audit activity · Admin · Evalune</title>
      <PageHeader
        eyebrow="Governance"
        title="Audit activity"
        description="Every admin edit, role change, suspension, and deletion. Entries cannot be edited."
      />
      {error && <AdminLoadError message={error} />}

      <AdminTableFrame label="Audit entries" toolbar={toolbar} footer={footer}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr>
              <th scope="col" className={ADMIN_TH}>Time (UTC)</th>
              <th scope="col" className={ADMIN_TH}>Entry</th>
              <th scope="col" className={ADMIN_TH}>Actor</th>
              <th scope="col" className={ADMIN_TH}>Action</th>
              <th scope="col" className={ADMIN_TH}>Target</th>
              <th scope="col" className={ADMIN_TH}>Detail</th>
            </tr>
          </thead>
          <tbody>
            {firstLoad ? (
              Array.from({ length: 6 }, (_, row) => (
                <tr key={row}>
                  {Array.from({ length: COLUMN_COUNT }, (_, cell) => (
                    <td key={cell} className={CELL}><div className="skeleton h-3.5 w-full max-w-32" /></td>
                  ))}
                </tr>
              ))
            ) : (
              events.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-surface-2">
                  <td className={`${CELL} font-mono text-[13px] tnum`}>{item.timestamp}</td>
                  <td className={`${CELL} font-mono text-[13px] tnum text-ever`}>
                    <span title={item.id}>{shortEntryId(item.id)}</span>
                  </td>
                  <td className={CELL}>
                    <span title={item.actor}>{item.actorN ?? shortActorId(item.actor)}</span>
                  </td>
                  <td className={CELL}>
                    <span className="inline-flex items-center rounded-md bg-canvas px-2 py-0.5 text-[12px] font-medium text-ink-2">{item.action}</span>
                  </td>
                  <td className={CELL}>{item.target}</td>
                  <td className="h-12 border-b border-line px-4 text-[14px] text-muted">{item.detail}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {!isLoading && !error && events.length === 0 && (
          <EmptyState
            art="search"
            title={filtered ? 'No entries match' : 'No entries yet'}
            body={filtered ? 'Adjust the search or the action filter.' : 'Admin actions will be listed here.'}
          />
        )}
      </AdminTableFrame>
    </div>
  )
}
