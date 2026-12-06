import { useMemo, useState } from 'react'
import { TeacherShell } from '../../components/shells'
import { AttemptStatusChip, Button, Checkbox, Chip, Confirm, ExamStatusChip, IconButton, KPI, KPIRow, LinkButton, Menu, Notice, PageHeader, Panel, SearchInput, Switch, TableWrap, Tabs, Td, Textarea, Th, cx, Select } from '../../components/ui'
import Icon from '../../foundations/Icons'
import { navigate, useRoute } from '../../lib/router'
import { useStore } from '../../lib/store'
import { examById, liveStudents, questions, type AttemptStatus, type Exam } from '../../data/sample'

export function ExamHeader({ exam, active }: { exam: Exam; active: string }) {
  const { notify } = useStore()
  const tabs = [['overview', 'Overview', ''], ['invitations', 'Invitations', '/invitations'], ['monitor', 'Live monitor', '/monitor'], ['grading', 'Grading', '/grading'], ['results', 'Results', '/results'], ['analytics', 'Analytics', '/analytics']]
  const live = exam.status === 'Open'
  return (
    <>
      <PageHeader crumbs={[{ label: 'Exams', to: '/teacher/exams' }, { label: exam.title }]} title={exam.title}
        desc={<span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted"><ExamStatusChip status={exam.status} /><span className="flex items-center gap-1"><Icon name={exam.type === 'Remote' ? 'wifi' : 'pin'} size={13} />{exam.type}</span><span>{exam.date} · {exam.window}</span><span className="font-mono">{exam.code}</span></span>}
        actions={<>
          {live && <LinkButton variant="primary" icon="live" to={`/teacher/exams/${exam.id}/monitor`}>Open live monitor</LinkButton>}
          {exam.type === 'On-site' && <LinkButton icon="projector" to={`/teacher/exams/${exam.id}/projector`}>Projector</LinkButton>}
          <Menu trigger={o => <IconButton icon="more" label="Exam actions" onClick={o} />} items={[
            { label: 'Edit in builder', icon: 'edit', onClick: () => navigate('/teacher/exams/new/basics'), disabled: live },
            { label: 'Duplicate', icon: 'duplicate', onClick: () => notify({ tone: 'success', title: 'Exam duplicated', body: `${exam.title} (copy) saved as Draft`, to: '/teacher/exams' }) },
            { label: 'Copy exam link', icon: 'link', onClick: () => notify({ tone: 'success', title: 'Link copied', body: `evalune.app/exam/${exam.code}`, record: false }) },
            { label: 'Archive', icon: 'archive', onClick: () => notify({ tone: 'info', title: 'Exam archived', body: exam.title }), disabled: live },
          ]} />
        </>} />
      <div className="mb-6 -mt-2"><Tabs tabs={tabs.map(([id, label]) => ({ id, label, disabled: (id === 'monitor' && !['Open', 'Published'].includes(exam.status)) || (id === 'results' && ['Draft', 'Published', 'Open'].includes(exam.status)) }))} value={active} onChange={id => navigate(`/teacher/exams/${exam.id}${tabs.find(t => t[0] === id)![2]}`)} /></div>
    </>
  )
}

export function TeacherExamOverview() {
  const { params } = useRoute(); const exam = examById(params.id)
  const steps: [string, boolean, string][] = [['Questions saved', true, '/teacher/exams/new/preview'], ['Schedule set', exam.status !== 'Draft', '/teacher/exams/new/schedule'], ['Students invited', exam.students > 0, `/teacher/exams/${exam.id}/invitations`], ['Published', exam.status !== 'Draft', '/teacher/exams/new/review'], ['Attempts graded', ['In review', 'Results published'].includes(exam.status), `/teacher/exams/${exam.id}/grading`], ['Results published', exam.status === 'Results published', `/teacher/exams/${exam.id}/results`]]
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="overview" />
      {exam.status === 'Open' && <div className="mb-6"><Notice tone="warning" title="3 alerts need review" action={<LinkButton size="sm" to={`/teacher/exams/${exam.id}/monitor`}>Review</LinkButton>}>Tomás Rivera is Locked after FULLSCREEN_EXIT. Kwame Mensah is Disconnected.</Notice></div>}
      <KPIRow><KPI label="Invited" value={exam.students} icon="invite" /><KPI label="Submitted" value={`${exam.submitted}/${exam.students}`} icon="check" /><KPI label="Questions" value={exam.questions} icon="bank" /><KPI label="Points" value={exam.points} icon="target" /></KPIRow>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <Panel title="Questions" sub={`${exam.questions} questions · ${exam.points} points`} pad={false} actions={<Button size="sm" variant="tertiary" onClick={() => navigate('/teacher/exams/new/preview')} disabled={exam.status === 'Open'}>Edit</Button>}>
          <ol className="divide-y divide-line">{questions.slice(0, 6).map((q, i) => <li key={q.n} className="flex items-start gap-3 px-5 py-3"><span className="font-mono text-meta text-muted w-5 pt-0.5">{i + 1}</span><span className="flex-1 text-[14px]">{q.text}</span><span className="text-meta text-muted whitespace-nowrap">{q.type} · {q.points} pt</span></li>)}</ol>
        </Panel>
        <div className="space-y-6">
          <Panel title="Progress"><ol className="space-y-3">{steps.map(([l, done, to]) => <li key={l}><button onClick={() => navigate(to)} className="flex w-full items-center gap-3 text-left text-[14px] hover:text-ever"><span className={cx('flex h-6 w-6 items-center justify-center rounded-full border', done ? 'bg-leaf border-leaf text-white' : 'border-line-strong text-muted')}>{done ? <Icon name="check" size={13} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}</span><span className={done ? '' : 'text-muted'}>{l}</span><span className="sr-only">{done ? 'done' : 'not done'}</span></button></li>)}</ol></Panel>
          <Panel title="Settings"><dl className="space-y-2 text-[14px]">{[['Duration', `${exam.duration} min`], ['Security', 'Strict · lock after 3'], ['Navigation', 'Free, shuffled'], ['Results', 'Per-question correction'], ['Group', exam.group]].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="font-medium text-right">{v}</dd></div>)}</dl></Panel>
        </div>
      </div>
    </TeacherShell>
  )
}

type Inv = { email: string; name: string; status: AttemptStatus | 'Pending approval' | 'Revoked' | 'Bounced'; via: 'Email' | 'Link'; sent: string }
const seedInv: Inv[] = [
  ...liveStudents.map(s => ({ email: s.name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(' ', '.') + '@northfield.ac.uk', name: s.name, status: s.status as Inv['status'], via: 'Email' as const, sent: '24 Sep 10:02' })),
  { email: 'f.okonkwo@northfield.ac.uk', name: 'Femi Okonkwo', status: 'Pending approval', via: 'Link', sent: '1 Oct 08:51' },
  { email: 'r.silva@northfield.ac.uk', name: 'Rafael Silva', status: 'Pending approval', via: 'Link', sent: '1 Oct 08:57' },
  { email: 'n.ahmed@northfeild.ac.uk', name: '—', status: 'Bounced', via: 'Email', sent: '24 Sep 10:02' },
]
export function TeacherExamInvitations({ state }: { state?: 'empty' }) {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore()
  const [inv, setInv] = useState<Inv[]>(state === 'empty' ? [] : seedInv)
  const [raw, setRaw] = useState(''); const [linkOn, setLinkOn] = useState(true); const [approval, setApproval] = useState(true)
  const [q, setQ] = useState(''); const [f, setF] = useState('All'); const [sel, setSel] = useState<string[]>([]); const [revoke, setRevoke] = useState<string[] | null>(null)
  const parsed = useMemo(() => {
    const items = raw.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean); const seen = new Set<string>()
    return items.map(e => { const lower = e.toLowerCase(); const dup = seen.has(lower) || inv.some(i => i.email === lower); seen.add(lower); return { e: lower, kind: !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(lower) ? 'invalid' : dup ? 'duplicate' : 'valid' } as const })
  }, [raw, inv])
  const valid = parsed.filter(p => p.kind === 'valid')
  const rows = inv.filter(i => (f === 'All' || i.status === f) && (i.email + i.name).toLowerCase().includes(q.toLowerCase()))
  const set = (emails: string[], status: Inv['status']) => setInv(l => l.map(i => emails.includes(i.email) ? { ...i, status } : i))
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="invitations" />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Panel title="Invite by email" sub="Paste addresses separated by commas, spaces, or new lines.">
          <Textarea aria-label="Email addresses" rows={4} value={raw} onChange={e => setRaw(e.target.value)} placeholder="l.moreau@northfield.ac.uk, t.rivera@northfield.ac.uk" className="font-mono text-[13px]" />
          {parsed.length > 0 && <div className="mt-3"><p className="text-meta text-muted mb-2 tnum">{valid.length} valid · {parsed.filter(p => p.kind === 'invalid').length} invalid · {parsed.filter(p => p.kind === 'duplicate').length} duplicate</p>
            <ul className="flex flex-wrap gap-1.5">{parsed.map((p, i) => <li key={i}><Chip tone={p.kind === 'valid' ? 'success' : p.kind === 'invalid' ? 'error' : 'warning'} icon={p.kind === 'valid' ? 'check' : p.kind === 'invalid' ? 'x' : 'duplicate'}>{p.e}{p.kind !== 'valid' && ` · ${p.kind}`}</Chip></li>)}</ul></div>}
          <div className="mt-4 flex flex-wrap gap-2"><Button variant="primary" icon="send" disabled={!valid.length} onClick={() => { setInv(l => [...valid.map(v => ({ email: v.e, name: '—', status: 'Invited' as const, via: 'Email' as const, sent: 'Just now' })), ...l]); setRaw(''); notify({ tone: 'success', title: `${valid.length} invitation${valid.length > 1 ? 's' : ''} sent`, body: exam.title }) }}>Send {valid.length || ''} invitation{valid.length === 1 ? '' : 's'}</Button><Button icon="upload" onClick={() => setRaw('h.sato@northfield.ac.uk, new.student@northfield.ac.uk\nnot-an-email, k.mensah@northfield.ac.uk new.student@northfield.ac.uk')}>Import CSV</Button><Button variant="tertiary" icon="contacts" onClick={() => navigate('/contacts')}>From contacts</Button></div>
        </Panel>
        <Panel title="Open link">
          <Switch checked={linkOn} onChange={v => { setLinkOn(v); notify({ tone: 'info', title: v ? 'Open link enabled' : 'Open link disabled', record: false }) }} label="Anyone with the link can request to join" />
          <div className={cx('mt-4 space-y-4', !linkOn && 'opacity-40 pointer-events-none')}>
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 p-1.5 pl-3"><span className="flex-1 truncate font-mono text-[13px]">evalune.app/exam/{exam.code}</span><IconButton icon="copy" label="Copy link" onClick={() => notify({ tone: 'success', title: 'Link copied', record: false })} /></div>
            <Switch checked={approval} onChange={setApproval} label="Require my approval" desc="Joiners wait as Pending approval." />
            <Button size="sm" variant="tertiary" icon="refresh" onClick={() => notify({ tone: 'success', title: 'Link regenerated', body: 'The previous link now shows Revoked.' })}>Regenerate link</Button>
          </div>
        </Panel>
      </div>
      <Panel className="mt-6" pad={false} title={`Students · ${inv.length}`} actions={<div className="flex flex-wrap gap-2"><SearchInput value={q} onChange={setQ} placeholder="Search students" /><Select ariaLabel="Filter by status" value={f} onChange={setF} options={['All', 'Invited', 'Pending approval', 'Ready', 'In progress', 'Submitted', 'Bounced', 'Revoked']} /></div>}>
        {sel.length > 0 && <div className="flex items-center gap-2 border-b border-line bg-ever-50 px-5 py-2 text-[14px]"><span className="font-medium">{sel.length} selected</span><Button size="sm" onClick={() => { notify({ tone: 'success', title: `Reminder sent to ${sel.length}` }); setSel([]) }}>Resend</Button><Button size="sm" variant="danger" onClick={() => setRevoke(sel)}>Revoke</Button></div>}
        {!inv.length ? <div className="p-10 text-center"><p className="font-medium">No students invited yet</p><p className="text-[14px] text-muted">Paste emails above or share the open link.</p></div> :
          <TableWrap><table className="w-full text-[14px]"><thead><tr><Th className="w-10"><Checkbox checked={sel.length === rows.length && rows.length > 0} indeterminate={sel.length > 0 && sel.length < rows.length} onChange={v => setSel(v ? rows.map(r => r.email) : [])} /></Th><Th>Student</Th><Th>Status</Th><Th>Via</Th><Th>Sent</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.email} className="border-t border-line hover:bg-surface-2">
              <Td><Checkbox checked={sel.includes(r.email)} onChange={v => setSel(s => v ? [...s, r.email] : s.filter(x => x !== r.email))} /></Td>
              <Td><p className="font-medium">{r.name}</p><p className="font-mono text-[12px] text-muted">{r.email}</p></Td>
              <Td>{r.status === 'Pending approval' ? <Chip tone="warning" icon="clock">Pending approval</Chip> : r.status === 'Revoked' ? <Chip icon="x">Revoked</Chip> : r.status === 'Bounced' ? <Chip tone="error" icon="alert">Bounced</Chip> : <AttemptStatusChip status={r.status} />}</Td>
              <Td className="text-muted">{r.via}</Td><Td mono className="text-muted">{r.sent}</Td>
              <Td className="text-right whitespace-nowrap">{r.status === 'Pending approval' ? <><Button size="sm" variant="success" onClick={() => { set([r.email], 'Invited'); notify({ tone: 'success', title: 'Request approved', body: r.name }) }}>Approve</Button> <Button size="sm" onClick={() => { set([r.email], 'Revoked'); notify({ tone: 'info', title: 'Request denied', body: r.name }) }}>Deny</Button></> : r.status === 'Revoked' ? <Button size="sm" variant="tertiary" onClick={() => set([r.email], 'Invited')}>Restore</Button> : <Menu trigger={o => <IconButton icon="more" label={`Actions for ${r.name}`} onClick={o} />} items={[{ label: 'Resend invitation', icon: 'send', onClick: () => notify({ tone: 'success', title: 'Invitation resent', body: r.email }), disabled: r.status !== 'Invited' && r.status !== 'Bounced' }, { label: 'Revoke', icon: 'x', danger: true, onClick: () => setRevoke([r.email]), disabled: ['In progress', 'Submitted', 'Graded'].includes(r.status) }]} />}</Td>
            </tr>)}</tbody></table></TableWrap>}
      </Panel>
      <Confirm open={!!revoke} onClose={() => setRevoke(null)} danger title={`Revoke ${revoke?.length === 1 ? 'invitation' : revoke?.length + ' invitations'}?`} body="The student can no longer open this exam. Attempts already started are not affected." confirmLabel="Revoke" onConfirm={() => { set(revoke!, 'Revoked'); setSel([]); notify({ tone: 'success', title: 'Invitations revoked' }) }} />
    </TeacherShell>
  )
}
