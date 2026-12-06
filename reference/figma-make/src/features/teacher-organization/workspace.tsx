import { useMemo, useState } from 'react'
import { TeacherShell } from '../../components/shells'
import { Avatar, Button, Checkbox, Chip, Confirm, Drawer, EmptyState, ExamStatusChip, Field, Input, KPI, KPIRow, LinkButton, Menu, Modal, Notice, PageHeader, Pagination, Panel, Segmented, Select, SearchInput, TableWrap, Td, Th, Textarea, cx, IconButton } from '../../components/ui'
import Icon from '../../foundations/Icons'
import Link, { navigate } from '../../lib/router'
import { useStore } from '../../lib/store'
import { exams, members, questions, type Exam, type ExamStatus } from '../../data/sample'

export function TeacherDashboard({ state }: { state?: 'empty' }) {
  if (state === 'empty') return <TeacherShell><PageHeader title="Welcome, Amara" desc="Your workspace is ready." /><Panel><EmptyState title="Create your first exam" body="Import a DOCX or CSV you already use, or write questions here. Nothing is visible to students until you publish." action={<LinkButton variant="primary" icon="plus" to="/teacher/exams/new">Create exam</LinkButton>} /></Panel></TeacherShell>
  const open = exams.filter(e => e.status === 'Open' || e.status === 'Published')
  return (
    <TeacherShell>
      <PageHeader eyebrow="Thursday 1 October" title="Good morning, Amara" desc="One exam is live. Two short answers need your review." actions={<><LinkButton to="/teacher/questions" icon="bank">Question bank</LinkButton><LinkButton to="/teacher/exams/new" variant="primary" icon="plus">Create exam</LinkButton></>} />
      <KPIRow cols={4}><KPI label="Open and upcoming" value={open.length} icon="calendar" /><KPI label="Drafts" value={2} icon="edit" /><KPI label="Awaiting review" value={59} delta="2 low confidence" tone="warn" icon="grading" /><KPI label="Live alerts" value={3} delta="1 attempt locked" tone="down" icon="shield" /></KPIRow>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Open and upcoming" pad={false} actions={<LinkButton size="sm" variant="tertiary" to="/teacher/exams">All exams</LinkButton>}>
          <ul className="divide-y divide-line">{open.map(e => <li key={e.id} className="grid grid-cols-[1fr_auto] items-center gap-4 px-5 py-4 sm:grid-cols-[1fr_140px_auto]">
            <div className="min-w-0"><Link to={`/teacher/exams/${e.id}`} className="text-[15px] font-semibold hover:underline">{e.title}</Link><p className="text-meta text-muted">{e.date} · {e.window} · {e.type}</p></div>
            <div className="hidden sm:block"><ExamStatusChip status={e.status} /></div>
            {e.status === 'Open' ? <LinkButton size="sm" variant="primary" icon="live" to={`/teacher/exams/${e.id}/monitor`}>Monitor</LinkButton> : <LinkButton size="sm" to={`/teacher/exams/${e.id}/invitations`}>Invitations</LinkButton>}
          </li>)}</ul>
        </Panel>
        <Panel title="Live alerts" pad={false} actions={<span className="flex items-center gap-1.5 text-meta text-leaf"><span className="h-2 w-2 rounded-full bg-leaf anim-pulse" />Live</span>}>
          <ul className="divide-y divide-line">{[['Tomás Rivera', 'FULLSCREEN_EXIT', 'Attempt locked · 3 of 3 warnings', 'error'], ['Ingrid Halvorsen', 'TAB_HIDDEN', '6 s on question 12', 'warning'], ['Kwame Mensah', 'DISCONNECTED', 'No heartbeat for 48 s', 'warning']].map(([n, t, d, tone]) => <li key={n}><Link to="/teacher/exams/cell-bio-midterm/monitor" className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"><Icon name={tone === 'error' ? 'lock' : 'alert'} className={tone === 'error' ? 'text-oxide' : 'text-signal-ink'} /><span className="flex-1 min-w-0"><span className="block text-[14px] font-medium">{n}</span><span className="block text-meta text-muted"><span className="font-mono">{t}</span> · {d}</span></span><Icon name="chevronR" size={14} className="text-muted" /></Link></li>)}</ul>
        </Panel>
        <Panel title="Drafts" pad={false}><ul className="divide-y divide-line">{exams.filter(e => e.status === 'Draft').map(e => <li key={e.id} className="flex items-center gap-3 px-5 h-14"><span className="flex-1 text-[14px] font-medium">{e.title}</span><span className="text-meta text-muted tnum">{e.questions} questions</span><LinkButton size="sm" to="/teacher/exams/new/basics">Continue</LinkButton></li>)}</ul></Panel>
        <Panel title="Recent activity" pad={false}><ul className="divide-y divide-line text-[14px]">{[['09:41', 'Hana Sato submitted Cell Biology — Midterm'], ['09:12', 'You opened Cell Biology — Midterm'], ['Yesterday', 'Jonas Lindqvist published Biochemistry results'], ['Mon', 'Imported 32 questions from cell-bio-midterm.docx']].map(([t, a]) => <li key={a} className="flex gap-4 px-5 py-3"><span className="w-16 font-mono text-meta text-muted">{t}</span>{a}</li>)}</ul></Panel>
        <Panel title="Analytics summary" className="xl:col-span-2"><div className="grid gap-6 sm:grid-cols-3">{[['Genetics Quiz 3', '71%', 'average, 59 submitted'], ['Biochemistry Unit 2', '73.6%', 'average, results published'], ['Microbiology Entry', '96%', 'completion rate']].map(([a, b, c]) => <Link key={a} to="/teacher/analytics" className="group"><p className="text-meta text-muted">{a}</p><p className="font-mono text-[26px] tnum">{b}</p><p className="text-meta text-muted group-hover:text-ever">{c}</p></Link>)}</div></Panel>
      </div>
    </TeacherShell>
  )
}

export function TeacherOnboarding() {
  const [mode, setMode] = useState<'create' | 'join'>('create'); const [name, setName] = useState(''); const [code, setCode] = useState(''); const { notify } = useStore()
  return (
    <TeacherShell>
      <div className="mx-auto max-w-[640px]">
        <PageHeader eyebrow="Getting started" title="Set up your workspace" desc="Exams belong to an organization. Create one for your department, or join with an invite from a colleague." />
        <div className="grid gap-3 sm:grid-cols-2">{([['create', 'Create organization', 'You become its Owner and can invite teachers.', 'org'], ['join', 'Join an organization', 'Paste the invite code from your email.', 'userPlus']] as const).map(([k, t, d, i]) => <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)} className={cx('rounded-xl border p-5 text-left transition-colors', mode === k ? 'border-ever bg-ever-50' : 'border-line bg-surface hover:border-line-strong')}><Icon name={i} className="text-ever" /><p className="mt-3 text-card font-semibold">{t}</p><p className="text-[14px] text-muted">{d}</p></button>)}</div>
        <Panel className="mt-6">{mode === 'create' ? <div className="space-y-4"><Field label="Organization name" htmlFor="on" hint="Students see this on invitations."><Input id="on" value={name} onChange={e => setName(e.target.value)} placeholder="Northfield University — Life Sciences" /></Field><Button variant="primary" disabled={name.trim().length < 3} onClick={() => { notify({ tone: 'success', title: 'Organization created', body: name }); navigate('/teacher/organization/members') }}>Create organization</Button></div>
          : <div className="space-y-4"><Field label="Invite code" htmlFor="ic" error={code && code.length !== 8 ? 'Invite codes have 8 characters.' : undefined}><Input id="ic" mono value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="NFU-4K2Q" maxLength={8} /></Field><Button variant="primary" disabled={code.length !== 8} onClick={() => { notify({ tone: 'success', title: 'Joined Northfield University', body: 'Member role' }); navigate('/teacher') }}>Join organization</Button></div>}</Panel>
      </div>
    </TeacherShell>
  )
}

export function TeacherOrganizationSettings() {
  const { role, notify } = useStore()
  const [name, setName] = useState('Northfield University — Life Sciences'); const [del, setDel] = useState(false)
  if (role !== 'owner') return <TeacherShell><Panel><EmptyState art="lock" title="Only the Owner can change organization settings" body="You are a Member. Ask Dr. Amara Okafor to change the name, members, or defaults." action={<LinkButton to="/teacher">Back to dashboard</LinkButton>} /></Panel></TeacherShell>
  return (
    <TeacherShell>
      <PageHeader eyebrow="Organization" title="Organization settings" actions={<Button variant="primary" onClick={() => notify({ tone: 'success', title: 'Organization updated' })}>Save changes</Button>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Panel title="Details"><div className="grid gap-5 sm:grid-cols-2"><Field label="Name" htmlFor="o1"><Input id="o1" value={name} onChange={e => setName(e.target.value)} /></Field><Field label="Short code" hint="Used in exam links."><Input value="NFU" mono disabled /></Field><div className="sm:col-span-2"><Field label="Description" optional htmlFor="o2"><Textarea id="o2" defaultValue="Department of Life Sciences, undergraduate and graduate courses." /></Field></div></div></Panel>
          <Panel title="Exam defaults"><div className="grid gap-5 sm:grid-cols-3"><Field label="Security level"><Select value="Strict" onChange={() => { }} options={['Standard', 'Strict', 'Maximum']} /></Field><Field label="Timezone"><Select value="Europe/London" onChange={() => { }} options={['Europe/London', 'Europe/Paris', 'UTC']} /></Field><Field label="Result visibility"><Select value="Score only" onChange={() => { }} options={['Score only', 'Per-question correction']} /></Field></div></Panel>
        </div>
        <Panel title="Danger zone" className="border-oxide/30"><p className="text-[14px] text-muted">Deleting removes 86 exams, all results, and pending invitations after a 14-day recovery period.</p><Button variant="danger" icon="trash" className="mt-4" onClick={() => setDel(true)}>Delete organization</Button></Panel>
      </div>
      <Confirm open={del} onClose={() => setDel(false)} danger typeToConfirm="Northfield University — Life Sciences" title="Delete organization?" body="Members lose access immediately. Students keep their published results as PDF receipts." confirmLabel="Delete organization" onConfirm={() => { notify({ tone: 'success', title: 'Organization scheduled for deletion' }); navigate('/teacher/onboarding') }} />
    </TeacherShell>
  )
}

export function TeacherOrganizationMembers() {
  const { role, notify } = useStore()
  const [list, setList] = useState(members); const [invite, setInvite] = useState(false); const [emails, setEmails] = useState('')
  const [rm, setRm] = useState<string | null>(null); const [roleDlg, setRoleDlg] = useState<{ email: string; to: string } | null>(null)
  const owner = role === 'owner'
  return (
    <TeacherShell>
      <PageHeader eyebrow="Organization" title="Members" desc="Owners manage members and settings. Members manage only their own exams and exams shared with them." actions={owner && <Button variant="primary" icon="userPlus" onClick={() => setInvite(true)}>Invite teachers</Button>} />
      {!owner && <div className="mb-4"><Notice tone="info" title="View only">You are a Member. Only the Owner can invite, remove, or change roles.</Notice></div>}
      <Panel pad={false}>
        <TableWrap><thead><tr><Th>Teacher</Th><Th>Role</Th><Th className="text-right">Exams</Th><Th>Joined</Th><Th>State</Th><Th /></tr></thead>
          <tbody>{list.map(m => <tr key={m.email}>
            <Td><span className="flex items-center gap-3"><Avatar name={m.name} size={28} /><span><span className="block font-medium text-ink">{m.name}</span><span className="block text-meta text-muted">{m.email}</span></span></span></Td>
            <Td>{owner && m.role !== 'Owner' && m.state === 'Active' ? <Select ariaLabel={`Role for ${m.name}`} value={m.role} onChange={v => setRoleDlg({ email: m.email, to: v })} options={['Owner', 'Member']} /> : m.role}</Td>
            <Td mono className="text-right">{m.exams}</Td><Td>{m.joined}</Td>
            <Td><Chip tone={m.state === 'Active' ? 'success' : m.state === 'Invite pending' ? 'info' : 'warning'} icon={m.state === 'Active' ? 'check' : 'clock'}>{m.state}</Chip></Td>
            <Td className="text-right">{owner && m.role !== 'Owner' && <Menu trigger={o => <IconButton icon="more" label={`Actions for ${m.name}`} onClick={o} />} items={m.state === 'Active' ? [{ label: 'Remove from organization', icon: 'trash', danger: true, onClick: () => setRm(m.email) }] : [{ label: 'Resend invite', icon: 'send', onClick: () => notify({ tone: 'success', title: 'Invite resent', body: m.email }) }, { label: 'Revoke invite', icon: 'x', danger: true, onClick: () => { setList(l => l.filter(x => x.email !== m.email)); notify({ tone: 'success', title: 'Invite revoked', body: m.email }) } }]} />}</Td>
          </tr>)}</tbody></TableWrap>
      </Panel>
      <Modal open={invite} onClose={() => setInvite(false)} title="Invite teachers" footer={<><Button onClick={() => setInvite(false)}>Cancel</Button><Button variant="primary" disabled={!emails.includes('@')} onClick={() => { const e = emails.split(/[\s,]+/).filter(x => x.includes('@')); setList(l => [...l, ...e.map(x => ({ name: x.split('@')[0], email: x, role: 'Member', exams: 0, joined: '—', state: 'Invite pending' }))]); setInvite(false); setEmails(''); notify({ tone: 'success', title: `${e.length} invite${e.length > 1 ? 's' : ''} sent`, body: 'Invites expire in 7 days.' }) }}>Send invites</Button></>}>
        <Field label="Email addresses" hint="Separate with commas or new lines. New teachers join as Members." htmlFor="ie"><Textarea id="ie" value={emails} onChange={e => setEmails(e.target.value)} placeholder="s.achebe@northfield.edu" /></Field>
      </Modal>
      <Confirm open={!!rm} onClose={() => setRm(null)} danger title="Remove member?" body="Their exams transfer to you as Owner. They keep their Evalune account." confirmLabel="Remove" onConfirm={() => { setList(l => l.filter(x => x.email !== rm)); notify({ tone: 'success', title: 'Member removed', body: rm || '' }) }} />
      <Confirm open={!!roleDlg} onClose={() => setRoleDlg(null)} title={`Make ${roleDlg?.to}?`} body={roleDlg?.to === 'Owner' ? 'Owners can manage members, settings, and delete the organization.' : 'They will only manage their own exams.'} confirmLabel="Change role" onConfirm={() => { setList(l => l.map(x => x.email === roleDlg?.email ? { ...x, role: roleDlg.to } : x)); notify({ tone: 'success', title: 'Organization role changed', body: `${roleDlg?.email} is now ${roleDlg?.to}` }) }} />
    </TeacherShell>
  )
}

const statusActions = (e: Exam): { label: string; to: string }[] => ({
  Draft: [{ label: 'Edit', to: '/teacher/exams/new/basics' }, { label: 'Preview', to: '/teacher/exams/new/review' }],
  Published: [{ label: 'Invitations', to: `/teacher/exams/${e.id}/invitations` }, { label: 'Copy link', to: '' }],
  Open: [{ label: 'Monitor', to: `/teacher/exams/${e.id}/monitor` }, { label: 'Copy link', to: '' }],
  Closed: [{ label: 'Grade', to: `/teacher/exams/${e.id}/grading` }],
  'In review': [{ label: 'Grade', to: `/teacher/exams/${e.id}/grading` }, { label: 'Results', to: `/teacher/exams/${e.id}/results` }],
  'Results published': [{ label: 'Analytics', to: `/teacher/exams/${e.id}/analytics` }],
} as Record<ExamStatus, { label: string; to: string }[]>)[e.status]

export function TeacherExamsIndex({ state }: { state?: 'empty-results' }) {
  const { role, notify } = useStore()
  const [q, setQ] = useState(state ? 'thermodynamics' : ''); const [st, setSt] = useState('All statuses'); const [ty, setTy] = useState('All types'); const [own, setOwn] = useState(role === 'member' ? 'Mine' : 'All owners')
  const [view, setView] = useState<'List' | 'Grid'>('List'); const [sort, setSort] = useState<'title' | 'date'>('date'); const [page, setPage] = useState(1)
  const [saved, setSaved] = useState(false); const [del, setDel] = useState<string | null>(null)
  const rows = useMemo(() => exams.filter(e => (st === 'All statuses' || e.status === st) && (ty === 'All types' || e.type === ty) && (own !== 'Mine' || e.owner === 'Dr. Amara Okafor') && (e.title + e.course).toLowerCase().includes(q.toLowerCase())).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : 0), [q, st, ty, own, sort])
  const clear = () => { setQ(''); setSt('All statuses'); setTy('All types'); setOwn('All owners') }
  const run = (e: Exam, a: { label: string; to: string }) => a.to ? navigate(a.to) : (navigator.clipboard?.writeText(`https://evalune.app/exam/${e.code}`), notify({ tone: 'success', title: 'Link copied', body: `evalune.app/exam/${e.code}`, record: false }))
  return (
    <TeacherShell>
      <PageHeader eyebrow="Plan" title="Exams" actions={<LinkButton variant="primary" icon="plus" to="/teacher/exams/new">Create exam</LinkButton>} />
      <Panel pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <SearchInput value={q} onChange={setQ} placeholder="Search title or course" className="w-64" />
          <Select ariaLabel="Status" value={st} onChange={setSt} options={['All statuses', 'Draft', 'Published', 'Open', 'Closed', 'In review', 'Results published']} />
          <Select ariaLabel="Type" value={ty} onChange={setTy} options={['All types', 'Remote', 'On-site']} />
          <Select ariaLabel="Owner" value={own} onChange={setOwn} options={['All owners', 'Mine', 'Shared with me']} />
          <Select ariaLabel="Sort" value={sort === 'date' ? 'Newest first' : 'Title A–Z'} onChange={v => setSort(v === 'Title A–Z' ? 'title' : 'date')} options={['Newest first', 'Title A–Z']} />
          <Button variant="tertiary" size="sm" onClick={() => { setSaved(true); notify({ tone: 'success', title: 'Filter saved', body: 'Available under Saved filters.', record: false }) }}>{saved ? 'Saved' : 'Save filter'}</Button>
          <div className="ml-auto"><Segmented options={['List', 'Grid']} value={view} onChange={setView} ariaLabel="View" /></div>
        </div>
        {rows.length === 0 ? <EmptyState art="search" title={`No exams match “${q}”`} body="Check the spelling or clear filters to see all 8 exams." action={<Button onClick={clear}>Clear filters</Button>} /> : view === 'List' ?
          <TableWrap className="max-h-[620px]"><thead><tr><Th>Exam</Th><Th>Status</Th><Th>Type</Th><Th>Date</Th><Th className="text-right">Questions</Th><Th className="text-right">Submitted</Th><Th>Owner</Th><Th /></tr></thead>
            <tbody>{rows.map(e => <tr key={e.id} className="hover:bg-surface-2">
              <Td><Link to={`/teacher/exams/${e.id}`} className="font-medium text-ink hover:underline">{e.title}</Link><span className="block text-meta text-muted">{e.group}</span></Td>
              <Td><ExamStatusChip status={e.status} /></Td><Td>{e.type}</Td><Td>{e.date}</Td><Td mono className="text-right">{e.questions}</Td><Td mono className="text-right">{e.students ? `${e.submitted}/${e.students}` : '—'}</Td><Td>{e.owner}</Td>
              <Td className="text-right"><span className="inline-flex items-center gap-1">{statusActions(e).slice(0, 1).map(a => <Button key={a.label} size="sm" onClick={() => run(e, a)}>{a.label}</Button>)}
                <Menu trigger={o => <IconButton icon="more" label={`More actions for ${e.title}`} onClick={o} />} items={[...statusActions(e).slice(1).map(a => ({ label: a.label, onClick: () => run(e, a) })), { label: 'Duplicate', icon: 'duplicate', onClick: () => notify({ tone: 'success', title: 'Exam duplicated', body: `${e.title} (copy) saved as Draft` }) }, { label: 'Analytics', icon: 'analytics', onClick: () => navigate(`/teacher/exams/${e.id}/analytics`) }, { label: e.status === 'Draft' ? 'Delete' : 'Archive', icon: 'trash', danger: true, onClick: () => setDel(e.title) }]} /></span></Td>
            </tr>)}</tbody></TableWrap>
          : <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">{rows.map(e => <Link key={e.id} to={`/teacher/exams/${e.id}`} className="rounded-lg border border-line p-4 hover:border-line-strong transition-colors"><div className="flex items-center justify-between"><ExamStatusChip status={e.status} /><span className="font-mono text-meta text-muted">{e.code}</span></div><p className="mt-3 text-card font-semibold">{e.title}</p><p className="text-meta text-muted">{e.date} · {e.duration} min · {e.type}</p><p className="mt-3 text-meta text-muted tnum">{e.questions} questions · {e.points} points</p></Link>)}</div>}
        <Pagination page={page} pages={1} onPage={setPage} total={rows.length} label="exams" />
      </Panel>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Archive exam?" body={`${del} will be hidden from lists. Results stay available to students.`} confirmLabel="Archive" onConfirm={() => notify({ tone: 'success', title: 'Exam archived', body: del || '' })} />
    </TeacherShell>
  )
}

export function TeacherQuestionBank() {
  const { notify } = useStore()
  const [q, setQ] = useState(''); const [type, setType] = useState('All types'); const [diff, setDiff] = useState('All difficulties'); const [tag, setTag] = useState('All tags')
  const [sort, setSort] = useState<'n' | 'points'>('n'); const [sel, setSel] = useState<number[]>([]); const [prev, setPrev] = useState<number | null>(null); const [page, setPage] = useState(1)
  const bank = questions.filter(x => x.text)
  const rows = bank.filter(x => (type === 'All types' || x.type === type) && (diff === 'All difficulties' || x.difficulty === diff) && (tag === 'All tags' || x.tags.includes(tag)) && x.text.toLowerCase().includes(q.toLowerCase())).sort((a, b) => sort === 'points' ? b.points - a.points : a.n - b.n)
  const p = bank.find(x => x.n === prev)
  return (
    <TeacherShell>
      <PageHeader eyebrow="Plan" title="Question bank" desc="412 questions across your exams. Reuse them without retyping." actions={<LinkButton icon="plus" to="/teacher/exams/new/manual">New question</LinkButton>} />
      <Panel pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <SearchInput value={q} onChange={setQ} placeholder="Search question text" className="w-64" />
          <Select ariaLabel="Type" value={type} onChange={setType} options={['All types', 'Single choice', 'Multiple choice', 'Short answer']} />
          <Select ariaLabel="Difficulty" value={diff} onChange={setDiff} options={['All difficulties', 'Easy', 'Medium', 'Hard']} />
          <Select ariaLabel="Tag" value={tag} onChange={setTag} options={['All tags', 'Organelles', 'Membranes', 'Transport', 'Cytoskeleton', 'Cell types']} />
          <Select ariaLabel="Exam" value="All exams" onChange={() => { }} options={['All exams', 'Cell Biology — Midterm', 'Genetics Quiz 3: Linkage']} />
          {sel.length > 0 && <Button size="sm" variant="primary" className="ml-auto" icon="plus" onClick={() => { notify({ tone: 'success', title: `${sel.length} questions added`, body: 'Added to Ecology Final Examination (Draft)' }); setSel([]) }}>Add {sel.length} to exam</Button>}
        </div>
        <TableWrap><thead><tr><Th className="w-10"><Checkbox checked={sel.length === rows.length && rows.length > 0} onChange={v => setSel(v ? rows.map(r => r.n) : [])} /></Th><Th>Question</Th><Th>Type</Th><Th>Tags</Th><Th>Difficulty</Th><Th sort dir={sort === 'points' ? 'desc' : null} onSort={() => setSort(sort === 'points' ? 'n' : 'points')} className="text-right">Points</Th><Th /></tr></thead>
          <tbody>{rows.map(r => <tr key={r.n} className="hover:bg-surface-2"><Td><Checkbox checked={sel.includes(r.n)} onChange={v => setSel(s => v ? [...s, r.n] : s.filter(x => x !== r.n))} /></Td>
            <Td className="w-[44%] min-w-[260px] max-w-[420px] !whitespace-normal py-2.5"><button onClick={() => setPrev(r.n)} title={r.text} className="line-clamp-2 !whitespace-normal break-words text-left text-[14px] leading-snug text-ink [overflow-wrap:anywhere] hover:underline">{r.text}</button></Td><Td>{r.type}</Td><Td>{r.tags.map(t => <span key={t} className="mr-1 text-meta text-muted">#{t}</span>)}</Td><Td>{r.difficulty}</Td><Td mono className="text-right">{r.points}</Td>
            <Td className="text-right"><Menu trigger={o => <IconButton icon="more" label="Question actions" onClick={o} />} items={[{ label: 'Preview', icon: 'eye', onClick: () => setPrev(r.n) }, { label: 'Edit', icon: 'edit', onClick: () => navigate('/teacher/exams/new/manual') }, { label: 'Duplicate', icon: 'duplicate', onClick: () => notify({ tone: 'success', title: 'Question duplicated' }) }]} /></Td></tr>)}</tbody></TableWrap>
        {!rows.length && <EmptyState art="search" title="No questions match" body="Try fewer filters." />}
        <Pagination page={page} pages={3} onPage={setPage} total={412} label="questions" />
      </Panel>
      <Drawer open={!!p} onClose={() => setPrev(null)} title="Preview as student" sub={p && `${p.type} · ${p.points} pt`} footer={<Button variant="primary" onClick={() => { notify({ tone: 'success', title: 'Question added to exam' }); setPrev(null) }}>Add to exam</Button>}>
        {p && <div><p className="text-body font-medium">{p.text}</p>{p.options ? <ul className="mt-4 space-y-2">{p.options.map((o, i) => <li key={o} className="flex items-center gap-3 rounded-lg border border-line px-3 h-11 text-[14px]"><span className="font-mono text-meta text-muted">{String.fromCharCode(65 + i)}</span>{o}</li>)}</ul> : <div className="mt-4 h-28 rounded-lg border border-line bg-surface-2" />}</div>}
      </Drawer>
    </TeacherShell>
  )
}

/* Role-scope index pages from sidebar */
function ScopedList({ title, eyebrow, desc, filter, action }: { title: string; eyebrow: string; desc: string; filter: (e: Exam) => boolean; action: (e: Exam) => [string, string] }) {
  const rows = exams.filter(filter)
  return <TeacherShell><PageHeader eyebrow={eyebrow} title={title} desc={desc} /><Panel pad={false}>{rows.length ? <ul className="divide-y divide-line">{rows.map(e => { const [l, t] = action(e); return <li key={e.id} className="flex flex-wrap items-center gap-4 px-5 py-4"><div className="flex-1 min-w-0"><p className="text-[15px] font-semibold">{e.title}</p><p className="text-meta text-muted">{e.date} · {e.submitted}/{e.students} submitted</p></div><ExamStatusChip status={e.status} /><LinkButton size="sm" to={t}>{l}</LinkButton></li> })}</ul> : <EmptyState title="Nothing to show" body="Exams appear here as they reach this stage." />}</Panel></TeacherShell>
}
export const TeacherInvitationsIndex = () => <ScopedList eyebrow="Run" title="Invitations" desc="Manage who can join each published or open exam." filter={e => ['Published', 'Open'].includes(e.status)} action={e => ['Manage', `/teacher/exams/${e.id}/invitations`]} />
export const TeacherLiveSessions = () => <ScopedList eyebrow="Run" title="Live sessions" desc="Exams open right now or starting today." filter={e => ['Open', 'Published'].includes(e.status)} action={e => e.status === 'Open' ? ['Open monitor', `/teacher/exams/${e.id}/monitor`] : ['Projector code', `/teacher/exams/${e.id}/projector`]} />
export const TeacherGradingIndex = () => <ScopedList eyebrow="Review" title="Grading" desc="2 answers need review in Genetics Quiz 3." filter={e => ['Open', 'Closed', 'In review'].includes(e.status)} action={e => ['Grade', `/teacher/exams/${e.id}/grading`]} />
export const TeacherIntegrityIndex = () => <ScopedList eyebrow="Review" title="Integrity" desc="Alerts are evidence to review, not automatic proof." filter={e => ['Open', 'In review'].includes(e.status)} action={e => ['Review alerts', `/teacher/exams/${e.id}/integrity/s2`]} />
export const TeacherResultsIndex = () => <ScopedList eyebrow="Review" title="Results" desc="Publish results once grading and integrity decisions are complete." filter={e => ['In review', 'Results published', 'Closed'].includes(e.status)} action={e => ['Results', `/teacher/exams/${e.id}/results`]} />
export const TeacherAnalyticsIndex = () => <ScopedList eyebrow="Review" title="Analytics" desc="Choose an exam, or compare across exams in the analytics dashboard." filter={e => ['In review', 'Results published', 'Closed'].includes(e.status)} action={e => ['Analytics', `/teacher/exams/${e.id}/analytics`]} />
