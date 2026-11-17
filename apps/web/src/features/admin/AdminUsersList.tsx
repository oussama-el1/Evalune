import { useEffect, useState } from 'react'
import { Chip } from '@evalune/ui'
import { EmptyArt, Icon } from '../../foundations'
import {
  type AdminUser as User,
  AdminUsersPage,
  getAdminUsersPage,
} from './api'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Avatar } from '@/components/Avatar'
import { getVisiblePages } from '@evalune/contracts'


interface ToastMessage {
  id: number
  tone: 'success' | 'warning' | 'info'
  title: string
  body?: string
}
const PER_PAGE = 8


// StatusChip: Follows core design guideline: "Status = icon + text + colour, never colour alone"

export function StatusChip({ status }: { status: User['status'] }) {
  const normalized = status.toLowerCase()
  const config =
    normalized === 'active'
      ? { tone: 'success' as const, iconName: 'check' as const }
      : normalized === 'suspended'
        ? { tone: 'error' as const, iconName: 'lock' as const }
        : { tone: 'warning' as const, iconName: 'clock' as const }

  return (
    <Chip tone={config.tone} icon={config.iconName}>
      {status}
    </Chip>
  )
}

/** Checkbox supporting HTML indeterminate dash state */
function IndeterminateCheckbox({
  checked,
  indeterminate,
  onChange,
}: {
  checked: boolean
  indeterminate?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="inline-flex items-center gap-2.5 text-[14px] cursor-pointer select-none">
      <span className="relative inline-flex">
        <input
          ref={(content) => {
            // React runs the ref after committing
            if (content) content.indeterminate = !!indeterminate
          }}
          type="checkbox"
          checked={checked}
          aria-label="Select"
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={`h-[18px] w-[18px] rounded-[4px] border transition-colors duration-150 flex items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--evergreen)] peer-focus-visible:ring-offset-2 ${
            checked || indeterminate
              ? 'bg-[var(--evergreen)] border-[var(--evergreen)] text-white'
              : 'border-[var(--line-strong)] bg-[var(--surface)]'
          }`}
        >
          {checked && (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path
                d="M2.5 6.2L5 8.5l4.5-5"
                stroke="currentColor"
                strokeWidth="1.75"
                fill="none"
                strokeLinecap="square"
              />
            </svg>
          )}
          {!checked && indeterminate && <span className="h-0.5 w-2 bg-white" />}
        </span>
      </span>
    </label>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function AdminUsersList({ state }: { state?: 'loading' | 'empty' }) {
  // Filter states
  const [urlParams] = useSearchParams()
  const q = urlParams.get('q') || ''
  const [query, setQuery] = useState(q)
  const [roleFilter, setRoleFilter] = useState('All roles')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [providerFilter, setProviderFilter] = useState('All providers')
  const [users , setUsers] = useState<User[] | []>([])

  // Table states
  const [sort, setSort] = useState<{ key: 'name' | 'lastSeenAt' , dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' })
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)

  // Drawer & feedback states
  const [drawerId, setDrawerId] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

   const [meta, setMeta] = useState<AdminUsersPage['meta']>({
    page: 1,
    pageSize: PER_PAGE,
    total: 0,
    pageCount: 1,
  })
  // 300ms debounce on search input to prevent firing requests on every keystroke
  const [debouncedQuery, setDebouncedQuery] = useState('')

  const navigate = useNavigate();
  const location = useLocation()

  useEffect(() =>
  {
    if (location.state?.toast)
    {
      setToast(location.state.toast);
       window.history.replaceState({}, document.title) // Clear so it doesn't re-trigger on refresh without it Every single time you press F5, the toast pops up over and over like a ghost!
    }
  }, [location.state])

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(query), 300)
    return () => clearTimeout(handler);
  }, [query])


  useEffect(() =>
  {
      let cancelled = false;

      async function FetchUsers()
      {
        try
        {
          setIsLoading(true);
          setError(null);
          const data = await getAdminUsersPage(
            {
              page,
              pageSize : PER_PAGE,
              search : debouncedQuery.trim() || undefined ,
              role : roleFilter ,
              status : statusFilter,
              provider : providerFilter,
              sortBy : sort.key,
              sortDir : sort.dir,
            }
          )
          if (cancelled) return;
          if (!data)
          {
              return;
          }
          setUsers(data.items);
          setMeta(data.meta)
        }
        catch (err)
        {
          if (!cancelled)
          {
            setError(err instanceof Error ? err.message : 'Unable to load users.');
          }
        }
        finally
        {
          if (!cancelled)
          {
            setIsLoading(false);
          }
        }
      }
        FetchUsers();

      return () => {
        cancelled = true;
      };
  },  [page, debouncedQuery, roleFilter , statusFilter , providerFilter , sort])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast])




  const totalPages = Math.max(1, Math.ceil(meta.total / PER_PAGE))

  const rows = state === 'empty' ? [] : users
  const drawerUser = users.find((u) => u.id === drawerId) ?? null

  const activeFilterCount =
    [roleFilter, statusFilter, providerFilter].filter((v) => !v.startsWith('All')).length + (query ? 1 : 0)

  function showToast(tone: 'success' | 'warning' | 'info', title: string, body?: string)
  {
    setToast({ id: Date.now(), tone, title, body })
  }

  function toggleSort(key: 'name' | 'lastSeenAt') {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    )
  }

  function toggleRow(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function toggleAll() {
    if (state === 'loading' || isLoading) return
    setSelected((prev) =>
      prev.length === rows.length ? [] : rows.map((r) => r.id),
    )
  }

  function clearFilters() {
    setQuery('')
    setRoleFilter('All roles')
    setStatusFilter('All statuses')
    setProviderFilter('All providers')
    setPage(1)
  }

  const showLoading = state === 'loading' || (state !== 'empty' && isLoading)
  const totalUsersCount = state === 'empty' ? 0 : meta.total

  return (
    <main className="w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-7 font-[var(--font-sans)]">

      {/* ── Page Header ──────────────────────────────────────────────────── */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 text-[13px] leading-[18px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Directory
          </p>
          <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
            Users
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] leading-[23px] text-[var(--muted)]">
            {showLoading && totalUsersCount === 0
              ? 'Loading accounts across all organizations...'
              : `${totalUsersCount.toLocaleString()} ${totalUsersCount === 1 ? 'account' : 'accounts'} across all organizations.`}
          </p>
        </div>

        <button
          onClick={() =>
            showToast(
              'success',
              'Export ready',
              `users-${new Date().toISOString().split('T')[0]}.csv`,
            )
          }
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--graphite)] whitespace-nowrap transition-[background,border,color] duration-150 ease-out hover:bg-[var(--surface-2)] hover:border-[var(--ink-2)]/40"
        >
          <Icon name="download" size={18} />
          Export CSV
        </button>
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

      {/* ── Users Panel ──────────────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-[10px] border border-[var(--line)] bg-[var(--surface)]">
        {/* ── Toolbar ──────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
          {/* Search box with Icon */}
          <span className="relative inline-flex w-full sm:w-72">
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
            <input
              type="search"
              aria-label="Search name or email"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Search name or email"
              className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-[var(--graphite)] transition-colors duration-150 placeholder:text-[var(--muted)]/80 focus:outline-none focus:border-[var(--evergreen)] focus:ring-2 focus:ring-[var(--evergreen)]/15"
            />
          </span>

          {/* Filter Dropdowns */}
          <span className="relative inline-flex">
            <select
              aria-label="Role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value)
                setPage(1)
              }}
              className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-9 text-[14px] text-[var(--graphite)] transition-colors duration-150 focus:outline-none focus:border-[var(--evergreen)] focus:ring-2 focus:ring-[var(--evergreen)]/15"
            >
              <option>All roles</option>
              <option>Admin</option>
              <option>Teacher</option>
              <option>Student</option>
            </select>
            <Icon
              name="chevronD"
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
          </span>

          <span className="relative inline-flex">
            <select
              aria-label="Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-9 text-[14px] text-[var(--graphite)] transition-colors duration-150 focus:outline-none focus:border-[var(--evergreen)] focus:ring-2 focus:ring-[var(--evergreen)]/15"
            >
              <option>All statuses</option>
              <option>Active</option>
              <option>Suspended</option>
              <option>Pending verification</option>
            </select>
            <Icon
              name="chevronD"
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
          </span>

          <span className="relative inline-flex">
            <select
              aria-label="Provider"
              value={providerFilter}
              onChange={(e) => {
                setProviderFilter(e.target.value)
                setPage(1)
              }}
              className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-9 text-[14px] text-[var(--graphite)] transition-colors duration-150 focus:outline-none focus:border-[var(--evergreen)] focus:ring-2 focus:ring-[var(--evergreen)]/15"
            >
              <option>All providers</option>
              <option>Email</option>
              <option>Google</option>
              <option>42</option>
            </select>
            <Icon
              name="chevronD"
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
          </span>



          {/* Clear Filters (shown when filters are active) */}
          {activeFilterCount > 0 && (
            <button
              onClick={clearFilters}
              className="rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--evergreen)] transition-colors hover:bg-[var(--evergreen-50)]"
            >
              Clear {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''}
            </button>
          )}

          {/* Bulk Selection Bar */}
          {selected.length > 0 && (
            <div className="ml-auto flex items-center gap-2 text-[13px]">
              <span className="font-medium tnum">{selected.length} selected</span>
              <button
                onClick={() => {
                  showToast('success', `${selected.length} users exported`)
                  setSelected([])
                }}
                className="rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--graphite)] hover:bg-[var(--surface-2)]"
              >
                Export
              </button>
              <button
                onClick={() =>
                  showToast(
                    'warning',
                    'Suspension requires review',
                    'Open each user to suspend with a reason.',
                  )
                }
                className="rounded-lg bg-[var(--oxide)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
              >
                Suspend
              </button>
            </div>
          )}
        </div>

        {/* ── Data Table ───────────────────────────────────────────────── */}
        <div className="max-h-[560px] overflow-auto scroll-quiet">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                {/* Checkbox All column with Indeterminate dash */}
                <th scope="col" className="sticky top-0 z-10 h-10 w-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
                  <IndeterminateCheckbox
                    checked={!showLoading && rows.length > 0 && selected.length === rows.length}
                    indeterminate={!showLoading && selected.length > 0 && selected.length < rows.length}
                    onChange={toggleAll}
                  />
                </th>

                {/* User Column (Sortable) */}
                <th
                  scope="col"
                  aria-sort={sort.key === 'name' ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap"
                >
                  <button
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[var(--graphite)]"
                  >
                    <span>User</span>
                    {sort.key === 'name' ? (
                      <Icon
                        name={sort.dir === 'asc' ? 'chevronU' : 'chevronD'}
                        size={12}
                        className="text-[var(--graphite)]"
                      />
                    ) : (
                      <Icon name="chevronD" size={12} className="opacity-40" />
                    )}
                  </button>
                </th>

                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">Role</th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">Organizations</th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">Provider</th>

                {/* Last Active Column (Sortable) */}
                <th
                  scope="col"
                  aria-sort={sort.key === 'lastSeenAt' ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap"
                >
                  <button
                    onClick={() => toggleSort('lastSeenAt')}
                    className="inline-flex items-center gap-1 hover:text-[var(--graphite)]"
                  >
                    <span>Last active</span>
                    {sort.key === 'lastSeenAt' ? (
                      <Icon
                        name={sort.dir === 'asc' ? 'chevronU' : 'chevronD'}
                        size={12}
                        className="text-[var(--graphite)]"
                      />
                    ) : (
                      <Icon name="chevronD" size={12} className="opacity-40" />
                    )}
                  </button>
                </th>

                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">Status</th>
                <th scope="col" className="sticky top-0 z-10 h-10 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap" />
              </tr>
            </thead>

            <tbody>
              {/* ── State 1: Skeleton Loading ─────────────────────────── */}
              {showLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td
                        key={j}
                        className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap"
                      >
                        <div className="skeleton h-3.5 w-full max-w-32" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                /* ── State 2: Empty State with Vector Art ─────────────── */
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center">
                    <div className="mx-auto flex w-fit justify-center">
                      <EmptyArt variant="search" />
                    </div>
                    <p className="mt-4 text-[17px] leading-[25px] font-semibold text-[var(--graphite)]">
                      No users match these filters
                    </p>
                    <p className="mt-1 text-[14px] text-[var(--muted)]">
                      Clear filters or search by a different name or email.
                    </p>
                    <button
                      onClick={clearFilters}
                      className="mt-5 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] transition-colors hover:bg-[var(--surface-2)]"
                    >
                      Clear filters
                    </button>
                  </td>
                </tr>
              ) : (
                /* ── State 3: Populated Rows ──────────────────────────── */
                rows.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setDrawerId(r.id)}
                    className={`cursor-pointer transition-colors hover:bg-[var(--surface-2)] ${
                      selected.includes(r.id) ? 'bg-[var(--evergreen-50)]' : ''
                    }`}
                  >
                    {/* Row Checkbox */}
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                      <span onClick={(e) => e.stopPropagation()}>
                        <IndeterminateCheckbox
                          checked={selected.includes(r.id)}
                          onChange={() => toggleRow(r.id)}
                        />
                      </span>
                    </td>

                    {/* User Identity */}
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">
                      <span className="flex items-center gap-3">
                        <Avatar name={r.name} size={28} />
                        <span className="leading-tight">
                          <span className="block font-medium text-[var(--graphite)] leading-[20px]">
                            {r.name}
                          </span>
                          <span className="block text-[13px] leading-[18px] text-[var(--muted)]">
                            {r.email}
                          </span>
                        </span>
                      </span>
                    </td>

                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">{r.role}</td>
                    <td className="h-12 max-w-48 truncate border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">{r.orgs}</td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">{r.provider}</td>
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[14px] text-[var(--ink-2)] whitespace-nowrap">{r.lastSeenAt}</td>

                    {/* Status Badge */}
                    <td className="h-12 border-b border-[var(--line)] px-4 whitespace-nowrap">
                      <StatusChip status={r.status} />
                    </td>

                    {/* Row Chevron */}
                    <td className="h-12 border-b border-[var(--line)] px-4 text-[var(--muted)] whitespace-nowrap">
                      <Icon name="chevronR" size={16} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ── Pagination ───────────────────────────────────────────────── */}
         <nav
          aria-label="Pagination"
          className="flex h-12 items-center justify-between gap-3 border-t border-[var(--line)] px-4 text-[13px] text-[var(--muted)]"
        >
          <span className="tnum">
            {showLoading && totalUsersCount === 0
              ? 'Loading users...'
              : totalUsersCount === 0
                ? '0 users'
                : `Page ${page} of ${totalPages} · ${totalUsersCount} users`}
          </span>

          <div className="flex items-center gap-1">
            <button
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="chevronL" size={16} />
            </button>

            { getVisiblePages(page, meta.pageCount).map((p, idx) => {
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

      {/* ── Side Drawer ──────────────────────────────────────────────────── */}
      {drawerUser && (
        <div className="fixed inset-0 z-50 flex justify-end anim-fade">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/25"
            onClick={() => setDrawerId(null)}
          />

          {/* Drawer Panel */}
          <aside className="anim-slide relative h-full w-full max-w-md overflow-y-auto bg-[var(--surface)] p-6 shadow-xl">
            {/* Header */}
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-[22px] font-semibold text-[var(--graphite)]">
                  {drawerUser.name}
                </h2>
                <p className="mt-0.5 text-[14px] text-[var(--muted)]">
                  {drawerUser.email}
                </p>
              </div>
              <button
                onClick={() => setDrawerId(null)}
                className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--graphite)]"
              >
                <Icon name="x" size={18} />
              </button>
            </div>

            {/* Profile Summary Attributes */}
            <dl className="grid grid-cols-2 gap-4 text-[14px]">
              {(
                [
                  ['Role', drawerUser.role],
                  ['Provider', drawerUser.provider],
                  ['Status', drawerUser.status],
                  ['Last active', drawerUser.lastSeenAt],
                  ['Organizations', drawerUser.orgs],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[13px] text-[var(--muted)]">{label}</dt>
                  <dd className="mt-0.5 font-medium text-[var(--graphite)]">{value}</dd>
                </div>
              ))}
            </dl>

            {/* Actions */}
            <div className="mt-8 flex gap-3 border-t border-[var(--line)] pt-5">
              <button
                onClick={() => setDrawerId(null)}
                className="flex-1 rounded-[var(--radius)] border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--surface-2)]"
              >
                Close
              </button>
              <button
                onClick={() => {
                  showToast(// prob not working
                    'info',
                    `Viewing profile: ${drawerUser.name}`,
                    'AdminUserDetail page route: /admin/users/' + drawerUser.id,
                  );
                  navigate(`${drawerId}`)
                }}
                className="flex-1 rounded-[var(--radius)] bg-[var(--evergreen)] px-4 py-2 text-[14px] font-medium text-white transition-opacity hover:opacity-90"
              >
                Open full profile
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ── Toast Notification Announcement ─────────────────────────────── */}
      {toast && (
        <div className="w-[min(380px,calc(100vw-2rem))] flex items-start gap-3 anim-toast fixed bottom-6 right-6 z-50  rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 shadow-lg">
          <div className="mt-0.5">
            {toast.tone === 'success' && (
              <span className="text-[var(--leaf)]">
                <Icon name="check" size={18} />
              </span>
            )}
            {toast.tone === 'warning' && (
              <span className="text-[var(--signal-ink)]">
                <Icon name="alert" size={18} />
              </span>
            )}
            {toast.tone === 'info' && (
              <span className="text-[var(--ocean)]">
                <Icon name="info" size={18} />
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-semibold text-[var(--graphite)]">
              {toast.title}
            </p>
            {toast.body && (
              <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                {toast.body}
              </p>
            )}
          </div>
          <button
            onClick={() => setToast(null)}
            className="ml-2 text-[var(--muted)] hover:text-[var(--graphite)]"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
    </main>
  )
}

// ── Exported Variations for Stories & States ──────────────────────────────────
export function AdminUsersListLoading() {
  return <AdminUsersList state="loading" />
}

export function AdminUsersListEmpty() {
  return <AdminUsersList state="empty" />
}
