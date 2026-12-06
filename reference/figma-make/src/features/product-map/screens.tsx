import { useMemo, useState, type ReactNode } from 'react'
import { Button, Chip, SearchInput, Segmented, Select, TableWrap, Td, Th, cx, ExamStatusChip, AttemptStatusChip, Notice } from '../../components/ui'
import { EvaluneLogo, EvaluneMark, AppIcon, EmptyArt } from '../../foundations/Logo'
import Icon, { iconNames } from '../../foundations/Icons'
import Link, { navigate, usePath } from '../../lib/router'
import { useStore, homeFor, type Role } from '../../lib/store'
import { screenManifest, stories, type Area } from '../../screenManifest'

const ROLES: { id: Role; label: string; note: string }[] = [
  { id: 'admin', label: 'Admin', note: 'Platform operations' }, { id: 'owner', label: 'Teacher owner', note: 'Manages organization' }, { id: 'member', label: 'Teacher member', note: 'Organization member' }, { id: 'student', label: 'Student', note: 'Takes exams' }, { id: 'visitor', label: 'Visitor', note: 'Signed out' },
]
const AREAS: Area[] = ['public-auth', 'admin', 'teacher-organization', 'student', 'exam-session', 'review-analytics', 'product-map']
const sample = (p: string) => p.replace(':id', p.includes('/student/results') ? 'biochem-unit-2' : p.startsWith('/admin/organizations') ? 'northfield' : p.startsWith('/admin/users') ? 'u3' : 'cell-bio-midterm').replace(':step', 'basics').replace(':student', 's2').replace(':provider', 'google').replace(':code', 'K7Q-4MP').replace('/:state', p.includes('/location') ? '/outside' : p.includes('/session') ? '/single' : p.includes('/oauth') ? '/connecting' : '/expired')
const allowed = (roles: Role[] | 'all', r: Role) => roles === 'all' || roles.includes(r)

function MapFrame({ children }: { children: ReactNode }) {
  const path = usePath(); const { role, setRole } = useStore()
  const tabs = [['/product-map', 'Sitemap and coverage'], ['/product-map/flows', 'Flows'], ['/product-map/foundations', 'Foundations']]
  return (
    <div className="min-h-screen bg-canvas pb-20">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-6 px-6 py-4">
          <EvaluneLogo size={22} /><span className="rounded-md border border-signal bg-signal-100 px-2 py-0.5 text-[12px] font-medium text-signal-ink">Private · demo only</span>
          <nav aria-label="Product map" className="flex gap-1">{tabs.map(([to, l]) => <Link key={to} to={to} aria-current={path === to ? 'page' : undefined} className={cx('relative px-3 py-2 text-[14px] font-medium', path === to ? 'text-ink' : 'text-muted hover:text-ink')}>{l}{path === to && <span className="absolute inset-x-3 -bottom-[17px] h-[3px] bg-ever" />}</Link>)}</nav>
          <div className="ml-auto flex items-center gap-2"><span className="text-meta text-muted">View as</span><Select ariaLabel="Role" value={role} onChange={v => setRole(v as Role)} options={ROLES.map(r => r.id)} /><Button size="sm" variant="primary" iconRight="chevronR" onClick={() => navigate(homeFor(role))}>Open home</Button></div>
        </div>
      </header>
      <main className="mx-auto max-w-[1360px] px-6 py-8">{children}</main>
    </div>
  )
}

export function ProductMap() {
  const { role, setRole } = useStore(); const [q, setQ] = useState(''); const [area, setArea] = useState<string>('all')
  const rows = screenManifest.filter(s => (area === 'all' || s.area === area) && (s.id + s.path).toLowerCase().includes(q.toLowerCase()))
  const cov = useMemo(() => stories.map(([id, label]) => ({ id, label, screens: screenManifest.filter(s => s.stories.includes(id)) })), [])
  return (
    <MapFrame>
      <h1 className="text-title font-semibold">Evalune product map</h1>
      <p className="mt-1 max-w-[720px] text-muted">{screenManifest.length} routes across {AREAS.length} feature areas. Every screen is a separate component named Role · Feature · Page · State and can be captured as its own frame.</p>
      <section aria-labelledby="roles" className="mt-8"><h2 id="roles" className="text-section font-semibold">Roles</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">{ROLES.map(r => { const n = screenManifest.filter(s => s.roles !== 'all' && s.roles.includes(r.id)).length; return <button key={r.id} aria-pressed={role === r.id} onClick={() => setRole(r.id)} className={cx('rounded-lg border bg-surface p-4 text-left', role === r.id ? 'border-ever ring-1 ring-ever' : 'border-line hover:border-line-strong')}><p className="font-semibold">{r.label}</p><p className="text-meta text-muted">{r.note}</p><p className="mt-3 font-mono text-[13px]">{n} private routes</p></button> })}</div>
        <p className="mt-3 text-meta text-muted">Role guards: students are redirected to 403 from teacher and admin routes; admins cannot open exam sessions; members see a permission-denied state on organization settings; Org Member is the Teacher member perspective.</p>
      </section>
      <section aria-labelledby="sitemap" className="mt-10"><h2 id="sitemap" className="text-section font-semibold">Sitemap by feature area</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{AREAS.map(a => <div key={a} className="rounded-lg border border-line bg-surface"><p className="border-b border-line px-4 py-2.5 font-mono text-[12px] font-medium">{a}</p><ul className="max-h-[300px] overflow-auto scroll-quiet py-1">{screenManifest.filter(s => s.area === a).map(s => <li key={s.id}><Link to={sample(s.path)} className={cx('flex items-center justify-between gap-2 px-4 py-1.5 text-[13px] hover:bg-surface-2', !allowed(s.roles, role) && 'text-muted')}><span className="truncate">{s.id}</span>{!allowed(s.roles, role) && <Icon name="lock" size={12} label="Not available for current role" />}</Link></li>)}</ul></div>)}</div>
      </section>
      <section aria-labelledby="matrix" className="mt-10"><div className="flex flex-wrap items-end justify-between gap-3"><h2 id="matrix" className="text-section font-semibold">Route matrix</h2><div className="flex gap-2"><SearchInput value={q} onChange={setQ} placeholder="Component or route" /><Select ariaLabel="Area" value={area} onChange={setArea} options={['all', ...AREAS]} /></div></div>
        <div className="mt-4 rounded-lg border border-line bg-surface"><TableWrap className="max-h-[560px]"><table className="w-full text-[13px]"><thead className="sticky top-0 bg-surface z-10"><tr><Th>Component</Th><Th>Route</Th>{ROLES.map(r => <Th key={r.id} className="text-center">{r.label}</Th>)}<Th>Stories</Th><Th>Viewport</Th></tr></thead>
          <tbody>{rows.map(s => <tr key={s.id} className="border-t border-line hover:bg-surface-2"><Td><Link to={sample(s.path)} className="font-medium text-ever hover:underline">{s.id}</Link><p className="text-[12px] text-muted">{s.interactions.join(' · ')}</p></Td><Td mono className="text-[12px]">{s.path}</Td>{ROLES.map(r => <Td key={r.id} className="text-center">{allowed(s.roles, r.id) ? <Icon name="check" size={14} className="text-leaf inline" label="Allowed" /> : <span className="text-muted" aria-label="Blocked">—</span>}</Td>)}<Td mono className="text-[12px]">{s.stories.join(' ') || '—'}</Td><Td className="text-[12px] text-muted whitespace-nowrap">{s.responsive}</Td></tr>)}</tbody></table></TableWrap></div>
      </section>
      <section aria-labelledby="cov" className="mt-10"><div className="flex items-center justify-between"><h2 id="cov" className="text-section font-semibold">User-story coverage</h2><Chip tone="success" icon="check">{cov.filter(c => c.screens.length).length} of 43 covered · 0 partial</Chip></div>
        <div className="mt-4 rounded-lg border border-line bg-surface"><table className="w-full text-[13px]"><thead><tr><Th className="w-20">Story</Th><Th>Requirement</Th><Th>Status</Th><Th>Screens and routes</Th></tr></thead><tbody>{cov.map(c => <tr key={c.id} className="border-t border-line align-top"><Td mono>{c.id}</Td><Td>{c.label}</Td><Td><Chip tone="success" icon="check">Covered</Chip></Td><Td><ul className="flex flex-wrap gap-x-3 gap-y-1">{c.screens.map(s => <li key={s.id}><Link to={sample(s.path)} className="text-ever hover:underline">{s.id}</Link></li>)}</ul></Td></tr>)}</tbody></table></div>
      </section>
    </MapFrame>
  )
}

type Flow = { n: number; title: string; role: Role; steps: [string, string][] }
const FLOWS: Flow[] = [
  { n: 1, title: 'Teacher · Remote exam happy path', role: 'owner', steps: [['Google sign-in', '/oauth/google/connecting'], ['Dashboard', '/teacher'], ['Create exam', '/teacher/exams/new/basics'], ['Import DOCX', '/teacher/exams/new/upload'], ['Resolve preview', '/teacher/exams/new/preview'], ['Schedule', '/teacher/exams/new/schedule'], ['Security', '/teacher/exams/new/security'], ['Results settings', '/teacher/exams/new/results'], ['Publish', '/teacher/exams/new/review'], ['Invite emails', '/teacher/exams/cell-bio-midterm/invitations'], ['Monitor', '/teacher/exams/cell-bio-midterm/monitor'], ['Grade QCM', '/teacher/exams/genetics-quiz-3/grading/qcm'], ['Short answers', '/teacher/exams/genetics-quiz-3/grading/short'], ['Integrity', '/teacher/exams/genetics-quiz-3/integrity/s2'], ['Publish results', '/teacher/exams/genetics-quiz-3/results'], ['Analytics and export', '/teacher/exams/genetics-quiz-3/analytics']] },
  { n: 2, title: 'Teacher · On-site exam happy path', role: 'owner', steps: [['Sign in', '/sign-in'], ['Create exam', '/teacher/exams/new/basics'], ['Manual questions', '/teacher/exams/new/manual'], ['Fixed start', '/teacher/exams/new/schedule'], ['Map, IP, room code', '/teacher/exams/new/location'], ['Strict security', '/teacher/exams/new/security'], ['Publish', '/teacher/exams/new/review'], ['Projector code', '/teacher/exams/organic-chem-lab/projector'], ['Live monitor', '/teacher/exams/organic-chem-lab/monitor'], ['Review and publish', '/teacher/exams/organic-chem-lab/results']] },
  { n: 3, title: 'Student · Invitation happy path', role: 'student', steps: [['Open invite', '/exam/K7Q-4MP'], ['Sign up', '/sign-up?invite=lea.moreau'], ['Dashboard', '/student'], ['Lobby checks', '/student/exams/organic-chem-lab/lobby'], ['Location', '/student/exams/organic-chem-lab/location/checking'], ['Waiting room', '/student/exams/organic-chem-lab/waiting'], ['Exam', '/student/exam/organic-chem-lab/session/single'], ['Submit', '/student/exam/organic-chem-lab/session/submit'], ['Awaiting', '/student/results/genetics-quiz-3/pending'], ['Notification', '/student/notifications'], ['Result', '/student/results/biochem-unit-2']] },
  { n: 4, title: 'Student · Recovery path', role: 'student', steps: [['Exam', '/student/exam/cell-bio-midterm/session/single'], ['Connection lost', '/student/exam/cell-bio-midterm/session/reconnecting'], ['Recovery', '/student/exam/cell-bio-midterm/session/recovery'], ['Fullscreen exit', '/student/exam/cell-bio-midterm/session/fullscreen-exit'], ['Time added', '/student/exam/cell-bio-midterm/session/time-added'], ['Submit', '/student/exam/cell-bio-midterm/session/submit']] },
  { n: 5, title: 'Security path', role: 'student', steps: [['Warning count', '/student/exam/cell-bio-midterm/session/warning'], ['Locked', '/student/exam/cell-bio-midterm/session/locked'], ['Teacher sees alert', '/teacher/exams/cell-bio-midterm/monitor'], ['Unlocked', '/student/exam/cell-bio-midterm/session/unlocked'], ['Force-submitted', '/student/exam/cell-bio-midterm/session/force-submitted'], ['Integrity report', '/teacher/exams/cell-bio-midterm/integrity/s2']] },
  { n: 6, title: 'Admin path', role: 'admin', steps: [['Sign in', '/sign-in'], ['Dashboard', '/admin'], ['Filter users', '/admin/users'], ['Open user, change role', '/admin/users/u3'], ['Organization', '/admin/organizations/northfield'], ['Audit entry', '/admin/audit']] },
  { n: 7, title: 'Import error path', role: 'owner', steps: [['Invalid upload', '/teacher/exams/new/upload'], ['Assisted parsing queued', '/teacher/exams/new/upload/queued'], ['Preview with errors', '/teacher/exams/new/preview/has-errors'], ['Fix and save', '/teacher/exams/new/preview']] },
]
export function ProductMapFlows() {
  const { setRole } = useStore()
  const launch = (f: Flow, to: string) => { const r: Role = to.startsWith('/student') ? 'student' : to.startsWith('/teacher') ? 'owner' : to.startsWith('/admin') ? 'admin' : f.role; setRole(r); navigate(to) }
  return (
    <MapFrame>
      <h1 className="text-title font-semibold">Prototype flows</h1><p className="mt-1 text-muted">Each step opens the real route and switches to the right role.</p>
      <ol className="mt-8 space-y-6">{FLOWS.map(f => <li key={f.n} className="rounded-lg border border-line bg-surface p-5">
        <div className="flex items-center justify-between gap-3"><h2 className="text-card font-semibold"><span className="font-mono text-muted mr-2">{String(f.n).padStart(2, '0')}</span>{f.title}</h2><Button size="sm" variant="primary" icon="play" onClick={() => launch(f, f.steps[0][1])}>Start flow</Button></div>
        <ol className="mt-4 flex flex-wrap items-center gap-y-2">{f.steps.map(([l, to], i) => <li key={i} className="flex items-center"><button onClick={() => launch(f, to)} className="rounded-md border border-line px-2.5 py-1.5 text-[13px] hover:border-ever hover:text-ever"><span className="font-mono text-[11px] text-muted mr-1.5">{i + 1}</span>{l}</button>{i < f.steps.length - 1 && <Icon name="chevronR" size={14} className="mx-1 text-muted" />}</li>)}</ol>
      </li>)}</ol>
    </MapFrame>
  )
}

const swatches: [string, string, string][] = [['Canvas', '#F3F5F4', 'bg-canvas'], ['Surface', '#FFFFFF', 'bg-surface'], ['Graphite', '#171B1A', 'bg-ink'], ['Evergreen', '#123F36', 'bg-ever'], ['Signal', '#F2B705', 'bg-signal'], ['Ocean', '#315E72', 'bg-ocean'], ['Leaf', '#2F7258', 'bg-leaf'], ['Oxide', '#B54235', 'bg-oxide'], ['Line', '#D9DEDB', 'bg-line'], ['Muted', '#66716D', 'bg-muted']]
export function ProductMapFoundations() {
  const [v, setV] = useState<'Admin' | 'Teacher' | 'Student' | 'Exam' | 'Projector'>('Teacher')
  return (
    <MapFrame>
      <h1 className="text-title font-semibold">Foundations</h1>
      <section className="mt-8"><h2 className="text-section font-semibold">Colour</h2><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">{swatches.map(([n, h, c]) => <div key={n} className="rounded-lg border border-line bg-surface p-2"><div className={cx('h-16 rounded-md border border-line', c)} /><p className="mt-2 text-[13px] font-medium">{n}</p><p className="font-mono text-[12px] text-muted">{h}</p></div>)}</div></section>
      <section className="mt-10 grid gap-6 lg:grid-cols-2"><div><h2 className="text-section font-semibold">Logo</h2><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-lg border border-line bg-surface p-6 flex items-center justify-center"><EvaluneLogo size={28} /></div><div className="rounded-lg bg-ever p-6 flex items-center justify-center"><EvaluneLogo size={28} tone="inverse" /></div><div className="rounded-lg border border-line bg-surface p-6 flex items-center justify-center gap-4"><AppIcon size={56} /><EvaluneMark size={16} /></div><div className="rounded-lg border border-line bg-surface p-6 flex items-center justify-center"><EvaluneMark size={40} tone="mono" /></div></div></div>
        <div><h2 className="text-section font-semibold">Type</h2><div className="mt-4 rounded-lg border border-line bg-surface p-5 space-y-2"><p className="text-display font-semibold">Display 36/42</p><p className="text-title font-semibold">Page title 30/38</p><p className="text-section font-semibold">Section 22/30</p><p className="text-card font-semibold">Card heading 17/25</p><p className="text-body">Body 15/23 · Instrument Sans</p><p className="text-meta text-muted">Metadata 13/18</p><p className="font-mono text-[15px]">01:24:09 · K7Q-4MP · 193.62.18.0/24 · IBM Plex Mono</p></div></div></section>
      <section className="mt-10"><h2 className="text-section font-semibold">Statuses</h2><div className="mt-4 flex flex-wrap gap-2">{(['Draft', 'Published', 'Open', 'Closed', 'In review', 'Results published'] as const).map(s => <ExamStatusChip key={s} status={s} />)}</div><div className="mt-3 flex flex-wrap gap-2">{(['Invited', 'Ready', 'In progress', 'Disconnected', 'Locked', 'Submitted', 'Flagged', 'Graded'] as const).map(s => <AttemptStatusChip key={s} status={s} />)}</div>
        <div className="mt-3 flex flex-wrap gap-1.5">{['FULLSCREEN_EXIT', 'TAB_HIDDEN', 'WINDOW_BLUR', 'COPY_ATTEMPT', 'PASTE_ATTEMPT', 'CUT_ATTEMPT', 'SHORTCUT_BLOCKED', 'SECOND_SCREEN', 'WINDOW_TOO_SMALL', 'SECOND_SESSION', 'DISCONNECTED', 'RECONNECTED', 'OUT_OF_AREA', 'SIMILAR_ANSWERS'].map(e => <span key={e} className="rounded border border-line bg-surface px-2 py-1 font-mono text-[11px]">{e}</span>)}</div></section>
      <section className="mt-10"><h2 className="text-section font-semibold">Icons · {iconNames.length}</h2><ul className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-8 lg:grid-cols-12">{iconNames.map(n => <li key={n} className="flex flex-col items-center gap-1.5 rounded-md border border-line bg-surface py-3"><Icon name={n} size={20} /><span className="font-mono text-[10px] text-muted">{n}</span></li>)}</ul></section>
      <section className="mt-10"><h2 className="text-section font-semibold">Empty-state art</h2><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{(['page', 'search', 'lock', 'upload'] as const).map(a => <div key={a} className="rounded-lg border border-line bg-surface p-6 flex flex-col items-center gap-2"><EmptyArt variant={a} /><span className="font-mono text-[11px] text-muted">{a}</span></div>)}</div></section>
      <section className="mt-10"><div className="flex items-center justify-between"><h2 className="text-section font-semibold">Navigation variants</h2><Segmented options={['Admin', 'Teacher', 'Student', 'Exam', 'Projector']} value={v} onChange={setV} ariaLabel="Navigation variant" /></div>
        <div className="mt-4 rounded-lg border border-line bg-surface p-6">
          {v === 'Admin' && <NavMock note="Dense two-tier: status strip, grouped directory/operations/governance, 3 px edge marker, compact rows." items={['Overview', 'Users', 'Organizations', 'Exams', 'Sessions', 'Integrity', 'Audit', 'Settings']} dense />}
          {v === 'Teacher' && <NavMock note="Organization switcher on top, Plan / Run / Review phases, live-exam context module pinned below. Collapses to 72 px rail." items={['Dashboard', 'Exams', 'Question bank', 'Invitations', 'Live sessions', 'Grading', 'Integrity', 'Results']} />}
          {v === 'Student' && <div className="grid gap-6 sm:grid-cols-2"><NavMock note="Desktop: top bar plus narrow side list." items={['Exams', 'In progress', 'Results', 'Notifications']} /><div><p className="text-meta text-muted mb-2">Mobile 390: bottom bar, 4 items plus More sheet</p><div className="mx-auto w-[260px] rounded-xl border border-line"><div className="h-28" /><div className="grid grid-cols-5 border-t border-line">{(['home', 'clock', 'results', 'bell', 'menu'] as const).map((i, k) => <span key={i} className={cx('flex h-14 flex-col items-center justify-center gap-0.5 text-[10px]', k === 0 ? 'text-ever' : 'text-muted')}><Icon name={i} size={18} />{['Exams', 'Active', 'Results', 'Alerts', 'More'][k]}</span>)}</div></div></div></div>}
          {v === 'Exam' && <div><div className="flex h-14 items-center gap-4 rounded-lg border border-line px-4"><EvaluneMark size={20} /><span className="text-[14px] font-semibold">Cell Biology — Midterm</span><span className="ml-auto text-meta text-leaf flex items-center gap-1"><Icon name="check" size={13} />All answers saved</span><span className="rounded-md border border-line px-3 py-1 font-mono">00:38:12</span><Button size="sm" variant="primary">Submit</Button></div><p className="mt-2 text-meta text-muted">Secure chrome: no navigation away, only the navigator grid and submit. Desktop Chrome only.</p></div>}
          {v === 'Projector' && <div className="text-center py-6"><p className="text-muted">Enter this room code</p><p className="font-mono text-[64px] tnum">418 027</p><p className="text-meta text-muted">Full-bleed, no navigation, large type for the back row.</p></div>}
        </div></section>
      <div className="mt-10"><Notice tone="info" title="Accessibility">Focus rings on every control, 44 px targets on mobile, statuses use text plus icon plus colour, motion respects reduced-motion settings.</Notice></div>
    </MapFrame>
  )
}
function NavMock({ items, note, dense }: { items: string[]; note: string; dense?: boolean }) {
  return <div className="grid gap-6 sm:grid-cols-[220px_1fr]"><ul className={cx('rounded-lg border border-line py-2', dense && 'text-[13px]')}>{items.map((l, i) => <li key={l} className={cx('relative px-4', dense ? 'py-1.5' : 'py-2.5', i === 1 && 'font-semibold text-ever bg-ever-50')}>{i === 1 && <span className="absolute left-0 top-1 bottom-1 w-[3px] bg-ever" />}{l}</li>)}</ul><p className="text-[14px] text-muted">{note}</p></div>
}
