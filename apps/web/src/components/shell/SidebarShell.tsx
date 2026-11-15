import { useState, type ReactNode } from 'react'
import { Link, Outlet } from 'react-router'
import { Avatar, cx, EvaluneLogo, EvaluneMark, Icon, IconButton, Notice, Tooltip } from '@evalune/ui'
import type { CurrentUser } from '@evalune/contracts'
import { AccountMenu } from './AccountMenu'
import { BellLink } from './BellLink'
import { NavItemLink } from './NavItemLink'
import { NavSheet } from './NavSheet'
import { utilityNav, type NavGroup } from './navigation'
import type { SignOutControls } from './useSignOut'

const COMPACT_KEY = 'evalune.sidebar.compact'

/**
 * Compact sidebar on or off.
 */
function useCompact() {
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem(COMPACT_KEY) === '1'
    } catch {
      return false
    }
  })
  function set(value: boolean) {
    setCompact(value)
    try {
      localStorage.setItem(COMPACT_KEY, value ? '1' : '0')
    } catch {
    }
  }
  return [compact, set] as const
}

/** NavGroup : One titled group of links */
function Group({ group, compact }: { group: NavGroup; compact: boolean }) {
  return (
    <div className="mt-5 first:mt-2">
      {compact ? (
        <div aria-hidden="true" className="mx-auto mb-2 h-px w-6 bg-line" />
      ) : (
        <p className="mb-1.5 flex items-center justify-between pl-4 pr-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          {group.label}
          {group.action && (
            <Link
              to={group.action.to}
              className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-semibold normal-case tracking-normal text-ever hover:bg-ever-50"
            >
              <Icon name={group.action.icon} size={12} />
              {group.action.label}
            </Link>
          )}
        </p>
      )}
      <ul aria-label={compact ? group.label : undefined} className="flex flex-col gap-0.5">
        {group.items.map((item) => (
          <NavItemLink key={item.to} item={item} compact={compact} />
        ))}
      </ul>
    </div>
  )
}

/**
 * The teacher and admin sidebars
 */
export function SidebarShell({ variant, groups, user, roleLabel, home, signOut }: {
  variant: 'teacher' | 'admin'
  groups: NavGroup[]
  user: CurrentUser
  roleLabel: string
  home: string
  signOut: SignOutControls
}) {
  const [compact, setCompact] = useCompact()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const width = variant === 'admin' ? 236 : 248

  const body = (c: boolean, inDrawer: boolean): ReactNode => (
    <div className="flex h-full flex-col">
      <div className={cx('flex h-16 shrink-0 items-center border-b border-line', c ? 'justify-center' : 'justify-between pl-4 pr-2')}>
        <Link to={home} aria-label="Evalune, your dashboard">
          {c ? <EvaluneMark size={26} /> : <EvaluneLogo size={24} />}
        </Link>
        {inDrawer ? (
          <IconButton icon="x" label="Close navigation" tooltip={false} onClick={() => setDrawerOpen(false)} />
        ) : (
          !c && <IconButton icon="sidebar" label="Collapse navigation" size="sm" onClick={() => setCompact(true)} />
        )}
      </div>
      {variant === 'admin' && !c && (
        <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-oxide">Platform administration</p>
      )}
      <nav aria-label="Primary" className={cx('flex-1 overflow-y-auto overflow-x-hidden pb-4', c ? 'px-2' : 'px-3')}>
        {groups.map((group) => (
          <Group key={group.label} group={group} compact={c} />
        ))}
      </nav>
      <div className={cx('border-t border-line py-3', c ? 'px-2' : 'px-3')}>
        <ul className="flex flex-col gap-0.5">
          {utilityNav.map((item) => (
            <NavItemLink key={item.label} item={item} compact={c} dense />
          ))}
        </ul>
        <div className={cx('mt-3 flex items-center gap-3 border-t border-line/70 pt-3', c ? 'justify-center' : 'px-2')}>
          <Avatar name={user.name} src={user.avatarUrl} size={32} />
          {!c && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-semibold text-ink">{user.name}</p>
              <p className="truncate text-[12px] text-muted">{roleLabel}</p>
            </div>
          )}
          {!c && (
            <IconButton icon="logout" label="Sign out" tone="danger" size="sm" disabled={signOut.signingOut} onClick={() => void signOut.signOut()} />
          )}
        </div>
        {c && (
          <Tooltip label="Expand navigation" side="right" strategy="fixed" className="mt-1 w-full">
            <button
              type="button"
              aria-label="Expand navigation"
              onClick={() => setCompact(false)}
              className="flex h-10 w-full items-center justify-center rounded-md text-muted hover:bg-canvas"
            >
              <Icon name="sidebar" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside
        aria-label="Sidebar"
        className="sticky top-0 hidden h-screen shrink-0 overflow-hidden border-r border-line bg-surface transition-[width] duration-200 ease-out lg:block"
        style={{ width: compact ? 72 : width }}
      >
        {body(compact, false)}
      </aside>
      <NavSheet open={drawerOpen} onClose={() => setDrawerOpen(false)} side="left" label="Navigation">
        {body(false, true)}
      </NavSheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur lg:px-8">
          <IconButton icon="menu" label="Open navigation" tooltip={false} className="lg:hidden" onClick={() => setDrawerOpen(true)} />
          <div className="min-w-0 flex-1">
            {variant === 'admin' && (
              <span className="hidden items-center gap-2 text-meta text-muted sm:inline-flex">
                <Icon name="shield" size={14} className="text-oxide" />
                Changes apply on the affected user's next page load.
              </span>
            )}
          </div>
          <BellLink />
          <AccountMenu user={user} roleLabel={roleLabel} signOut={signOut} />
        </header>
        <main id="main" tabIndex={-1} className="w-full max-w-[1440px] flex-1 px-4 py-6 outline-none lg:px-8 lg:py-8">
          {signOut.failed && (
            <div className="mb-4">
              <Notice tone="error" title="You're still signed in" action={<button type="button" onClick={signOut.dismiss} className="text-meta font-medium text-ink underline">Dismiss</button>}>
                We couldn't reach Evalune to sign you out. Check your connection and try again.
              </Notice>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  )
}
