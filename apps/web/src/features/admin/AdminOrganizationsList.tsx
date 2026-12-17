import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Chip, EmptyState, PageHeader } from '@evalune/ui'
import { AdminOrganizationsPage, getAdminOrganizationsPage, type AdminOrganization } from './api'
import { ADMIN_PAGE_SIZE, ADMIN_TH, AdminLoadError, AdminPagination, AdminSearch, AdminSelect, AdminTableFrame } from './AdminTable'

/** Status = icon + text + colour, never colour alone. */
function OrgStatusChip({ status }: { status: AdminOrganization['status'] }) {
  if (status === 'Active') return <Chip tone="success" icon="check">Active</Chip>
  if (status === 'Suspended') return <Chip tone="error" icon="lock">Suspended</Chip>
  return <Chip tone="warning" icon="clock">{status}</Chip>
}

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'Active', label: 'Active' },
  { value: 'Suspended', label: 'Suspended' },
]

const CELL = 'h-12 whitespace-nowrap border-b border-line px-4 text-[14px] text-ink-2'
const NUMBER_CELL = `${CELL} text-right font-mono text-[13px] tnum`

export function AdminOrganizationsList() {
  const [organizations, setOrganizations] = useState<AdminOrganization[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState<AdminOrganizationsPage['meta']>({ page: 1, pageSize: ADMIN_PAGE_SIZE, total: 0, pageCount: 1 })
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchQuery), 300)
    return () => clearTimeout(handler)
  }, [searchQuery])

  useEffect(() => {
    let cancelled = false

    async function loadOrganizations() {
      try {
        setIsLoading(true)
        setError('')
        const data = await getAdminOrganizationsPage({
          page,
          pageSize: ADMIN_PAGE_SIZE,
          search: debouncedQuery.trim() || undefined,
          status: statusFilter || undefined,
        })
        if (cancelled) return
        setOrganizations(data.items)
        setMeta(data.meta)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load organizations.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    loadOrganizations()

    return () => { cancelled = true }
  }, [page, debouncedQuery, statusFilter])

  const totalPages = Math.max(1, meta.pageCount)
  const total = meta.total
  const firstLoad = isLoading && organizations.length === 0
  const filtered = Boolean(debouncedQuery.trim() || statusFilter)
  const countLabel = `${total} ${total === 1 ? 'organization' : 'organizations'}`

  const toolbar = (
    <>
      <AdminSearch label="Search organization or owner" value={searchQuery} onChange={(value) => { setSearchQuery(value); setPage(1) }} />
      <AdminSelect label="Status" value={statusFilter} options={STATUS_OPTIONS} onChange={(value) => { setStatusFilter(value); setPage(1) }} />
    </>
  )

  const footer = (
    <AdminPagination
      page={page}
      pageCount={totalPages}
      busy={isLoading}
      onPage={setPage}
      summary={firstLoad ? 'Loading organizations…' : total === 0 ? '0 organizations' : `Page ${page} of ${totalPages} · ${countLabel}`}
    />
  )

  return (
    <div className="w-full min-w-0">
      <title>Organizations · Admin · Evalune</title>
      <PageHeader
        eyebrow="Directory"
        title="Organizations"
        description={firstLoad ? 'Loading organizations…' : `${countLabel} on the platform.`}
      />
      {error && <AdminLoadError message={error} />}

      <AdminTableFrame label="Organizations" toolbar={toolbar} footer={footer}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr>
              <th scope="col" className={ADMIN_TH}>Organization</th>
              <th scope="col" className={ADMIN_TH}>Owner</th>
              <th scope="col" className={`${ADMIN_TH} text-right`}>Members</th>
              <th scope="col" className={`${ADMIN_TH} text-right`}>Exams</th>
              <th scope="col" className={ADMIN_TH}>Created</th>
              <th scope="col" className={ADMIN_TH}>Status</th>
            </tr>
          </thead>
          <tbody>
            {firstLoad ? (
              Array.from({ length: 6 }, (_, row) => (
                <tr key={row}>
                  {Array.from({ length: 6 }, (_, cell) => (
                    <td key={cell} className={CELL}><div className="skeleton h-3.5 w-full max-w-32" /></td>
                  ))}
                </tr>
              ))
            ) : (
              organizations.map((item) => (
                <tr
                  key={item.id}
                  className="cursor-pointer transition-colors hover:bg-surface-2"
                  onClick={() => navigate(`/admin/organizations/${item.id}`)}
                >
                  <td className={CELL}>
                    <button
                      type="button"
                      onClick={(event) => { event.stopPropagation(); navigate(`/admin/organizations/${item.id}`) }}
                      className="text-left font-medium text-ink hover:underline"
                    >
                      {item.name}
                    </button>
                  </td>
                  <td className={CELL}>{item.owner}</td>
                  <td className={NUMBER_CELL}>{item.members}</td>
                  <td className={NUMBER_CELL}>{item.exams}</td>
                  <td className={CELL}>{item.created}</td>
                  <td className={CELL}><OrgStatusChip status={item.status} /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {!isLoading && !error && organizations.length === 0 && (
          <EmptyState
            art={filtered ? 'search' : 'page'}
            title={filtered ? 'No organizations match' : 'No organizations yet'}
            body={filtered ? 'Try another search or status.' : 'Organizations appear here when teachers create them.'}
          />
        )}
      </AdminTableFrame>
    </div>
  )
}
