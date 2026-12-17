import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Avatar, Button, Chip, Drawer, EmptyState, Icon, PageHeader } from '@evalune/ui'
import type { PlatformRole, UserStatus } from '@evalune/contracts'
import { LinkButton } from '@/components/LinkButton'
import { useToast, type ToastInput } from '@/components/toast/ToastProvider'
import {
  formatShortDate,
  getAdminUsersPage,
  type AdminUser,
  type AdminUserProvider,
  type AdminUsersPage,
  type AdminUserSortField,
  type AdminUserStatusFilter,
} from './api'
import {
  ADMIN_PAGE_SIZE,
  ADMIN_TH,
  AdminLoadError,
  AdminPagination,
  AdminSearch,
  AdminSelect,
  AdminTableFrame,
  SortableTh,
} from './AdminTable'

type SortDir = 'asc' | 'desc'

/** The list's filters, sort and page. They live in the address, so Back returns to the same view. */
interface UsersQuery {
  q: string
  role: PlatformRole | ''
  status: AdminUserStatusFilter | ''
  provider: AdminUserProvider | ''
  sort: AdminUserSortField
  dir: SortDir
  page: number
}

const ROLES: PlatformRole[] = ['admin', 'teacher', 'student']
const STATUSES: AdminUserStatusFilter[] = ['active', 'suspended', 'unverified']
const PROVIDERS: AdminUserProvider[] = ['email', 'google', 'forty_two']
const SORT_FIELDS: AdminUserSortField[] = ['createdAt', 'name', 'lastSeenAt']
const SORT_DIRS: SortDir[] = ['asc', 'desc']
const NEW_ACCOUNT_DAYS = 7
const COLUMN_COUNT = 8

const ROLE_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'student', label: 'Student' },
]
const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'unverified', label: 'Email not verified' },
]
const PROVIDER_OPTIONS = [
  { value: '', label: 'All providers' },
  { value: 'email', label: 'Email' },
  { value: 'google', label: 'Google' },
  { value: 'forty_two', label: '42' },
]

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | '' {
  return allowed.includes(value as T) ? (value as T) : ''
}

/** Dates start with the newest, names with A. */
function defaultDir(sort: AdminUserSortField): SortDir {
  return sort === 'name' ? 'asc' : 'desc'
}

function readQuery(params: URLSearchParams): UsersQuery {
  const sort = pick(params.get('sort'), SORT_FIELDS) || 'createdAt'
  const page = Number(params.get('page'))
  return {
    q: params.get('q')?.trim() ?? '',
    role: pick(params.get('role'), ROLES),
    status: pick(params.get('status'), STATUSES),
    provider: pick(params.get('provider'), PROVIDERS),
    sort,
    dir: pick(params.get('dir'), SORT_DIRS) || defaultDir(sort),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

/** Writes only what differs from the defaults, so the plain list keeps a clean address. */
function writeQuery(query: UsersQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  if (query.role) params.set('role', query.role)
  if (query.status) params.set('status', query.status)
  if (query.provider) params.set('provider', query.provider)
  if (query.sort !== 'createdAt') params.set('sort', query.sort)
  if (query.dir !== defaultDir(query.sort)) params.set('dir', query.dir)
  if (query.page > 1) params.set('page', String(query.page))
  return params
}

function useUsersQuery() {
  const [params, setParams] = useSearchParams()
  const query = readQuery(params)

  function update(changes: Partial<UsersQuery>) {
    // Any change other than the page starts again from page 1.
    const next = { ...query, page: 1, ...changes }
    setParams(writeQuery(next), { replace: true })
  }

  return { query, update }
}

/** Waits until typing stops before the search reaches the address and the API. */
function useSearchDraft(value: string, commit: (value: string) => void) {
  const [draft, setDraft] = useState(value)
  const committed = useRef(value)
  const commitRef = useRef(commit)
  commitRef.current = commit

  useEffect(() => {
    if (value === committed.current) return
    committed.current = value
    setDraft(value)
  }, [value])

  useEffect(() => {
    const next = draft.trim()
    if (next === committed.current) return
    const timer = setTimeout(() => {
      committed.current = next
      commitRef.current(next)
    }, 300)
    return () => clearTimeout(timer)
  }, [draft])

  return [draft, setDraft] as const
}

function useAdminUsers(query: UsersQuery, skip: boolean) {
  const [data, setData] = useState<AdminUsersPage | null>(null)
  const [isLoading, setIsLoading] = useState(!skip)
  const [error, setError] = useState<string | null>(null)
  const { q, role, status, provider, sort, dir, page } = query

  useEffect(() => {
    if (skip) return
    let cancelled = false
    setIsLoading(true)
    setError(null)
    getAdminUsersPage({
      page,
      pageSize: ADMIN_PAGE_SIZE,
      search: q || undefined,
      role: role || undefined,
      status: status || undefined,
      provider: provider || undefined,
      sortBy: sort,
      sortDir: dir,
    })
      .then((result) => { if (!cancelled) setData(result) })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load users.') })
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [skip, q, role, status, provider, sort, dir, page])

  return { data, isLoading, error }
}

/** Shows the toast another admin page left in the navigation state (for example after a deletion). */
function useToastFromNavigation() {
  const location = useLocation()
  const navigate = useNavigate()
  const { show } = useToast()
  const toast = (location.state as { toast?: ToastInput } | null)?.toast

  useEffect(() => {
    if (!toast) return
    show(toast)
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null })
  }, [toast, show, navigate, location.pathname, location.search])
}

export function AdminUsersList({ state }: { state?: 'loading' | 'empty' }) {
  const { query, update } = useUsersQuery()
  const [search, setSearch] = useSearchDraft(query.q, (q) => update({ q }))
  const { data, isLoading, error } = useAdminUsers(query, state !== undefined)
  const [openUserId, setOpenUserId] = useState<string | null>(null)
  useToastFromNavigation()

  const rows = state ? [] : data?.items ?? []
  const total = state ? 0 : data?.meta.total ?? 0
  const pageCount = data?.meta.pageCount ?? 1
  const showSkeleton = state === 'loading' || (!state && isLoading && !data)
  const filterCount = [query.q, query.role, query.status, query.provider].filter(Boolean).length
  const openUser = rows.find((user) => user.id === openUserId) ?? null
  const pageTooFar = data !== null && data.meta.total > 0 && query.page > data.meta.pageCount

  useEffect(() => {
    if (pageTooFar) update({ page: pageCount })
  })

  function sortBy(field: AdminUserSortField) {
    const dir = query.sort === field ? (query.dir === 'asc' ? 'desc' : 'asc') : defaultDir(field)
    update({ sort: field, dir })
  }

  function clearFilters() {
    setSearch('')
    update({ q: '', role: '', status: '', provider: '' })
  }

  const toolbar = (
    <>
      <AdminSearch label="Search name or email" value={search} onChange={setSearch} />
      <AdminSelect label="Role" value={query.role} options={ROLE_OPTIONS} onChange={(role) => update({ role: pick(role, ROLES) })} />
      <AdminSelect label="Status" value={query.status} options={STATUS_OPTIONS} onChange={(status) => update({ status: pick(status, STATUSES) })} />
      <AdminSelect label="Provider" value={query.provider} options={PROVIDER_OPTIONS} onChange={(provider) => update({ provider: pick(provider, PROVIDERS) })} />
      {filterCount > 0 && (
        <button type="button" onClick={clearFilters} className="rounded-lg px-3 py-2 text-[13px] font-medium text-ever transition-colors hover:bg-ever-50">
          Clear {filterCount} {filterCount === 1 ? 'filter' : 'filters'}
        </button>
      )}
    </>
  )

  const footer = (
    <AdminPagination
      page={query.page}
      pageCount={pageCount}
      busy={isLoading}
      onPage={(page) => update({ page })}
      summary={paginationSummary(showSkeleton, total, query.page, pageCount)}
    />
  )

  return (
    <div className="w-full min-w-0">
      <title>Users · Admin · Evalune</title>
      <PageHeader eyebrow="Directory" title="Users" description={headerSummary(showSkeleton, total)} />
      {error && <AdminLoadError message={error} />}

      <AdminTableFrame label="Users" toolbar={toolbar} footer={footer}>
        <table className={`w-full border-collapse text-left transition-opacity ${isLoading && data ? 'opacity-60' : ''}`} aria-busy={isLoading}>
          <thead>
            <tr>
              <SortableTh field="name" label="User" sortBy={query.sort} sortDir={query.dir} onSort={sortBy} />
              <th scope="col" className={ADMIN_TH}>Role</th>
              <th scope="col" className={ADMIN_TH}>Organizations</th>
              <th scope="col" className={ADMIN_TH}>Provider</th>
              <SortableTh field="createdAt" label="Joined" sortBy={query.sort} sortDir={query.dir} onSort={sortBy} />
              <SortableTh field="lastSeenAt" label="Last active" sortBy={query.sort} sortDir={query.dir} onSort={sortBy} />
              <th scope="col" className={ADMIN_TH}>Status</th>
              <th scope="col" className="sticky top-0 z-10 h-10 border-b border-line bg-surface-2 pr-3"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {showSkeleton && <SkeletonRows />}
            {!showSkeleton && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMN_COUNT}>
                  <UsersEmpty filtered={filterCount > 0} onClear={clearFilters} />
                </td>
              </tr>
            )}
            {!showSkeleton && rows.map((user) => (
              <UserRow key={user.id} user={user} onOpen={() => setOpenUserId(user.id)} />
            ))}
          </tbody>
        </table>
      </AdminTableFrame>

      <UserQuickView user={openUser} onClose={() => setOpenUserId(null)} />
    </div>
  )
}

function headerSummary(loading: boolean, total: number): string {
  if (loading) return 'Loading accounts across all organizations…'
  return `${total.toLocaleString()} ${total === 1 ? 'account' : 'accounts'} across all organizations.`
}

function paginationSummary(loading: boolean, total: number, page: number, pageCount: number): string {
  if (loading) return 'Loading users…'
  if (total === 0) return '0 users'
  return `Page ${page} of ${pageCount} · ${total.toLocaleString()} ${total === 1 ? 'user' : 'users'}`
}

const CELL = 'h-14 whitespace-nowrap border-b border-line px-4 text-[14px] text-ink-2'

function UserRow({ user, onOpen }: { user: AdminUser; onOpen: () => void }) {
  return (
    <tr onClick={onOpen} className="cursor-pointer transition-colors hover:bg-surface-2">
      <td className={CELL}>
        <span className="flex items-center gap-3">
          <Avatar name={user.name} src={user.avatarUrl} size={32} />
          <span className="min-w-0 leading-tight">
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); onOpen() }}
              className="block text-left font-medium leading-5 text-ink hover:underline"
            >
              {user.name}
            </button>
            <span className="block text-[13px] leading-[18px] text-muted">{user.email}</span>
          </span>
        </span>
      </td>
      <td className={CELL}>{roleLabel(user.role)}</td>
      <td className={`${CELL} max-w-52 truncate`} title={user.orgs}>{user.orgs}</td>
      <td className={CELL}>{user.provider}</td>
      <td className={CELL}><JoinedDate createdAt={user.createdAt} /></td>
      <td className={CELL}>{user.lastSeenAt}</td>
      <td className={CELL}><StatusChip status={user.status} emailVerified={user.emailVerified} /></td>
      <td className="h-14 border-b border-line pr-3 text-muted"><Icon name="chevronR" size={16} /></td>
    </tr>
  )
}

function SkeletonRows() {
  return Array.from({ length: 8 }, (_, row) => (
    <tr key={row}>
      {Array.from({ length: COLUMN_COUNT }, (_, cell) => (
        <td key={cell} className={CELL}><div className="skeleton h-3.5 w-full max-w-32" /></td>
      ))}
    </tr>
  ))
}

function UsersEmpty({ filtered, onClear }: { filtered: boolean; onClear: () => void }) {
  if (!filtered) {
    return <EmptyState art="page" title="No accounts yet" body="Accounts appear here as soon as people sign up." />
  }
  return (
    <EmptyState
      art="search"
      title="No users match these filters"
      body="Clear the filters or search for a different name or email."
      action={<Button variant="secondary" onClick={onClear}>Clear filters</Button>}
    />
  )
}

/** Accounts created in the last week get a "New" mark. */
export function isNewAccount(createdAt: string | undefined): boolean {
  if (!createdAt) return false
  const age = Date.now() - new Date(createdAt).getTime()
  return age >= 0 && age < NEW_ACCOUNT_DAYS * 24 * 60 * 60 * 1000
}

function JoinedDate({ createdAt }: { createdAt?: string }) {
  if (!createdAt) return <>—</>
  return (
    <span className="inline-flex items-center gap-2">
      <time dateTime={createdAt}>{formatShortDate(createdAt)}</time>
      {isNewAccount(createdAt) && <Chip tone="brand">New</Chip>}
    </span>
  )
}

export function roleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase()
}

/** Status = icon + text + colour, never colour alone. An unverified email shows before "Active". */
export function StatusChip({ status, emailVerified = true }: { status: UserStatus | string; emailVerified?: boolean }) {
  const normalized = status.toLowerCase()
  if (normalized === 'suspended') return <Chip tone="error" icon="lock">Suspended</Chip>
  if (!emailVerified) return <Chip tone="warning" icon="clock">Unverified</Chip>
  if (normalized === 'active') return <Chip tone="success" icon="check">Active</Chip>
  return <Chip tone="warning" icon="clock">{roleLabel(status)}</Chip>
}

function UserQuickView({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const details: [string, ReactNode][] = user ? [
    ['Role', roleLabel(user.role)],
    ['Status', <StatusChip status={user.status} emailVerified={user.emailVerified} />],
    ['Provider', user.provider],
    ['Joined', <JoinedDate createdAt={user.createdAt} />],
    ['Last active', user.lastSeenAt],
    ['Organizations', user.orgs],
  ] : []

  return (
    <Drawer
      open={user !== null}
      onClose={onClose}
      title={user?.name ?? ''}
      description={user?.email}
      footer={user && (
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={onClose}>Close</Button>
          <LinkButton to={`/admin/users/${user.id}`} variant="primary" className="flex-1">Open full profile</LinkButton>
        </div>
      )}
    >
      {user && (
        <>
          <Avatar name={user.name} src={user.avatarUrl} size={56} />
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 text-[14px]">
            {details.map(([label, value]) => (
              <div key={label} className={label === 'Organizations' ? 'col-span-2' : undefined}>
                <dt className="text-[13px] text-muted">{label}</dt>
                <dd className="mt-1 font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Drawer>
  )
}

export function AdminUsersListLoading() {
  return <AdminUsersList state="loading" />
}

export function AdminUsersListEmpty() {
  return <AdminUsersList state="empty" />
}
