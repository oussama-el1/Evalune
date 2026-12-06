import { createContext, useContext, useState, type ComponentType, type ReactNode } from 'react'
import Icon, { type IconName } from '../foundations/Icons'
import { EvaluneLogo, EvaluneMark } from '../foundations/Logo'
import Link, { navigate, useRoute } from '../lib/router'
import { useStore, type Role } from '../lib/store'
import { Avatar, cx, Tip, Menu, Input, Button } from './ui'
import { studentNotifications } from '../data/sample'

/* Public */
export function PublicHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5">
        <Link to="/" aria-label="Evalune home"><EvaluneLogo /></Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link to="/privacy" className="hidden sm:inline-flex h-10 items-center px-3 text-[14px] text-ink-2 hover:text-ink">Privacy</Link>
          <Link to="/sign-in" className="inline-flex h-11 items-center px-3 text-[14px] font-medium text-ink hover:text-ever">Sign in</Link>
          <Link to="/sign-up" className="inline-flex h-10 items-center rounded-lg bg-ever px-4 text-[14px] font-medium text-white hover:bg-ever-700">Create account</Link>
        </nav>
      </div>
    </header>
  )
}
export function PublicFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 text-meta text-muted"><EvaluneMark size={20} tone="mono" /><span>© 2026 Evalune. Exam integrity without cameras.</span></div>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2 text-meta">
          <Link to="/privacy" className="text-ink-2 hover:text-ink underline-offset-2 hover:underline">Privacy Policy</Link>
          <Link to="/terms" className="text-ink-2 hover:text-ink underline-offset-2 hover:underline">Terms of Service</Link>
          <Link to="/status" className="text-ink-2 hover:text-ink underline-offset-2 hover:underline">System status</Link>
        </nav>
      </div>
    </footer>
  )
}
function PublicShellImpl({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <div className="min-h-screen flex flex-col bg-canvas"><PublicHeader /><main id="main" className={cx('flex-1 w-full mx-auto px-5 py-10', narrow ? 'max-w-[440px]' : 'max-w-[1200px]')}>{children}</main><PublicFooter /></div>
}
export function AuthShell({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicHeader />
      <main id="main" className="flex-1 mx-auto grid w-full max-w-[1200px] gap-10 px-5 py-10 lg:grid-cols-[440px_1fr] lg:py-16">
        <div className="rounded-xl border border-line bg-surface p-6 sm:p-8">{children}</div>
        <div className="hidden lg:block">{aside ?? <AuthAside />}</div>
      </main>
      <PublicFooter />
    </div>
  )
}
function AuthAside() {
  return (
    <div className="pl-10 border-l border-line h-full flex flex-col justify-center gap-8 max-w-md">
      {[['shield', 'No camera, microphone, or screen recording', 'Integrity checks rely on browser signals. Teachers review every alert.'],
        ['clock', 'Server-held timer and autosave', 'Answers are confirmed by the server. A dropped connection never resets the clock.'],
        ['grading', 'Teacher decides every grade', 'Short-answer suggestions run on Evalune servers and are never published without review.']].map(([i, t, b]) => (
        <div key={t} className="flex gap-4"><Icon name={i as IconName} className="text-ever mt-0.5" size={20} /><div><p className="text-card font-semibold">{t}</p><p className="text-[14px] text-muted mt-1">{b}</p></div></div>
      ))}
    </div>
  )
}

/* Shared header bits */
function Bell({ student }: { student?: boolean }) {
  const { notices, markRead, markAll } = useStore()
  const list = student ? [...studentNotifications, ...notices.filter(n => n.id.startsWith('n'))] : notices
  const unread = list.filter(n => n.unread).length
  const [open, setOpen] = useState(false)
  const kindIcon: Record<string, IconName> = { alert: 'alert', update: 'info', invite: 'invite', result: 'results', message: 'message' }
  return (
    <div className="relative">
      <button aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen(o => !o)} className="relative h-10 w-10 inline-flex items-center justify-center rounded-lg text-ink-2 hover:bg-canvas">
        <Icon name="bell" size={20} />
        {unread > 0 && <span className="absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-signal text-ink font-mono text-[11px] font-semibold flex items-center justify-center tnum">{unread}</span>}
      </button>
      {open && <>
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
        <div className="absolute right-0 top-12 z-50 w-[360px] max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-surface shadow-[0_16px_40px_-16px_rgba(23,27,26,.3)] anim-pop">
          <div className="flex items-center justify-between px-4 h-12 border-b border-line"><p className="font-semibold">Notifications</p><button onClick={markAll} className="text-meta font-medium text-ever hover:underline">Mark all as read</button></div>
          <ul className="max-h-[360px] overflow-y-auto scroll-quiet">
            {list.slice(0, 6).map(n => (
              <li key={n.id}><button onClick={() => { markRead(n.id); setOpen(false); navigate(n.to) }} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-canvas border-b border-line/70">
                <Icon name={kindIcon[n.kind]} size={16} className={cx('mt-0.5', n.kind === 'alert' ? 'text-oxide' : 'text-muted')} />
                <span className="flex-1 min-w-0"><span className={cx('block text-[14px]', n.unread ? 'font-semibold text-ink' : 'text-ink-2')}>{n.title}</span><span className="block text-meta text-muted truncate">{n.body}</span><span className="block text-[12px] text-muted mt-0.5">{n.time}</span></span>
                {n.unread && <span className="mt-1.5 h-2 w-2 rounded-full bg-ever" aria-label="Unread" />}
              </button></li>
            ))}
          </ul>
          <Link to={student ? '/student/notifications' : '/notifications'} onClick={() => setOpen(false)} className="block text-center h-11 leading-[44px] text-[14px] font-medium text-ever hover:bg-canvas">View all notifications</Link>
        </div>
      </>}
    </div>
  )
}
function CommandSearch({ role }: { role: Role }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('')
  const items = role === 'admin'
    ? [['Users', '/admin/users'], ['Organizations', '/admin/organizations'], ['Audit activity', '/admin/audit'], ['Henrik Bauer', '/admin/users/u7'], ['Northfield University', '/admin/organizations/northfield']]
    : role === 'student' ? [['Cell Biology — Midterm', '/student/exams/cell-bio-midterm'], ['Biochemistry results', '/student/results/biochem-unit-2'], ['Profile', '/profile']]
    : [['Cell Biology — Midterm', '/teacher/exams/cell-bio-midterm'], ['Genetics Quiz 3: Linkage', '/teacher/exams/genetics-quiz-3/grading'], ['Question bank', '/teacher/questions'], ['Léa Moreau', '/teacher/exams/cell-bio-midterm/monitor'], ['Create exam', '/teacher/exams/new']]
  const res = items.filter(i => i[0].toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <button onClick={() => setOpen(true)} className="hidden md:inline-flex h-10 w-72 items-center gap-2 rounded-lg border border-line bg-canvas px-3 text-[14px] text-muted hover:border-line-strong">
        <Icon name="search" size={16} />Search {role === 'admin' ? 'platform' : role === 'student' ? 'exams' : 'exams, students'}<kbd className="ml-auto font-mono text-[11px] border border-line rounded px-1.5">Ctrl K</kbd>
      </button>
      <button aria-label="Search" onClick={() => setOpen(true)} className="md:hidden h-10 w-10 inline-flex items-center justify-center rounded-lg text-ink-2 hover:bg-canvas"><Icon name="search" size={20} /></button>
      {open && <div className="fixed inset-0 z-[80] flex justify-center pt-[12vh] px-4"><div className="absolute inset-0 bg-ink/30 anim-fade" onClick={() => setOpen(false)} />
        <div role="dialog" aria-label="Search" className="relative w-full max-w-xl h-fit rounded-xl bg-surface border border-line shadow-xl anim-pop">
          <div className="p-3 border-b border-line"><Input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Type to search" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); if (e.key === 'Enter' && res[0]) { setOpen(false); navigate(res[0][1]) } }} /></div>
          <ul className="py-2">{res.length ? res.map(r => <li key={r[1]}><button onClick={() => { setOpen(false); navigate(r[1]) }} className="flex w-full items-center gap-3 px-4 h-10 text-[14px] hover:bg-canvas"><Icon name="chevronR" size={14} className="text-muted" />{r[0]}<span className="ml-auto font-mono text-[11px] text-muted">{r[1]}</span></button></li>) : <li className="px-4 py-6 text-center text-muted text-[14px]">No matches for “{q}”.</li>}</ul>
        </div></div>}
    </>
  )
}
function AccountMenu({ name, role }: { name: string; role: string }) {
  return <Menu trigger={o => <button onClick={o} aria-label="Account menu" className="inline-flex items-center gap-2 h-10 rounded-lg pl-1 pr-2 hover:bg-canvas"><Avatar name={name} size={30} /><span className="hidden lg:block text-left leading-tight"><span className="block text-[13px] font-medium">{name}</span><span className="block text-[12px] text-muted">{role}</span></span><Icon name="chevronD" size={14} className="text-muted" /></button>}
    items={[{ label: 'Profile', icon: 'user', onClick: () => navigate('/profile') }, { label: 'Contacts', icon: 'contacts', onClick: () => navigate('/contacts') }, { label: 'Notifications', icon: 'bell', onClick: () => navigate('/notifications') }, { label: 'Switch role (demo)', icon: 'layers', onClick: () => navigate('/product-map') }, { label: 'Sign out', icon: 'logout', onClick: () => navigate('/signed-out'), danger: true }]} />
}

/* Navigation item with 3px geometric edge marker */
type NavItem = { label: string; to: string; icon: IconName; count?: number; countLabel?: string; match?: string }
function NavLink({ item, compact, dense }: { item: NavItem; compact: boolean; dense?: boolean }) {
  const { path } = useRoute()
  const active = item.match ? path.startsWith(item.match) : path === item.to
  return (
    <li className="relative group">
      <Link to={item.to} aria-current={active ? 'page' : undefined} aria-label={compact ? item.label : undefined}
        className={cx('relative flex items-center gap-3 rounded-md text-[14px] transition-colors duration-150', dense ? 'h-10' : 'h-11', compact ? 'justify-center px-0' : 'pl-4 pr-2',
          active ? 'bg-ever-50 text-ever font-semibold' : 'text-ink-2 hover:bg-canvas hover:text-ink active:bg-line/40')}>
        <span className={cx('absolute left-0 top-2 bottom-2 w-[3px] bg-ever transition-transform duration-200 origin-center', active ? 'scale-y-100' : 'scale-y-0')} aria-hidden="true" />
        <Icon name={item.icon} size={19} />
        {!compact && <span className="flex-1 truncate">{item.label}</span>}
        {!compact && item.count !== undefined && <span aria-label={item.countLabel} className={cx('font-mono text-[12px] tnum min-w-6 text-right', item.icon === 'shield' ? 'text-oxide font-semibold' : 'text-muted')}>{item.count}</span>}
      </Link>
      {compact && <Tip side="right">{item.label}{item.count !== undefined ? ` · ${item.count}` : ''}</Tip>}
    </li>
  )
}
function NavGroup({ label, items, compact, dense, extra }: { label?: string; items: NavItem[]; compact: boolean; dense?: boolean; extra?: ReactNode }) {
  return (
    <div className="mt-5 first:mt-2">
      {label && (compact ? <div className="mx-auto mb-2 h-px w-6 bg-line" /> : <p className="mb-1.5 flex items-center justify-between pl-4 pr-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{label}{extra}</p>)}
      <ul className="flex flex-col gap-0.5">{items.map(i => <NavLink key={i.to} item={i} compact={compact} dense={dense} />)}</ul>
    </div>
  )
}

function useCompact() {
  const [compact, setCompact] = useState(() => localStorage.getItem('ev-compact') === '1')
  return [compact, (v: boolean) => { localStorage.setItem('ev-compact', v ? '1' : '0'); setCompact(v) }] as const
}

function SidebarFrame({ compact, setCompact, top, children, foot, mobileOpen, setMobileOpen, width = 248 }: { compact: boolean; setCompact: (v: boolean) => void; top: ReactNode; children: ReactNode; foot: ReactNode; mobileOpen: boolean; setMobileOpen: (v: boolean) => void; width?: number }) {
  const body = (c: boolean) => (
    <div className="flex h-full flex-col">
      <div className={cx('flex h-16 items-center border-b border-line', c ? 'justify-center' : 'justify-between pl-4 pr-2')}>
        <Link to="/" aria-label="Evalune">{c ? <EvaluneMark size={26} /> : <EvaluneLogo size={24} />}</Link>
        {!c && <button aria-label="Collapse navigation" onClick={() => setCompact(true)} className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-canvas"><Icon name="sidebar" size={18} /></button>}
      </div>
      {top}
      <nav aria-label="Primary" className={cx('flex-1 overflow-y-auto scroll-quiet pb-4', c ? 'px-2' : 'px-3')}>{children}</nav>
      <div className={cx('border-t border-line py-3', c ? 'px-2' : 'px-3')}>{foot}
        {c && <button aria-label="Expand navigation" onClick={() => setCompact(false)} className="mt-1 hidden lg:flex h-10 w-full items-center justify-center rounded-md text-muted hover:bg-canvas"><Icon name="sidebar" /></button>}
      </div>
    </div>
  )
  return (
    <>
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0 border-r border-line bg-surface transition-[width] duration-200 ease-out overflow-hidden" style={{ width: compact ? 72 : width }}>
        {body(compact)}
      </aside>
      {mobileOpen && <div className="lg:hidden fixed inset-0 z-[60]"><div className="absolute inset-0 bg-ink/30 anim-fade" onClick={() => setMobileOpen(false)} /><aside className="absolute left-0 top-0 h-full w-[280px] bg-surface border-r border-line anim-slide" onClick={e => { if ((e.target as HTMLElement).closest('a')) setMobileOpen(false) }}>{body(false)}</aside></div>}
    </>
  )
}
function Utility({ compact, name, role, extra }: { compact: boolean; name: string; role: string; extra?: ReactNode }) {
  const items: NavItem[] = [{ label: 'Help', to: '/help', icon: 'help' }, { label: 'Settings', to: '/profile', icon: 'settings' }]
  return (
    <>
      <ul className="flex flex-col gap-0.5">{items.map(i => <NavLink key={i.label} item={i} compact={compact} dense />)}</ul>
      <div className={cx('mt-3 flex items-center gap-3 rounded-md pt-3 border-t border-line/70', compact ? 'justify-center' : 'px-2')}>
        <Avatar name={name} size={32} />
        {!compact && <div className="flex-1 min-w-0 leading-tight"><p className="truncate text-[13px] font-semibold">{name}</p><p className="text-[12px] text-muted truncate">{role}</p>{extra}</div>}
        {!compact && <span className="relative group"><Link to="/signed-out" aria-label="Sign out" className="h-9 w-9 inline-flex items-center justify-center rounded-md text-muted hover:text-oxide hover:bg-oxide-100/60"><Icon name="logout" size={18} /></Link><Tip>Sign out</Tip></span>}
      </div>
    </>
  )
}
function TopBar({ role, name, roleLabel, onMenu, scope }: { role: Role; name: string; roleLabel: string; onMenu: () => void; scope?: ReactNode }) {
  return (
    <div className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/95 backdrop-blur px-4 lg:px-8">
      <button aria-label="Open navigation" onClick={onMenu} className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-lg hover:bg-canvas"><Icon name="menu" /></button>
      <div className="min-w-0 flex-1">{scope}</div>
      <CommandSearch role={role} />
      <Bell student={role === 'student'} />
      <AccountMenu name={name} role={roleLabel} />
    </div>
  )
}

/* Teacher workspace navigator */
function TeacherShellImpl({ children }: { children: ReactNode }) {
  const { role } = useStore()
  const [compact, setCompact] = useCompact()
  const [mob, setMob] = useState(false)
  const [org, setOrg] = useState('Northfield University')
  const owner = role === 'owner'
  const orgSwitch = (c: boolean) => c ? null : (
    <div className="px-3 pt-3">
      <Menu align="left" trigger={o => (
        <button onClick={o} aria-label="Switch organization" className="flex w-full items-center gap-3 rounded-lg border border-line px-3 py-2 text-left hover:border-line-strong">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-ever-100 text-ever text-[12px] font-bold">{org.split(' ').map(w => w[0]).slice(0, 2).join('')}</span>
          <span className="flex-1 min-w-0"><span className="block truncate text-[13px] font-semibold" title={org}>{org}</span><span className="block text-[12px] text-muted">{owner ? 'Owner' : 'Member'} · Life Sciences</span></span>
          <Icon name="chevronD" size={14} className="text-muted" />
        </button>)}
        items={[{ label: 'Northfield University', icon: 'org', onClick: () => setOrg('Northfield University') }, { label: 'Lisbon Polytechnic', icon: 'org', onClick: () => setOrg('Lisbon Polytechnic') }, { label: 'Create organization', icon: 'plus', onClick: () => navigate('/teacher/onboarding') }]} />
    </div>
  )
  const live = !compact && (
    <div className="mx-1 mt-4 rounded-lg border border-line bg-surface-2 p-3">
      <div className="flex items-center gap-2 text-[12px] font-semibold text-leaf"><span className="h-2 w-2 rounded-full bg-leaf anim-pulse" aria-hidden="true" />Live now</div>
      <p className="mt-1 text-[13px] font-semibold truncate" title="Cell Biology — Midterm">Cell Biology — Midterm</p>
      <p className="text-[12px] text-muted tnum">17 of 48 submitted · <span className="text-oxide font-medium">3 alerts</span></p>
      <div className="mt-2"><div className="h-1 rounded-full bg-line overflow-hidden"><div className="h-full bg-ever" style={{ width: '35%' }} /></div></div>
      <Link to="/teacher/exams/cell-bio-midterm/monitor" className="mt-2.5 inline-flex items-center gap-1 text-[13px] font-medium text-ever hover:underline">Open monitor<Icon name="chevronR" size={14} /></Link>
    </div>
  )
  return (
    <div className="flex min-h-screen bg-canvas">
      <SidebarFrame compact={compact} setCompact={setCompact} mobileOpen={mob} setMobileOpen={setMob} top={<>{orgSwitch(compact)}</>}
        foot={<Utility compact={compact} name="Dr. Amara Okafor" role={owner ? 'Teacher · Owner' : 'Teacher · Member'} />}>
        <NavGroup compact={compact} label="Plan" extra={<Link to="/teacher/exams/new" aria-label="Create exam" className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-semibold normal-case tracking-normal text-ever hover:bg-ever-50"><Icon name="plus" size={12} />New exam</Link>} items={[
          { label: 'Dashboard', to: '/teacher', icon: 'home' },
          { label: 'Exams', to: '/teacher/exams', icon: 'exams', match: '/teacher/exams' },
          { label: 'Question bank', to: '/teacher/questions', icon: 'bank' }]} />
        <NavGroup compact={compact} label="Run" items={[
          { label: 'Invitations', to: '/teacher/invitations', icon: 'invite' },
          { label: 'Live sessions', to: '/teacher/live', icon: 'live', count: 1, countLabel: '1 live session' }]} />
        {live}
        <NavGroup compact={compact} label="Review" items={[
          { label: 'Grading', to: '/teacher/grading', icon: 'grading', count: 2, countLabel: '2 answers need review' },
          { label: 'Integrity', to: '/teacher/integrity', icon: 'shield', count: 3, countLabel: '3 unreviewed alerts' },
          { label: 'Results', to: '/teacher/results', icon: 'results' },
          { label: 'Analytics', to: '/teacher/analytics', icon: 'analytics' }]} />
        {owner && <NavGroup compact={compact} label="Organization" items={[
          { label: 'Members', to: '/teacher/organization/members', icon: 'users' },
          { label: 'Settings', to: '/teacher/organization', icon: 'org' }]} />}
      </SidebarFrame>
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar role={role} name="Dr. Amara Okafor" roleLabel={owner ? 'Owner' : 'Member'} onMenu={() => setMob(true)} />
        <main id="main" className="flex-1 px-4 py-6 lg:px-8 lg:py-8 max-w-[1440px] w-full">{children}</main>
      </div>
    </div>
  )
}

/* Admin: denser, operational */
function AdminShellImpl({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useCompact()
  const [mob, setMob] = useState(false)
  return (
    <div className="flex min-h-screen bg-canvas">
      <SidebarFrame width={236} compact={compact} setCompact={setCompact} mobileOpen={mob} setMobileOpen={setMob}
        top={!compact && <div className="px-4 pt-3 pb-1"><p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-oxide">Platform administration</p>
          <div className="mt-2 grid grid-cols-3 gap-px rounded-md border border-line bg-line overflow-hidden text-center">
            {[['412', 'live'], ['99.98', 'uptime %'], ['7', 'alerts']].map(([v, l]) => <div key={l} className="bg-surface py-1.5"><p className="font-mono text-[13px] font-semibold tnum">{v}</p><p className="text-[10px] text-muted">{l}</p></div>)}
          </div></div>}
        foot={<Utility compact={compact} name="Priya Raman" role="Platform admin" />}>
        <NavGroup dense compact={compact} label="Overview" items={[{ label: 'Dashboard', to: '/admin', icon: 'home' }, { label: 'Statistics', to: '/admin/statistics', icon: 'analytics' }]} />
        <NavGroup dense compact={compact} label="Directory" items={[{ label: 'Users', to: '/admin/users', icon: 'users', match: '/admin/users', count: 18204 }, { label: 'Organizations', to: '/admin/organizations', icon: 'org', match: '/admin/organizations', count: 312 }]} />
        <NavGroup dense compact={compact} label="Operations" items={[{ label: 'Exams', to: '/admin/exams', icon: 'exams' }, { label: 'Active sessions', to: '/admin/sessions', icon: 'live', count: 412 }, { label: 'Integrity', to: '/admin/integrity', icon: 'shield', count: 7 }]} />
        <NavGroup dense compact={compact} label="Governance" items={[{ label: 'Audit activity', to: '/admin/audit', icon: 'archive' }, { label: 'Settings', to: '/admin/settings', icon: 'settings' }]} />
      </SidebarFrame>
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar role="admin" name="Priya Raman" roleLabel="Admin" onMenu={() => setMob(true)} scope={<span className="hidden sm:inline-flex items-center gap-2 text-meta text-muted"><Icon name="shield" size={14} className="text-oxide" />Changes apply on the affected user's next page load.</span>} />
        <main id="main" className="flex-1 px-4 py-6 lg:px-8 lg:py-7 max-w-[1440px] w-full">{children}</main>
      </div>
    </div>
  )
}

/* Student: slim top bar, contextual panel, mobile bottom nav */
function StudentShellImpl({ children, panel = true }: { children: ReactNode; panel?: boolean }) {
  const { path } = useRoute()
  const [more, setMore] = useState(false)
  const items: NavItem[] = [
    { label: 'Upcoming', to: '/student', icon: 'calendar' },
    { label: 'In progress', to: '/student/in-progress', icon: 'play' },
    { label: 'Results', to: '/student/results', icon: 'results', match: '/student/results' },
    { label: 'Notifications', to: '/student/notifications', icon: 'bell', count: 2 },
    { label: 'Profile', to: '/profile', icon: 'user' },
  ]
  return (
    <div className="min-h-screen bg-canvas pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-5">
          <Link to="/student" aria-label="Evalune student home"><EvaluneLogo size={24} /></Link>
          <span className="hidden sm:block h-5 w-px bg-line" />
          <span className="hidden sm:block text-meta text-muted">Student</span>
          <div className="flex-1" />
          <CommandSearch role="student" />
          <Bell student />
          <AccountMenu name="Léa Moreau" role="Student · 22B0417" />
        </div>
      </header>
      <div className="mx-auto flex max-w-[1200px] gap-8 px-5 py-8">
        {panel && <nav aria-label="Student" className="hidden md:block w-[196px] shrink-0"><ul className="sticky top-24 flex flex-col gap-0.5">{items.map(i => <NavLink key={i.to} item={i} compact={false} dense />)}<li className="mt-4 border-t border-line pt-3"><Link to="/signed-out" className="flex h-10 items-center gap-3 pl-4 text-[14px] text-muted hover:text-oxide"><Icon name="logout" size={18} />Sign out</Link></li></ul></nav>}
        <main id="main" className="flex-1 min-w-0">{children}</main>
      </div>
      <nav aria-label="Student mobile" className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-surface grid grid-cols-4">
        {[items[0], items[2], items[3]].map(i => { const a = i.match ? path.startsWith(i.match) : path === i.to; return (
          <Link key={i.to} to={i.to} aria-current={a ? 'page' : undefined} className={cx('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px]', a ? 'text-ever font-semibold' : 'text-muted')}>
            {a && <span className="absolute top-0 h-[3px] w-8 bg-ever" />}<Icon name={i.icon} size={20} />{i.label}</Link>) })}
        <button onClick={() => setMore(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-muted"><Icon name="more" size={20} />More</button>
      </nav>
      {more && <div className="md:hidden fixed inset-0 z-50"><div className="absolute inset-0 bg-ink/30" onClick={() => setMore(false)} /><div className="absolute bottom-0 inset-x-0 rounded-t-2xl bg-surface p-4 anim-toast">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        {[['In progress', '/student/in-progress', 'play'], ['Profile', '/profile', 'user'], ['Contacts', '/contacts', 'contacts'], ['Help', '/help', 'help'], ['Sign out', '/signed-out', 'logout']].map(([l, t, i]) => <Link key={t} to={t} onClick={() => setMore(false)} className="flex h-12 items-center gap-3 px-2 text-[15px] border-b border-line last:border-0"><Icon name={i as IconName} />{l}</Link>)}
      </div></div>}
    </div>
  )
}

/* Role-aware shell for shared pages */
export function RoleShell({ children }: { children: ReactNode }) {
  const { role } = useStore()
  if (role === 'admin') return <AdminShell>{children}</AdminShell>
  if (role === 'student') return <StudentShell>{children}</StudentShell>
  if (role === 'visitor') return <PublicShell>{children}</PublicShell>
  return <TeacherShell>{children}</TeacherShell>
}

export function DemoBar() {
  const { role, setRole } = useStore()
  const [hide, setHide] = useState(false)
  if (hide) return null
  return (
    <div className="fixed bottom-4 left-4 z-[85] flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 shadow-[0_8px_24px_-12px_rgba(23,27,26,.35)] text-meta">
      <span className="pl-1 font-semibold text-muted">Demo</span>
      <select aria-label="Demo role" value={role} onChange={e => { const r = e.target.value as Role; setRole(r); navigate({ admin: '/admin', owner: '/teacher', member: '/teacher', student: '/student', visitor: '/' }[r]) }} className="h-8 rounded-md border border-line bg-canvas px-2">
        <option value="admin">Admin</option><option value="owner">Teacher · Owner</option><option value="member">Teacher · Member</option><option value="student">Student</option><option value="visitor">Visitor</option>
      </select>
      <Link to="/product-map" className="h-8 inline-flex items-center px-2 rounded-md font-medium text-ever hover:bg-ever-50">Product map</Link>
      <Button size="sm" variant="tertiary" onClick={() => setHide(true)} aria-label="Hide demo bar"><Icon name="x" size={14} /></Button>
    </div>
  )
}

/* Nest guard: a shell rendered inside another shell (e.g. a screen with its own shell on a role-shell route) renders only its content */
const InShell = createContext(false)
function guarded<P extends { children: ReactNode }>(Impl: ComponentType<P>) {
  return function Guarded(props: P) {
    if (useContext(InShell)) return <>{props.children}</>
    return <InShell.Provider value={true}><Impl {...props} /></InShell.Provider>
  }
}
export const PublicShell = guarded(PublicShellImpl)
export const TeacherShell = guarded(TeacherShellImpl)
export const AdminShell = guarded(AdminShellImpl)
export const StudentShell = guarded(StudentShellImpl)
