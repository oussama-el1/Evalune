import { useMemo, useState } from 'react'
import { AdminShell } from '../../components/shells'
import { Avatar, BarChart, Button, Checkbox, Chip, Confirm, Drawer, EmptyState, ExamStatusChip, KPI, KPIRow, LineChart, LinkButton, Menu, Notice, PageHeader, Pagination, Panel, Segmented, Select, SearchInput, TableWrap, Td, Th, cx, Switch } from '../../components/ui'
import Icon from '../../foundations/Icons'
import Link, { navigate, useRoute } from '../../lib/router'
import { useStore } from '../../lib/store'
import { audit, exams, orgs, users } from '../../data/sample'

const months = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']
export function AdminDashboard() {
  const [range, setRange] = useState<'7 days' | '30 days' | '6 months'>('30 days')
  const k = range === '7 days' ? 0.3 : range === '30 days' ? 1 : 4.6
  return (
    <AdminShell>
      <PageHeader eyebrow="Platform administration" title="Overview" desc="Wednesday 1 October 2026 · 09:52 UTC" actions={<Segmented options={['7 days', '30 days', '6 months']} value={range} onChange={setRange} ariaLabel="Time range" />} />
      <KPIRow cols={5}>
        <KPI label="Total users" value="18,204" delta="+412 this period" icon="users" />
        <KPI label="Active users" value={Math.round(6210 * Math.min(k, 1.6)).toLocaleString()} delta="+6.1%" icon="user" />
        <KPI label="Teachers / Students" value="1,184 / 16,998" icon="exams" />
        <KPI label="Organizations" value="312" delta="+9" icon="org" />
        <KPI label="Published + open exams" value="227" icon="calendar" />
        <KPI label="Attempts today" value="3,941" delta="412 live now" icon="live" />
        <KPI label="Integrity alerts today" value="168" delta="7 escalated" tone="warn" icon="shield" />
        <KPI label="Completion rate" value="96.4%" icon="check" />
        <KPI label="Avg. autosave latency" value="182 ms" icon="clock" />
        <KPI label="Suspended accounts" value="23" tone="down" delta="+2" icon="lock" />
      </KPIRow>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Platform growth" sub="Monthly active accounts"><LineChart label="Platform growth" labels={months} series={[{ name: 'Students', values: [9800, 10400, 8900, 7600, 12800, 16998].map(v => Math.round(v * Math.min(k, 1.2))), color: 'var(--evergreen)' }, { name: 'Teachers', values: [720, 790, 760, 700, 980, 1184].map(v => v * 8), color: 'var(--ocean)', dashed: true }]} /></Panel>
        <Panel title="Alerts by type" sub="Today"><BarChart label="Alerts by type" data={[{ k: 'FS', v: 52 }, { k: 'TAB', v: 41 }, { k: 'BLUR', v: 27 }, { k: 'COPY', v: 19 }, { k: 'DISC', v: 16 }, { k: 'AREA', v: 7, tone: 'var(--oxide)' }, { k: 'SIM', v: 6, tone: 'var(--signal)' }]} /></Panel>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Recent admin activity" pad={false} actions={<LinkButton size="sm" variant="tertiary" to="/admin/audit">View audit</LinkButton>}><AuditList rows={audit.slice(0, 4)} /></Panel>
        <Panel title="Organizations needing attention" pad={false}><ul className="divide-y divide-line">{orgs.filter(o => o.status !== 'Active').map(o => <li key={o.id}><Link to={`/admin/organizations/${o.id}`} className="flex items-center gap-3 px-5 h-14 hover:bg-surface-2"><Icon name="org" className="text-muted" /><span className="flex-1 text-[14px] font-medium">{o.name}</span><Chip tone={o.status === 'Suspended' ? 'error' : 'warning'} icon={o.status === 'Suspended' ? 'lock' : 'clock'}>{o.status}</Chip></Link></li>)}</ul></Panel>
      </div>
    </AdminShell>
  )
}
function AuditList({ rows }: { rows: typeof audit }) {
  return <ul className="divide-y divide-line">{rows.map(a => <li key={a.id} className="grid grid-cols-[150px_1fr_auto] items-center gap-4 px-5 py-3 text-[14px]"><span className="font-mono text-meta text-muted tnum">{a.t}</span><span><span className="font-medium">{a.actor}</span> <span className="text-muted">{a.action.toLowerCase()}</span> <span className="font-medium">{a.target}</span><span className="block text-meta text-muted">{a.detail}</span></span><span className="font-mono text-meta text-muted">{a.id}</span></li>)}</ul>
}

export function AdminUsersList({ state }: { state?: 'loading' | 'empty' }) {
  const [q, setQ] = useState(''); const [role, setRole] = useState('All roles'); const [status, setStatus] = useState('All statuses'); const [prov, setProv] = useState('All providers')
  const [sort, setSort] = useState<{ k: 'name' | 'last'; d: 'asc' | 'desc' }>({ k: 'name', d: 'asc' })
  const [sel, setSel] = useState<string[]>([]); const [page, setPage] = useState(1); const [drawer, setDrawer] = useState<string | null>(null)
  const { notify } = useStore()
  const filtered = useMemo(() => users.filter(u => (role === 'All roles' || u.role === role) && (status === 'All statuses' || u.status === status) && (prov === 'All providers' || u.provider === prov) && (u.name + u.email).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sort.d === 'asc' ? 1 : -1) * a[sort.k].localeCompare(b[sort.k])), [q, role, status, prov, sort])
  const per = 8, pages = Math.max(1, Math.ceil(filtered.length / per)), rows = state === 'empty' ? [] : filtered.slice((page - 1) * per, page * per)
  const u = users.find(x => x.id === drawer)
  const active = [role, status, prov].filter(x => !x.startsWith('All')).length + (q ? 1 : 0)
  return (
    <AdminShell>
      <PageHeader eyebrow="Directory" title="Users" desc="18,204 accounts across all organizations." actions={<Button icon="download" onClick={() => notify({ tone: 'success', title: 'Export ready', body: 'users-2026-10-01.csv', record: false })}>Export CSV</Button>} />
      <Panel pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <SearchInput value={q} onChange={v => { setQ(v); setPage(1) }} placeholder="Search name or email" className="w-72" />
          <Select ariaLabel="Role" value={role} onChange={v => { setRole(v); setPage(1) }} options={['All roles', 'Admin', 'Teacher', 'Student']} />
          <Select ariaLabel="Status" value={status} onChange={setStatus} options={['All statuses', 'Active', 'Suspended', 'Pending verification']} />
          <Select ariaLabel="Provider" value={prov} onChange={setProv} options={['All providers', 'Email', 'Google', '42']} />
          {active > 0 && <Button variant="tertiary" size="sm" onClick={() => { setQ(''); setRole('All roles'); setStatus('All statuses'); setProv('All providers') }}>Clear {active} filter{active > 1 ? 's' : ''}</Button>}
          {sel.length > 0 && <div className="ml-auto flex items-center gap-2 text-meta"><span className="font-medium tnum">{sel.length} selected</span><Button size="sm" onClick={() => { notify({ tone: 'success', title: `${sel.length} users exported` }); setSel([]) }}>Export</Button><Button size="sm" variant="danger" onClick={() => { notify({ tone: 'warning', title: `Suspension requires review`, body: 'Open each user to suspend with a reason.' }) }}>Suspend</Button></div>}
        </div>
        <TableWrap className="max-h-[560px]">
          <thead><tr><Th className="w-10"><Checkbox checked={rows.length > 0 && sel.length === rows.length} indeterminate={sel.length > 0} onChange={v => setSel(v ? rows.map(r => r.id) : [])} /></Th><Th sort dir={sort.k === 'name' ? sort.d : null} onSort={() => setSort({ k: 'name', d: sort.d === 'asc' ? 'desc' : 'asc' })}>User</Th><Th>Role</Th><Th>Organizations</Th><Th>Provider</Th><Th sort dir={sort.k === 'last' ? sort.d : null} onSort={() => setSort({ k: 'last', d: sort.d === 'asc' ? 'desc' : 'asc' })}>Last active</Th><Th>Status</Th><Th /></tr></thead>
          <tbody>
            {state === 'loading' ? Array.from({ length: 6 }).map((_, i) => <tr key={i}>{Array.from({ length: 8 }).map((_, j) => <Td key={j}><div className="skeleton h-3.5 w-full max-w-32" /></Td>)}</tr>) :
              rows.map(r => <tr key={r.id} className={cx('cursor-pointer hover:bg-surface-2', sel.includes(r.id) && 'bg-ever-50')} onClick={() => setDrawer(r.id)}>
                <Td><span onClick={e => e.stopPropagation()}><Checkbox checked={sel.includes(r.id)} onChange={v => setSel(s => v ? [...s, r.id] : s.filter(x => x !== r.id))} /></span></Td>
                <Td><span className="flex items-center gap-3"><Avatar name={r.name} size={28} /><span><span className="block font-medium text-ink">{r.name}</span><span className="block text-meta text-muted">{r.email}</span></span></span></Td>
                <Td>{r.role}</Td><Td className="max-w-48 truncate">{r.orgs}</Td><Td>{r.provider}</Td><Td>{r.last}</Td>
                <Td><Chip tone={r.status === 'Active' ? 'success' : r.status === 'Suspended' ? 'error' : 'warning'} icon={r.status === 'Active' ? 'check' : r.status === 'Suspended' ? 'lock' : 'clock'}>{r.status}</Chip></Td>
                <Td><Icon name="chevronR" size={16} className="text-muted" /></Td></tr>)}
          </tbody>
        </TableWrap>
        {state !== 'loading' && rows.length === 0 && <EmptyState art="search" title="No users match these filters" body="Clear filters or search by a different name or email." action={<Button onClick={() => { setQ(''); setRole('All roles') }}>Clear filters</Button>} />}
        <Pagination page={page} pages={pages} onPage={setPage} total={filtered.length} label="users" />
      </Panel>
      <Drawer open={!!u} onClose={() => setDrawer(null)} title={u?.name || ''} sub={u?.email} footer={<><Button onClick={() => setDrawer(null)}>Close</Button><Button variant="primary" onClick={() => navigate(`/admin/users/${u?.id}`)}>Open full profile</Button></>}>
        {u && <dl className="grid grid-cols-2 gap-4 text-[14px]">{[['Role', u.role], ['Provider', u.provider], ['Status', u.status], ['Last active', u.last], ['Organizations', u.orgs]].map(([a, b]) => <div key={a}><dt className="text-meta text-muted">{a}</dt><dd className="mt-0.5 font-medium">{b}</dd></div>)}</dl>}
      </Drawer>
    </AdminShell>
  )
}

export function AdminUserDetail() {
  const { params } = useRoute(); const { notify } = useStore()
  const u = users.find(x => x.id === params.id) || users[3]
  const [role, setRole] = useState(u.role); const [status, setStatus] = useState(u.status)
  const [dlg, setDlg] = useState<null | 'role' | 'suspend' | 'delete'>(null); const [pending, setPending] = useState(u.role)
  return (
    <AdminShell>
      <PageHeader crumbs={[{ label: 'Users', to: '/admin/users' }, { label: u.name }]} title={u.name} desc={u.email}
        actions={<Menu trigger={o => <Button onClick={o} iconRight="chevronD">Actions</Button>} items={[{ label: status === 'Suspended' ? 'Reactivate' : 'Suspend', icon: 'lock', onClick: () => setDlg('suspend') }, { label: 'Delete user', icon: 'trash', danger: true, onClick: () => setDlg('delete') }]} />} />
      <div className="mb-6"><Notice tone="info" title="Changes apply on next page load">Role and status changes take effect the next time this user loads a page or refreshes their session. Active exam attempts are not interrupted.</Notice></div>
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Panel title="Memberships" pad={false}><TableWrap><thead><tr><Th>Organization</Th><Th>Role</Th><Th>Exams</Th><Th>Since</Th></tr></thead><tbody>{u.orgs === '—' ? <tr><Td className="text-muted" >Students are not organization members. They join exams by invitation.</Td></tr> : u.orgs.split(', ').map((o, i) => <tr key={o}><Td><Link to="/admin/organizations/northfield" className="font-medium text-ink hover:underline">{o}</Link></Td><Td>{i === 0 ? 'Owner' : 'Member'}</Td><Td mono>{i === 0 ? 8 : 3}</Td><Td>Jan 2026</Td></tr>)}</tbody></TableWrap></Panel>
          <Panel title="Recent activity" pad={false}><ul className="divide-y divide-line text-[14px]">{[['09:41', 'Signed in with Google'], ['Yesterday', 'Published “Human Anatomy Practical I”'], ['28 Sep', 'Invited 38 students'], ['22 Sep', 'Joined Northfield University as Member']].map(([t, a]) => <li key={a} className="flex gap-6 px-5 py-3"><span className="w-20 font-mono text-meta text-muted">{t}</span>{a}</li>)}</ul></Panel>
        </div>
        <Panel title="Account">
          <div className="flex items-center gap-3"><Avatar name={u.name} size={48} /><div><p className="font-semibold">{u.name}</p><p className="text-meta text-muted">via {u.provider} · last active {u.last}</p></div></div>
          <dl className="mt-5 space-y-4 text-[14px]">
            <div className="flex items-center justify-between"><dt className="text-muted">Role</dt><dd className="flex items-center gap-2"><Select ariaLabel="Change role" value={pending} onChange={v => { setPending(v); if (v !== role) setDlg('role') }} options={['Admin', 'Teacher', 'Student']} /></dd></div>
            <div className="flex items-center justify-between"><dt className="text-muted">Status</dt><dd><Chip tone={status === 'Active' ? 'success' : 'error'} icon={status === 'Active' ? 'check' : 'lock'}>{status}</Chip></dd></div>
            <div className="flex items-center justify-between"><dt className="text-muted">User ID</dt><dd className="font-mono text-meta">{'usr_' + u.id + '8f21c'}</dd></div>
          </dl>
          <div className="mt-6 border-t border-line pt-4 space-y-2"><Button className="w-full" onClick={() => setDlg('suspend')}>{status === 'Suspended' ? 'Reactivate account' : 'Suspend account'}</Button><Button className="w-full" variant="tertiary" onClick={() => navigate('/admin/audit')}>View audit entries</Button></div>
        </Panel>
      </div>
      <Confirm open={dlg === 'role'} onClose={() => { setDlg(null); setPending(role) }} title={`Change role to ${pending}?`} body={<>{u.name} will become a {pending}. {pending === 'Student' && 'Their organization memberships will be suspended.'} The change applies on their next page load.</>} confirmLabel="Change role" onConfirm={() => { setRole(pending); notify({ tone: 'success', title: 'Role changed', body: `${u.name}: ${role} → ${pending}. Logged as AUD-20932.`, action: { label: 'View audit', to: '/admin/audit' } }) }} />
      <Confirm open={dlg === 'suspend'} onClose={() => setDlg(null)} title={status === 'Suspended' ? 'Reactivate account?' : 'Suspend account?'} body={status === 'Suspended' ? 'They can sign in again immediately.' : 'They will be signed out on their next request and cannot sign in. Exams they own stay available to co-owners.'} requireComment={status !== 'Suspended'} confirmLabel={status === 'Suspended' ? 'Reactivate' : 'Suspend'} danger={status !== 'Suspended'} onConfirm={() => { const s = status === 'Suspended' ? 'Active' : 'Suspended'; setStatus(s); notify({ tone: 'success', title: s === 'Active' ? 'Account reactivated' : 'Account suspended', body: u.name, action: { label: 'View audit', to: '/admin/audit' } }) }} />
      <Confirm open={dlg === 'delete'} onClose={() => setDlg(null)} danger typeToConfirm={u.email} title="Delete this user permanently?" body={<>This deletes {u.name}'s account, profile, and contacts. Exam attempts are anonymised and kept for the owning organization. This cannot be undone.</>} confirmLabel="Delete user" onConfirm={() => { notify({ tone: 'success', title: 'User deleted', body: `${u.name} · AUD-20933` }); navigate('/admin/users') }} />
    </AdminShell>
  )
}

export function AdminOrganizationsList() {
  const [q, setQ] = useState(''); const [st, setSt] = useState('All statuses'); const [page, setPage] = useState(1)
  const rows = orgs.filter(o => (st === 'All statuses' || o.status === st) && (o.name + o.owner).toLowerCase().includes(q.toLowerCase()))
  return (
    <AdminShell>
      <PageHeader eyebrow="Directory" title="Organizations" desc="312 organizations · 5 shown in demo data" />
      <Panel pad={false}>
        <div className="flex flex-wrap gap-2 border-b border-line p-3"><SearchInput value={q} onChange={setQ} placeholder="Search organization or owner" className="w-72" /><Select ariaLabel="Status" value={st} onChange={setSt} options={['All statuses', 'Active', 'Suspended', 'Pending']} /></div>
        <TableWrap><thead><tr><Th>Organization</Th><Th>Owner</Th><Th className="text-right">Members</Th><Th className="text-right">Exams</Th><Th>Created</Th><Th>Status</Th></tr></thead>
          <tbody>{rows.map(o => <tr key={o.id} className="cursor-pointer hover:bg-surface-2" onClick={() => navigate(`/admin/organizations/${o.id}`)}><Td><span className="font-medium text-ink">{o.name}</span></Td><Td>{o.owner}</Td><Td mono className="text-right">{o.members}</Td><Td mono className="text-right">{o.exams}</Td><Td>{o.created}</Td><Td><Chip tone={o.status === 'Active' ? 'success' : o.status === 'Suspended' ? 'error' : 'warning'} icon={o.status === 'Active' ? 'check' : o.status === 'Suspended' ? 'lock' : 'clock'}>{o.status}</Chip></Td></tr>)}</tbody></TableWrap>
        {!rows.length && <EmptyState art="search" title="No organizations match" body="Try another search." />}
        <Pagination page={page} pages={1} onPage={setPage} total={rows.length} label="organizations" />
      </Panel>
    </AdminShell>
  )
}

export function AdminOrganizationDetail() {
  const { params } = useRoute(); const { notify } = useStore()
  const o = orgs.find(x => x.id === params.id) || orgs[0]
  const [dlg, setDlg] = useState<null | 'suspend' | 'delete'>(null)
  return (
    <AdminShell>
      <PageHeader crumbs={[{ label: 'Organizations', to: '/admin/organizations' }, { label: o.name }]} title={o.name} desc={`Owner ${o.owner} · created ${o.created}`} actions={<><Button onClick={() => setDlg('suspend')}>{o.status === 'Suspended' ? 'Reactivate' : 'Suspend'}</Button><Button variant="danger" icon="trash" onClick={() => setDlg('delete')}>Delete</Button></>} />
      <KPIRow cols={4}><KPI label="Members" value={o.members} /><KPI label="Exams" value={o.exams} /><KPI label="Attempts (30 days)" value="2,418" /><KPI label="Alerts (30 days)" value="96" tone="warn" delta="4 cancelled attempts" /></KPIRow>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Members" pad={false}><ul className="divide-y divide-line">{users.filter(u => u.role === 'Teacher').slice(0, 4).map((u, i) => <li key={u.id}><Link to={`/admin/users/${u.id}`} className="flex items-center gap-3 px-5 h-14 hover:bg-surface-2"><Avatar name={u.name} size={28} /><span className="flex-1 text-[14px] font-medium">{u.name}</span><span className="text-meta text-muted">{i === 0 ? 'Owner' : 'Member'}</span></Link></li>)}</ul></Panel>
        <Panel title="Recent exams" pad={false}><ul className="divide-y divide-line">{exams.slice(0, 5).map(e => <li key={e.id} className="flex items-center gap-3 px-5 h-14 text-[14px]"><span className="flex-1 truncate font-medium">{e.title}</span><ExamStatusChip status={e.status} /></li>)}</ul></Panel>
        <Panel title="Usage" className="xl:col-span-2"><BarChart label="Attempts per week" data={['W35', 'W36', 'W37', 'W38', 'W39', 'W40'].map((k, i) => ({ k, v: [310, 420, 380, 512, 640, 156][i] }))} height={120} /></Panel>
      </div>
      <Confirm open={dlg === 'suspend'} onClose={() => setDlg(null)} requireComment title="Suspend organization?" body="Members cannot create or publish exams. Open exams continue until their window closes." confirmLabel="Suspend" danger onConfirm={() => notify({ tone: 'success', title: 'Organization suspended', body: o.name })} />
      <Confirm open={dlg === 'delete'} onClose={() => setDlg(null)} typeToConfirm={o.name} title="Delete organization?" body={<>All {o.exams} exams, results, and invitations will be deleted after a 14-day recovery period. Members keep their accounts.</>} confirmLabel="Delete organization" danger onConfirm={() => { notify({ tone: 'success', title: 'Organization scheduled for deletion', body: 'Logged as AUD-20934' }); navigate('/admin/audit') }} />
    </AdminShell>
  )
}

export function AdminPlatformStatistics() {
  const [from, setFrom] = useState('2026-04-01'); const [to, setTo] = useState('2026-09-30')
  return (
    <AdminShell>
      <PageHeader eyebrow="Overview" title="Platform statistics" actions={<div className="flex items-center gap-2 text-meta"><label className="sr-only" htmlFor="sf">From</label><input id="sf" type="date" value={from} onChange={e => setFrom(e.target.value)} className="h-10 rounded-lg border border-line-strong bg-surface px-2 font-mono" /><span className="text-muted">to</span><label className="sr-only" htmlFor="st">To</label><input id="st" type="date" value={to} onChange={e => setTo(e.target.value)} className="h-10 rounded-lg border border-line-strong bg-surface px-2 font-mono" /></div>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="User growth"><LineChart label="User growth" labels={months} series={[{ name: 'New accounts', values: [1200, 1350, 900, 640, 2810, 3104], color: 'var(--evergreen)' }]} /></Panel>
        <Panel title="Organization growth"><LineChart label="Organization growth" labels={months} series={[{ name: 'Organizations', values: [251, 262, 270, 276, 298, 312], color: 'var(--ocean)' }]} /></Panel>
        <Panel title="Exam volume"><BarChart label="Exams per month" data={months.map((k, i) => ({ k, v: [480, 610, 520, 140, 390, 902][i] }))} /></Panel>
        <Panel title="Attempt completion"><BarChart label="Completion rate" unit="%" data={months.map((k, i) => ({ k, v: [95, 96, 94, 97, 96, 96][i], tone: 'var(--leaf)' }))} /></Panel>
        <Panel title="Alert types"><BarChart label="Alert types" data={[['FULLSCREEN_EXIT', 1820], ['TAB_HIDDEN', 1540], ['WINDOW_BLUR', 990], ['COPY_ATTEMPT', 610], ['DISCONNECTED', 540], ['OUT_OF_AREA', 112]].map(([k, v]) => ({ k: (k as string).split('_')[0].slice(0, 5), v: v as number }))} /></Panel>
        <Panel title="Active sessions" sub="Peak concurrent per day"><LineChart label="Active sessions" labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']} series={[{ name: 'Peak sessions', values: [880, 1240, 1410, 1102, 760, 120, 64], color: 'var(--evergreen)' }]} /></Panel>
      </div>
    </AdminShell>
  )
}

export function AdminAuditActivity() {
  const [q, setQ] = useState(''); const [a, setA] = useState('All actions')
  const rows = audit.filter(r => (a === 'All actions' || r.action === a) && (r.actor + r.target + r.id).toLowerCase().includes(q.toLowerCase()))
  return (
    <AdminShell>
      <PageHeader eyebrow="Governance" title="Audit activity" desc="Every admin edit, role change, suspension, and deletion. Entries cannot be edited." />
      <Panel pad={false}>
        <div className="flex flex-wrap gap-2 border-b border-line p-3"><SearchInput value={q} onChange={setQ} placeholder="Search actor, target, or ID" className="w-72" /><Select ariaLabel="Action" value={a} onChange={setA} options={['All actions', 'Changed role', 'Suspended user', 'Reactivated user', 'Deleted organization', 'Edited user']} /></div>
        <TableWrap><thead><tr><Th>Time (UTC)</Th><Th>Entry</Th><Th>Actor</Th><Th>Action</Th><Th>Target</Th><Th>Detail</Th></tr></thead><tbody>{rows.map(r => <tr key={r.id}><Td mono>{r.t}</Td><Td mono>{r.id}</Td><Td>{r.actor}</Td><Td><span className="font-medium text-ink">{r.action}</span></Td><Td>{r.target}</Td><Td className="text-muted">{r.detail}</Td></tr>)}</tbody></TableWrap>
        {!rows.length && <EmptyState art="search" title="No entries" body="Adjust the search or action filter." />}
      </Panel>
    </AdminShell>
  )
}
export function AdminExamsList() {
  return <AdminShell><PageHeader eyebrow="Operations" title="Exams" desc="Read-only view across organizations. Admins cannot take or edit exams." /><Panel pad={false}><TableWrap><thead><tr><Th>Exam</Th><Th>Owner</Th><Th>Type</Th><Th className="text-right">Students</Th><Th>Status</Th></tr></thead><tbody>{exams.map(e => <tr key={e.id}><Td><span className="font-medium text-ink">{e.title}</span></Td><Td>{e.owner}</Td><Td>{e.type}</Td><Td mono className="text-right">{e.students}</Td><Td><ExamStatusChip status={e.status} /></Td></tr>)}</tbody></TableWrap></Panel></AdminShell>
}
export function AdminActiveSessions() {
  return <AdminShell><PageHeader eyebrow="Operations" title="Active sessions" desc="412 students are in an exam right now." /><KPIRow cols={4}><KPI label="Live attempts" value="412" /><KPI label="Disconnected" value="9" tone="warn" /><KPI label="Locked" value="3" tone="down" /><KPI label="Heartbeat p95" value="240 ms" /></KPIRow><Panel className="mt-6" title="By organization" pad={false}><ul className="divide-y divide-line">{orgs.slice(0, 3).map((o, i) => <li key={o.id} className="flex items-center gap-4 px-5 h-14 text-[14px]"><span className="flex-1 font-medium">{o.name}</span><span className="font-mono tnum">{[218, 140, 54][i]} live</span></li>)}</ul></Panel></AdminShell>
}
export function AdminIntegrity() {
  return <AdminShell><PageHeader eyebrow="Operations" title="Integrity" desc="Platform-wide alert volume. Decisions belong to teachers; admins see aggregates only." /><Notice tone="info" title="Evidence, not proof">Admins can escalate abnormal patterns (for example, a spike of OUT_OF_AREA at one site) but cannot change attempt decisions.</Notice><Panel className="mt-6" title="Escalations" pad={false}><ul className="divide-y divide-line text-[14px]">{[['Rheinschule Köln', 'SECOND_SESSION spike · 14 in 1 hour'], ['Northfield University', 'OUT_OF_AREA · 6 students at Hall B'], ['Lisbon Polytechnic', 'DISCONNECTED · campus network outage 09:12']].map(([o, d]) => <li key={o} className="flex items-center gap-3 px-5 h-14"><Icon name="alert" className="text-signal-ink" /><span className="flex-1"><span className="font-medium">{o}</span> · {d}</span><Chip tone="warning" icon="clock">Open</Chip></li>)}</ul></Panel></AdminShell>
}
export function AdminSettings() {
  const [a, setA] = useState(true); const [b, setB] = useState(true); const [c, setC] = useState(false); const { notify } = useStore()
  return <AdminShell><PageHeader eyebrow="Governance" title="Platform settings" /><Panel title="Sign-in providers"><div className="space-y-4 divide-y divide-line"><Switch checked={a} onChange={v => { setA(v); notify({ tone: 'success', title: 'Google sign-in ' + (v ? 'enabled' : 'disabled') }) }} label="Google OAuth" desc="Allow sign-in with Google Workspace and personal accounts." /><div className="pt-4"><Switch checked={b} onChange={v => { setB(v); notify({ tone: 'success', title: '42 sign-in ' + (v ? 'enabled' : 'disabled') }) }} label="42 OAuth" desc="Allow sign-in with 42 intranet accounts." /></div><div className="pt-4"><Switch checked={c} onChange={setC} label="Maintenance mode" desc="Blocks new attempts. Running attempts are allowed to finish." /></div></div></Panel></AdminShell>
}
