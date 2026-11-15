import { useEffect, useState } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router'
import { EvaluneLogo, EvaluneMark, Icon, type IconName } from '@/foundations'
import { Avatar } from '@/components/Avatar'
import {
  getAdminAuditEvents,
  getAdminDashboardStats,
  getAdminOrganizations,
  getAdminUsers,
  type AdminAuditEvent,
  type AdminDashboardStats,
  type AdminOrganization,
  type AdminUser,
} from '@/features/admin/api'
import { useSession } from '@/lib/session'

function parseLeadingCount(text?: string): number | undefined {
  if (!text) return undefined
  const match = text.match(/^\d+/)
  return match ? Number(match[0]) : undefined
}

interface NavItem {
  label: string
  to: string
  icon: IconName
  match?: string
  count?: number
  countLabel?: string
}

interface NavGroupProps {
  label: string
  items: NavItem[]
  compact: boolean
}

function AdminNavGroup({ label, items, compact }: NavGroupProps) {
  const location = useLocation()

  return (
    <div className="mt-5 first:mt-2">
      {compact ? (
        <div className="mx-auto mb-2 h-px w-6 bg-[var(--line)]" />
      ) : (
        <p className="mb-1.5 pl-4 pr-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
          {label}
        </p>
      )}
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active = item.match
            ? location.pathname.startsWith(item.match)
            : location.pathname === item.to

          return (
            <li key={item.to} className="relative group">
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                aria-label={compact ? item.label : undefined}
                title={
                  compact
                    ? `${item.label}${item.count !== undefined ? ` · ${item.count}` : ''}`
                    : undefined
                }
                className={`relative flex h-10 items-center gap-3 rounded-md text-[14px] transition-colors duration-150 ${
                  compact ? 'justify-center px-0' : 'pl-4 pr-2'
                } ${
                  active
                    ? 'bg-[var(--evergreen-50)] font-semibold text-[var(--evergreen)]'
                    : 'text-[var(--ink-2)] hover:bg-[var(--canvas)] hover:text-[var(--graphite)]'
                }`}
              >
                {/* 3px active edge indicator */}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-2 bottom-2 w-[3px] bg-[var(--evergreen)] transition-transform duration-200 origin-center ${
                    active ? 'scale-y-100' : 'scale-y-0'
                  }`}
                />
                <Icon
                  name={item.icon}
                  size={19}
                  className={active ? 'text-[var(--evergreen)]' : ''}
                />
                {!compact && <span className="flex-1 truncate">{item.label}</span>}
                {!compact && item.count !== undefined && (
                  <span
                    aria-label={item.countLabel}
                    className={`min-w-6 text-right font-mono text-[12px] tnum ${
                      item.icon === 'shield'
                        ? 'font-semibold text-[var(--oxide)]'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* Command search items in the TopBar backed by navigation routes, users, and organizations */
function CommandSearch({
  users,
  organizations,
}: {
  users: AdminUser[]
  organizations: AdminOrganization[]
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  const baseNavItems: ReadonlyArray<readonly [string, string, string?]> = [
    ['Dashboard', '/admin'],
    ['Users', '/admin/users'],
    ['Organizations', '/admin/organizations'],
    ['Audit activity', '/admin/audit'],
    ['Statistics', '/admin/statistics'],
    ['Exams', '/admin/exams'],
    ['Active sessions', '/admin/sessions'],
    ['Integrity', '/admin/integrity'],
    ['Settings', '/admin/settings'],
  ]

  const allSearchItems: ReadonlyArray<readonly [string, string, string?]> = [
    ...baseNavItems,
    ...users.map((u) => [u.name, `/admin/users/${u.id}`, u.email] as const),
    ...organizations.map((o) => [o.name, `/admin/organizations/${o.id}`, o.owner] as const),
  ]

  const trimmedQuery = query.trim().toLowerCase()
  const results = (
    trimmedQuery
      ? allSearchItems.filter(
          ([label, path, secondary]) =>
            label.toLowerCase().includes(trimmedQuery) ||
            path.toLowerCase().includes(trimmedQuery) ||
            (secondary ? secondary.toLowerCase().includes(trimmedQuery) : false),
        )
      : baseNavItems
  ).slice(0, 8)

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <>
      {/* Desktop search button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden md:inline-flex h-10 w-72 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 text-[14px] text-[var(--muted)] hover:border-[var(--line-strong)] transition-colors"
      >
        <Icon name="search" size={16} />
        <span>Search platform</span>
        <kbd className="ml-auto rounded border border-[var(--line)] px-1.5 font-mono text-[11px]">
          Ctrl K
        </kbd>
      </button>

      {/* Mobile compact search icon */}
      <button
        type="button"
        aria-label="Search"
        onClick={() => setOpen(true)}
        className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--ink-2)] hover:bg-[var(--canvas)]"
      >
        <Icon name="search" size={20} />
      </button>

      {/* Search Dialog */}
      {open && (
        <div className="fixed inset-0 z-[80] flex justify-center px-4 pt-[12vh]">
          <div
            className="absolute inset-0 bg-[var(--graphite)]/30 animate-fade-in"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Search"
            className="relative h-fit w-full max-w-xl rounded-xl border border-[var(--line)] bg-white shadow-xl"
          >
            <div className="border-b border-[var(--line)] p-3">
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type to search"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && results[0]) {
                    setOpen(false)
                    navigate(results[0][1])
                  }
                }}
                className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-white px-3 text-[14px] text-[var(--graphite)] outline-none focus:border-[var(--evergreen)]"
              />
            </div>
            <ul className="py-2">
              {results.length > 0 ? (
                results.map(([label, path]) => (
                  <li key={`${path}-${label}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        navigate(path)
                      }}
                      className="flex h-10 w-full items-center gap-3 px-4 text-[14px] text-[var(--graphite)] hover:bg-[var(--canvas)]"
                    >
                      <Icon name="chevronR" size={14} className="text-[var(--muted)]" />
                      <span className="truncate">{label}</span>
                      <span className="ml-auto font-mono text-[11px] text-[var(--muted)]">
                        {path}
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-4 py-6 text-center text-[14px] text-[var(--muted)]">
                  No matches for “{query}”.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}

/* Dynamic notifications bell in the TopBar driven by audit activity and org statuses */
function NotificationBell({
  auditEvents,
  attentionOrgs,
}: {
  auditEvents: AdminAuditEvent[]
  attentionOrgs: AdminOrganization[]
}) {
  const [open, setOpen] = useState(false)
  const [readIds, setReadIds] = useState<string[]>([])

  const rawNotices = [
    ...auditEvents.slice(0, 4).map((event) => ({
      id: `audit-${event.id}`,
      title: event.action,
      body: `${event.target} · ${event.detail}`,
      time: event.timestamp,
      to: `/admin/audit?q=${encodeURIComponent(event.target)}`,
    })),
    ...attentionOrgs.map((org) => ({
      id: `org-${org.id}`,
      title: org.status === 'Suspended' ? 'Organization suspended' : 'Organization pending',
      body: org.name,
      time: org.created,
      to: `/admin/organizations/${org.id}`,
    })),
  ]

  const notices = rawNotices.map((n) => ({
    ...n,
    unread: !readIds.includes(n.id),
  }))

  const navigate = useNavigate()
  const unreadCount = notices.filter((n) => n.unread).length

  useEffect(() => {
    if (!open) return
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [open])

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--ink-2)] hover:bg-[var(--canvas)]"
      >
        <Icon name="bell" size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--signal)] px-1 font-mono text-[11px] font-semibold text-[var(--graphite)] tnum">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-12 z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--line)] bg-white shadow-xl">
            <div className="flex h-12 items-center justify-between border-b border-[var(--line)] px-4">
              <p className="font-semibold text-[var(--graphite)]">Notifications</p>
              <button
                type="button"
                onClick={() =>
                  setReadIds((prev) =>
                    Array.from(new Set([...prev, ...rawNotices.map((n) => n.id)])),
                  )
                }
                className="text-[13px] font-medium text-[var(--evergreen)] hover:underline"
              >
                Mark all as read
              </button>
            </div>
            {notices.length === 0 ? (
              <p className="px-4 py-6 text-center text-[14px] text-[var(--muted)]">
                No notifications right now.
              </p>
            ) : (
              <ul className="max-h-[320px] overflow-y-auto divide-y divide-[var(--line)]/70">
                {notices.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setReadIds((prev) =>
                          prev.includes(n.id) ? prev : [...prev, n.id],
                        )
                        setOpen(false)
                        navigate(n.to)
                      }}
                      className="flex w-full gap-3 px-4 py-3 text-left hover:bg-[var(--canvas)]"
                    >
                      <Icon
                        name={n.unread ? 'alert' : 'info'}
                        size={16}
                        className={`mt-0.5 ${
                          n.unread ? 'text-[var(--oxide)]' : 'text-[var(--muted)]'
                        }`}
                      />
                      <span className="flex-1 min-w-0">
                        <span
                          className={`block text-[14px] ${
                            n.unread
                              ? 'font-semibold text-[var(--graphite)]'
                              : 'text-[var(--ink-2)]'
                          }`}
                        >
                          {n.title}
                        </span>
                        <span className="block truncate text-[13px] text-[var(--muted)]">
                          {n.body}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-[var(--muted)]">
                          {n.time}
                        </span>
                      </span>
                      {n.unread && (
                        <span
                          aria-label="Unread"
                          className="mt-1.5 h-2 w-2 rounded-full bg-[var(--evergreen)]"
                        />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export function AdminLayout() {
  const [compact, setCompact] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ev-compact') === '1'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [organizations, setOrganizations] = useState<AdminOrganization[]>([])
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [auditEvents, setAuditEvents] = useState<AdminAuditEvent[]>([])
  const [hasLoadedShellData, setHasLoadedShellData] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const { state, signOut } = useSession()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    setSignOutFailed(false)
    try {
      await signOut()
      setMobileOpen(false)
      setAccountMenuOpen(false)
      navigate('/signed-out', { replace: true })
    } catch {
      setSignOutFailed(true)
    } finally {
      setSigningOut(false)
    }
  }
  const toggleCompact = (next: boolean) => {
    try {
      localStorage.setItem('ev-compact', next ? '1' : '0')
    } catch {
      // Ignore storage errors in restricted environments
    }
    setCompact(next)
  }

  useEffect(() => {
    setMobileOpen(false)
    setAccountMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    let cancelled = false

    async function loadShellData() {
      try {
        const [usersData, orgsData, statsData, auditData] =
          await Promise.all([
            getAdminUsers(),
            getAdminOrganizations(),
            getAdminDashboardStats('30 days'),
            getAdminAuditEvents(),
          ])
        if (cancelled) return
        setUsers(usersData)
        setOrganizations(orgsData)
        setStats(statsData)
        setAuditEvents(auditData)
        setHasLoadedShellData(true)
      } catch {
        // Keep shell navigable if background summary fails
      }
    }

    loadShellData()

    return () => {
      cancelled = true
    }
  }, [location.pathname])

  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileOpen(false)
        setAccountMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  const liveSessionsCount = parseLeadingCount(stats?.attemptsLiveLabel)
  const escalatedAlertsCount = parseLeadingCount(stats?.alertsEscalatedLabel)
  const uptimePct = stats?.uptimePct ?? '—'
  const attentionOrgs = organizations.filter((org) => org.status !== 'Active')

  const navGroups: { label: string; items: NavItem[] }[] = [
    {
      label: 'Overview',
      items: [
        { label: 'Dashboard', to: '/admin', icon: 'home' },
        { label: 'Statistics', to: '/admin/statistics', icon: 'analytics' },
      ],
    },
    {
      label: 'Directory',
      items: [
        {
          label: 'Users',
          to: '/admin/users',
          icon: 'users',
          match: '/admin/users',
          count: hasLoadedShellData ? users.length : undefined,
        },
        {
          label: 'Organizations',
          to: '/admin/organizations',
          icon: 'org',
          match: '/admin/organizations',
          count: hasLoadedShellData ? organizations.length : undefined,
        },
      ],
    },
    {
      label: 'Operations',
      items: [
        { label: 'Exams', to: '/admin/exams', icon: 'exams' },
        {
          label: 'Active sessions',
          to: '/admin/sessions',
          icon: 'live',
          count: liveSessionsCount,
        },
        {
          label: 'Integrity',
          to: '/admin/integrity',
          icon: 'shield',
          count: escalatedAlertsCount,
        },
      ],
    },
    {
      label: 'Governance',
      items: [
        {
          label: 'Audit activity',
          to: '/admin/audit',
          icon: 'archive',
          match: '/admin/audit',
        },
        { label: 'Settings', to: '/admin/settings', icon: 'settings' },
      ],
    },
  ]

  const utilityItems: NavItem[] = [
    { label: 'Help', to: '/help', icon: 'help' },
    { label: 'Settings', to: '/admin/settings', icon: 'settings' },
  ]

  if (state.status !== 'signed-in') return null
  const { user } = state.session
  const renderSidebarBody = (isCompact: boolean, isMobileDrawer = false) => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-[var(--line)] ${
          isCompact ? 'justify-center' : 'justify-between pl-4 pr-2'
        }`}
      >
        <Link to="/admin" aria-label="Evalune">
          {isCompact ? <EvaluneMark size={26} /> : <EvaluneLogo size={24} />}
        </Link>
        {!isCompact && !isMobileDrawer && (
          <button
            type="button"
            aria-label="Collapse navigation"
            onClick={() => toggleCompact(true)}
            className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="sidebar" size={18} />
          </button>
        )}
        {isMobileDrawer && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        )}
      </div>

      {/* Live KPI Strip (shown when expanded) */}
      {!isCompact && (
        <div className="px-4 pt-3 pb-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--oxide)]">
            Platform administration
          </p>
          <div className="mt-2 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-[var(--line)] bg-[var(--line)] text-center">
            {[
              [liveSessionsCount !== undefined ? String(liveSessionsCount) : '—', 'live'],
              [uptimePct, 'uptime %'],
              [escalatedAlertsCount !== undefined ? String(escalatedAlertsCount) : '—', 'alerts'],
            ].map(([val, lbl]) => (
              <div key={lbl} className="bg-white py-1.5">
                <p className="font-mono text-[13px] font-semibold tnum text-[var(--graphite)]">
                  {val}
                </p>
                <p className="text-[10px] text-[var(--muted)]">{lbl}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Primary Navigation */}
      <nav
        aria-label="Primary"
        className={`flex-1 overflow-y-auto pb-4 ${isCompact ? 'px-2' : 'px-3'}`}
      >
        {navGroups.map((group) => (
          <AdminNavGroup
            key={group.label}
            label={group.label}
            items={group.items}
            compact={isCompact}
          />
        ))}
      </nav>

      {/* Sidebar Footer: Utility Links & Admin Profile */}
      <div
        className={`border-t border-[var(--line)] py-3 ${
          isCompact ? 'px-2' : 'px-3'
        }`}
      >
        <ul className="flex flex-col gap-0.5">
          {utilityItems.map((item) => (
            <li key={item.label}>
              <Link
                to={item.to}
                title={isCompact ? item.label : undefined}
                className={`flex h-10 items-center gap-3 rounded-md text-[14px] text-[var(--ink-2)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)] ${
                  isCompact ? 'justify-center px-0' : 'pl-4 pr-2'
                }`}
              >
                <Icon name={item.icon} size={19} />
                {!isCompact && <span className="truncate">{item.label}</span>}
              </Link>
            </li>
          ))}
        </ul>

        <div
          className={`mt-3 flex items-center gap-3 rounded-md border-t border-[var(--line)]/70 pt-3 ${
            isCompact ? 'justify-center' : 'px-2'
          }`}
        >
          <Avatar name={user.name} size={32} />
          {!isCompact && (
            <div className="flex-1 min-w-0 leading-tight">
              <p className="truncate text-[13px] font-semibold text-[var(--graphite)]">
                {user.name}
              </p>
              <p className="truncate text-[12px] text-[var(--muted)]">
                Platform admin
              </p>
            </div>
          )}
          {!isCompact && (
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              aria-label={signOutFailed ? "Couldn't sign out. Retry" : 'Sign out'}
              title={signOutFailed ? "Couldn't sign out. Retry" : signingOut ? 'Signing out...' : 'Sign out'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--oxide-100)]/60 hover:text-[var(--oxide)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="logout" size={18} />
            </button>
          )}
        </div>

        {isCompact && !isMobileDrawer && (
          <button
            type="button"
            aria-label="Expand navigation"
            title="Expand navigation"
            onClick={() => toggleCompact(false)}
            className="mt-1 hidden lg:flex h-10 w-full items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="sidebar" size={18} />
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[var(--canvas)]">
      {/* ── 1. Desktop Sidebar (`hidden` on screens < 1024px) ──────────── */}
      <aside
        className="hidden lg:block sticky top-0 h-screen shrink-0 border-r border-[var(--line)] bg-white transition-[width] duration-200 ease-out overflow-hidden"
        style={{ width: compact ? 72 : 236 }}
      >
        {renderSidebarBody(compact, false)}
      </aside>

      {/* ── 2. Mobile / Tablet Slide-Over Drawer (< 1024px) ───────────── */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[60]">
          <div
            className="absolute inset-0 bg-[var(--graphite)]/30 animate-fade-in"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="relative h-full w-[280px] border-r border-[var(--line)] bg-white shadow-xl"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('a')) {
                setMobileOpen(false)
              }
            }}
          >
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      )}

      {/* ── 3. Main Content Column with Responsive TopBar ─────────────── */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--line)] bg-white/95 backdrop-blur px-4 lg:px-8">
          {/* Hamburger Menu Button on < 1024px */}
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--graphite)] hover:bg-[var(--canvas)]"
          >
            <Icon name="menu" size={18} />
          </button>

          {/* Scope Reminder Notice (hidden < 640px) */}
          <div className="min-w-0 flex-1">
            <span className="hidden sm:inline-flex items-center gap-2 text-[13px] text-[var(--muted)]">
              <Icon name="shield" size={14} className="text-[var(--oxide)]" />
              Changes apply on the affected user's next page load.
            </span>
          </div>

          <CommandSearch users={users} organizations={organizations} />
          <NotificationBell auditEvents={auditEvents} attentionOrgs={attentionOrgs} />

          {/* Account Menu */}
          <div className="relative">
            <button
              type="button"
              aria-label="Account menu"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              className="inline-flex h-10 items-center gap-2 rounded-lg pl-1 pr-2 hover:bg-[var(--canvas)]"
            >
              <Avatar name={user.name} size={30} />
              <span className="hidden lg:block text-left leading-tight">
                <span className="block text-[13px] font-medium text-[var(--graphite)]">
                  {user.name}
                </span>
                <span className="block text-[12px] text-[var(--muted)]">
                  Admin
                </span>
              </span>
              <Icon name="chevronD" size={14} className="text-[var(--muted)]" />
            </button>

            {accountMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setAccountMenuOpen(false)}
                />
                <div className="absolute right-0 top-12 z-50 w-48 rounded-xl border border-[var(--line)] bg-white py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false)
                      navigate('/admin')
                    }}
                    className="flex h-9 w-full items-center gap-2.5 px-3 text-left text-[14px] text-[var(--graphite)] hover:bg-[var(--canvas)]"
                  >
                    <Icon name="home" size={15} className="text-[var(--muted)]" />
                    Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false)
                      navigate('/admin/audit')
                    }}
                    className="flex h-9 w-full items-center gap-2.5 px-3 text-left text-[14px] text-[var(--graphite)] hover:bg-[var(--canvas)]"
                  >
                    <Icon name="archive" size={15} className="text-[var(--muted)]" />
                    Audit activity
                  </button>
                  <div className="my-1 border-t border-[var(--line)]" />
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    aria-live="polite"
                    className="flex min-h-9 w-full items-center gap-2.5 px-3 py-1.5 text-left text-[14px] text-[var(--oxide)] hover:bg-[var(--oxide-100)]/50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Icon name="logout" size={15} />
                    {signingOut ? 'Signing out...' : signOutFailed ? "Couldn't sign out. Retry" : 'Sign out'}
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Child Screens Render Inside Here */}
        <div id="main" className="flex-1 min-w-0">
          <Outlet />
        </div>
      </div>

      <ScrollRestoration />
    </div>
  )
}
