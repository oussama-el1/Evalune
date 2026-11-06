import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyArt, Icon } from '../../foundations'

// ─── Types ────────────────────────────────────────────────────────────────────
interface User {
  id: string
  name: string
  email: string
  role: 'Admin' | 'Teacher' | 'Student'
  orgs: string
  provider: 'Email' | 'Google' | '42'
  last: string
  status: 'Active' | 'Suspended' | 'Pending verification'
}

interface ToastMessage {
  id: number
  tone: 'success' | 'warning' | 'info'
  title: string
  body?: string
}

// ─── Mock data (matches openapi.yaml schema & sample.ts) ─────────────────────
const users: User[] = [
  { id: 'u1', name: 'Dr. Amara Okafor', email: 'a.okafor@northfield.edu', role: 'Teacher', orgs: 'Northfield University', provider: 'Google', last: '2 min ago', status: 'Active' },
  { id: 'u2', name: 'Jonas Lindqvist', email: 'j.lindqvist@northfield.edu', role: 'Teacher', orgs: 'Northfield University', provider: 'Email', last: '1 h ago', status: 'Active' },
  { id: 'u3', name: 'Léa Moreau', email: 'lea.moreau@student.northfield.edu', role: 'Student', orgs: '—', provider: '42', last: '4 s ago', status: 'Active' },
  { id: 'u4', name: 'Marta Ferreira', email: 'm.ferreira@lisbon-polytechnic.pt', role: 'Teacher', orgs: 'Lisbon Polytechnic, Northfield University', provider: 'Google', last: 'Yesterday', status: 'Active' },
  { id: 'u5', name: 'Tomás Rivera', email: 't.rivera@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Email', last: '12 s ago', status: 'Active' },
  { id: 'u6', name: 'Priya Raman', email: 'priya.raman@evalune.com', role: 'Admin', orgs: '—', provider: 'Email', last: 'Now', status: 'Active' },
  { id: 'u7', name: 'Henrik Bauer', email: 'h.bauer@rheinschule.de', role: 'Teacher', orgs: 'Rheinschule Köln', provider: '42', last: '9 days ago', status: 'Suspended' },
  { id: 'u8', name: 'Kwame Mensah', email: 'k.mensah@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Google', last: '48 s ago', status: 'Active' },
  { id: 'u9', name: 'Aiko Tanaka', email: 'aiko.t@kyoto-ia.jp', role: 'Teacher', orgs: 'Kyoto Institute of Arts', provider: 'Email', last: '3 days ago', status: 'Pending verification' },
  { id: 'u10', name: 'Hana Sato', email: 'hana.sato@student.northfield.edu', role: 'Student', orgs: '—', provider: '42', last: '6 min ago', status: 'Active' },
  { id: 'u11', name: 'Rafael Domínguez', email: 'r.dominguez@unimad.es', role: 'Teacher', orgs: 'Universidad de Madrid Norte', provider: 'Google', last: '5 h ago', status: 'Active' },
  { id: 'u12', name: 'Ingrid Halvorsen', email: 'ingrid.h@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Email', last: '2 s ago', status: 'Active' },
  { id: 'u13', name: 'Sofia Andersson', email: 'sofia.andersson@stockholm.edu', role: 'Teacher', orgs: 'Stockholm University', provider: 'Google', last: '15 min ago', status: 'Active' },
  { id: 'u14', name: 'Adam Benali', email: 'adam.benali@student.northfield.edu', role: 'Student', orgs: '—', provider: '42', last: '30 s ago', status: 'Active' },
  { id: 'u15', name: 'Emily Carter', email: 'e.carter@oxford-institute.uk', role: 'Teacher', orgs: 'Oxford Institute', provider: 'Email', last: '2 days ago', status: 'Active' },
  { id: 'u16', name: 'Youssef El Amrani', email: 'y.elamrani@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Google', last: '8 min ago', status: 'Active' },
  { id: 'u17', name: 'Lucas Schneider', email: 'lucas.schneider@berlin-tech.de', role: 'Teacher', orgs: 'Berlin Technical Institute', provider: '42', last: '12 days ago', status: 'Suspended' },
  { id: 'u18', name: 'Mei Chen', email: 'mei.chen@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Email', last: '1 min ago', status: 'Active' },
  { id: 'u19', name: 'Oliver Williams', email: 'oliver.w@evalune.com', role: 'Admin', orgs: '—', provider: 'Google', last: 'Now', status: 'Active' },
  { id: 'u20', name: 'Nadia Rahmani', email: 'nadia.rahmani@casablanca.edu.ma', role: 'Teacher', orgs: 'Casablanca University', provider: 'Email', last: 'Yesterday', status: 'Pending verification' },
  { id: 'u21', name: 'Ethan Brooks', email: 'ethan.brooks@student.northfield.edu', role: 'Student', orgs: '—', provider: '42', last: '5 s ago', status: 'Active' },
  { id: 'u22', name: 'Isabella Rossi', email: 'i.rossi@milano-academy.it', role: 'Teacher', orgs: 'Milano Academy', provider: 'Google', last: '4 h ago', status: 'Active' },
  { id: 'u23', name: 'Omar Haddad', email: 'omar.haddad@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Email', last: '3 min ago', status: 'Suspended' },
  { id: 'u24', name: 'Chloe Martin', email: 'chloe.martin@paris-campus.fr', role: 'Teacher', orgs: 'Paris Campus', provider: 'Google', last: '6 days ago', status: 'Active' },
  { id: 'u25', name: 'Daniel Kim', email: 'daniel.kim@student.northfield.edu', role: 'Student', orgs: '—', provider: '42', last: '45 s ago', status: 'Pending verification' },
  { id: 'u26', name: 'Fatima Zahra', email: 'fatima.zahra@evalune.com', role: 'Admin', orgs: '—', provider: 'Email', last: '20 min ago', status: 'Active' },
  { id: 'u27', name: 'Noah Fischer', email: 'noah.fischer@munich.edu', role: 'Teacher', orgs: 'Munich University', provider: '42', last: '1 day ago', status: 'Suspended' },
  { id: 'u28', name: 'Aya Nakamura', email: 'aya.nakamura@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Google', last: '10 s ago', status: 'Active' },
]

const PER_PAGE = 8

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Avatar: Displays user initials with brand-consistent background */
function Avatar({ name, size = 22 }: { name: string; size?: number })
{
    let fullName : string | Array<string> = name.includes(' ') ? name.split(' ') : name;
    let first , last;
    if (fullName instanceof Array)
        {
          first = fullName[0].charAt(0);
          last = fullName[1].charAt(0);
          fullName = first + last;
        }
        else
          fullName = fullName.charAt(0);

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--evergreen-100)] font-medium text-[var(--evergreen)]"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {
        fullName
      }
    </span>
  )
}

/**
 * StatusChip: Follows core design guideline: "Status = icon + text + colour, never colour alone"
 */
export function StatusChip({ status }: { status: User['status'] }) {
  const config = {
    Active: {
      bg: 'bg-[var(--leaf-100)]',
      text: 'text-[var(--leaf)]',
      iconName: 'check' as const,
    },
    Suspended: {
      bg: 'bg-[var(--oxide-100)]',
      text: 'text-[var(--oxide)]',
      iconName: 'lock' as const,
    },
    'Pending verification': {
      bg: 'bg-[var(--signal-100)]',
      text: 'text-[var(--signal-ink)]',
      iconName: 'clock' as const,
    },
  };
  const input = config[status];

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${input.bg} ${input.text}`}>
      <Icon name={input.iconName} size={12} />
      {status}
    </span>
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
})
{
  const ref = useRef<HTMLInputElement>(null)

  // useEffect(() => { // run after the render has been commited
  //   if (ref.current) {
  //     ref.current.indeterminate = !!indeterminate
  //   }
  // }, [indeterminate])

  return (
    <input
      ref={(content) => { // React run  the ref after commiting
        if (content)
            content.indeterminate = !!indeterminate; // send the flag to the browser
      }}
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 rounded border-[var(--line-strong)] text-[var(--evergreen)] accent-[var(--evergreen)] focus:ring-[var(--ring)]"
    />
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function AdminUsersList({ state }: { state?: 'loading' | 'empty' }) {
  // Filter states
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('All roles')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [providerFilter, setProviderFilter] = useState('All providers')

  // Table states
  const [sort, setSort] = useState<{ key: 'name' | 'last'; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' })
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)

  // Drawer & feedback states
  const [drawerId, setDrawerId] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)


  // Derived filtered rows
  const filtered = useMemo(() => {
    if (state === 'empty') return []
    return users
      .filter(
        (u) =>
          (roleFilter === 'All roles' || u.role === roleFilter) &&
          (statusFilter === 'All statuses' || u.status === statusFilter) &&
          (providerFilter === 'All providers' || u.provider === providerFilter) &&
          `${u.name} ${u.email}`.toLowerCase().includes(query.toLowerCase()),
      )
      .sort((a, b) => {
        const diff = a[sort.key].localeCompare(b[sort.key])
        return sort.dir === 'asc' ? diff : -diff
      })
  }, [query, roleFilter, statusFilter, providerFilter, sort, state])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const rows = state === 'empty' ? [] : filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const drawerUser = users.find((u) => u.id === drawerId) ?? null

  const activeFilterCount =
    [roleFilter, statusFilter, providerFilter].filter((v) => !v.startsWith('All')).length +
    (query ? 1 : 0)

  // Auto-dismiss toasts
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast])

  function showToast(tone: 'success' | 'warning' | 'info', title: string, body?: string)
  {
    setToast({ id: Date.now(), tone, title, body })
  }

  function toggleSort(key: 'name' | 'last') {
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

  return (
    <main className="min-h-screen bg-[var(--canvas)] p-8 font-[var(--font-sans)]">
      {/* ── Page Header ──────────────────────────────────────────────────── */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Directory
          </p>
          <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
            Users
          </h1>
          <p className="mt-1.5 text-[14px] text-[var(--muted)]">
            18,204 accounts across all organizations.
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

      {/* ── Users Panel ──────────────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] shadow-sm">
        {/* ── Toolbar ──────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
          {/* Search box with Icon */}
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[var(--muted)]">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Search name or email"
              className="h-10 w-72 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-[14px] outline-none placeholder:text-[var(--muted)] focus:border-[var(--evergreen)] focus:ring-1 focus:ring-[var(--evergreen)]"
            />
          </div>

          {/* Filter Dropdowns */}
          <div className='relative inline-flex'>
          <select
            aria-label="Role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value)
              setPage(1)
            }}
            className="appearance-none h-10 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-8 text-[14px] outline-none focus:border-[var(--evergreen)]"
          >
            <option>All roles</option>
            <option>Admin</option>
            <option>Teacher</option>
            <option>Student</option>
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]">
          <Icon name="chevronD" size={14} />
          </span>
          </div>

          <div className='relative inline-flex'>
          <select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="appearance-none h-10 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-8 text-[14px] outline-none focus:border-[var(--evergreen)]"
          >
            <option>All statuses</option>
            <option>Active</option>
            <option>Suspended</option>
            <option>Pending verification</option>
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]">
          <Icon name="chevronD" size={14} />
          </span>
          </div>

          <div className='relative inline-flex'>
          <select
            aria-label="Provider"
            value={providerFilter}
            onChange={(e) => {
              setProviderFilter(e.target.value)
              setPage(1)
            }}
            className="appearance-none h-10 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-8 text-[14px] outline-none focus:border-[var(--evergreen)]"
          >
            <option>All providers</option>
            <option>Email</option>
            <option>Google</option>
            <option>42</option>
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]">
          <Icon name="chevronD" size={14} />
          </span>
          </div>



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
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full text-left text-[14px]">
            <thead className="sticky top-0 z-10 border-b border-[var(--line)] bg-[var(--surface-2)] text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] whitespace-nowrap">
              <tr>
                {/* Checkbox All column with Indeterminate dash */}
                <th className="w-10 px-4 py-3">
                  <IndeterminateCheckbox
                    checked={rows.length > 0 && selected.length === rows.length}
                    indeterminate={selected.length > 0 && selected.length < rows.length}
                    onChange={toggleAll}
                  />
                </th>

                {/* User Column (Sortable) */}
                <th className="px-4 py-3">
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
                      <Icon name="chevronD" size={12} className="opacity-30" />
                    )}
                  </button>
                </th>

                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Organizations</th>
                <th className="px-4 py-3">Provider</th>

                {/* Last Active Column (Sortable) */}
                <th className="px-4 py-3">
                  <button
                    onClick={() => toggleSort('last')}
                    className="inline-flex items-center gap-1 hover:text-[var(--graphite)]"
                  >
                    <span>Last active</span>
                    {sort.key === 'last' ? (
                      <Icon
                        name={sort.dir === 'asc' ? 'chevronU' : 'chevronD'}
                        size={12}
                        className="text-[var(--graphite)]"
                      />
                    ) : (
                      <Icon name="chevronD" size={12} className="opacity-30" />
                    )}
                  </button>
                </th>

                <th className="px-4 py-3">Status</th>
                <th className="w-10 px-4 py-3" />
              </tr>
            </thead>

            <tbody className="divide-y divide-[var(--line)]">
              {/* ── State 1: Skeleton Loading ─────────────────────────── */}
              {state === 'loading' ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td key={j} className="px-4 py-3.5">
                        <div className="skeleton h-3.5 w-full max-w-28" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                /* ── State 2: Empty State with Vector Art ─────────────── */
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <div className="mx-auto flex w-fit justify-center">
                      <EmptyArt variant="search" />
                    </div>
                    <p className="mt-4 text-[17px] font-semibold text-[var(--graphite)]">
                      No users match these filters
                    </p>
                    <p className="mt-1 text-[14px] text-[var(--muted)]">
                      Clear filters or search by a different name or email.
                    </p>
                    <button
                      onClick={clearFilters}
                      className="mt-5 rounded-[var(--radius)] bg-[var(--graphite)] px-4 py-2 text-[14px] font-medium text-white transition-opacity hover:opacity-90"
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
                    <td className="px-4 py-3">
                      <span onClick={(e) => e.stopPropagation()}>
                        <IndeterminateCheckbox
                          checked={selected.includes(r.id)}
                          onChange={() => toggleRow(r.id)}
                        />
                      </span>
                    </td>

                    {/* User Identity */}
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3">
                        <Avatar name={r.name} size={28} />
                        <span>
                          <span className="block font-medium text-[var(--graphite)]">
                            {r.name}
                          </span>
                          <span className="block text-[13px] text-[var(--muted)]">
                            {r.email}
                          </span>
                        </span>
                      </span>
                    </td>

                    <td className="px-4 py-3">{r.role}</td>
                    <td className="max-w-48 truncate px-4 py-3">{r.orgs}</td>
                    <td className="px-4 py-3">{r.provider}</td>
                    <td className="px-4 py-3 text-[var(--muted)]">{r.last}</td>

                    {/* Status Badge */}
                    <td className="px-4 py-3">
                      <StatusChip status={r.status} />
                    </td>

                    {/* Row Chevron */}
                    <td className="px-4 py-3 text-[var(--muted)]">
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
            {filtered.length === 0
              ? '0 users'
              : `Page ${page} of ${totalPages} · ${filtered.length} users`}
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

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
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
            ))}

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
                  ['Last active', drawerUser.last],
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
                  showToast(
                    'info',
                    `Viewing profile: ${drawerUser.name}`,
                    'AdminUserDetail page route: /admin/users/' + drawerUser.id,
                  )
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
