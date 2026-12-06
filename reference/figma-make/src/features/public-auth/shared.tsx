import { useEffect, useRef, useState } from 'react'
import { RoleShell } from '../../components/shells'
import { Avatar, Button, Chip, Confirm, Dot, EmptyState, Field, Input, Notice, PageHeader, Panel, Progress, Segmented, cx, SearchInput, IconButton } from '../../components/ui'
import Icon, { type IconName } from '../../foundations/Icons'
import { FortyTwoMark, GoogleMark } from '../../foundations/Logo'
import { navigate } from '../../lib/router'
import { useStore } from '../../lib/store'
import { studentNotifications } from '../../data/sample'
import { SharedHelp } from './screens'

export function SharedProfile() {
  const { role, notify } = useStore()
  const student = role === 'student'
  const [name, setName] = useState(student ? 'Léa Moreau' : role === 'admin' ? 'Priya Raman' : 'Dr. Amara Okafor')
  const [email, setEmail] = useState(student ? 'lea.moreau@student.northfield.edu' : 'a.okafor@northfield.edu')
  const [linked, setLinked] = useState({ google: !student, ft: student })
  const [dirty, setDirty] = useState(false); const [saving, setSaving] = useState(false)
  const [unlink, setUnlink] = useState<null | 'google' | 'ft'>(null)
  const err = !/^\S+@\S+\.\S+$/.test(email) ? 'Enter a valid email address.' : !name.trim() ? 'Name is required.' : ''
  return (
    <RoleShell>
      <PageHeader title="Profile" desc="How you appear to teachers, students, and colleagues." actions={<Button variant="primary" disabled={!dirty || !!err} loading={saving} onClick={() => { setSaving(true); setTimeout(() => { setSaving(false); setDirty(false); notify({ tone: 'success', title: 'Profile updated', body: 'Name and email saved.' }) }, 600) }}>{dirty ? 'Save changes' : 'Saved'}</Button>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Panel title="Personal details">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Full name" htmlFor="pn" error={!name.trim() ? 'Name is required.' : undefined}><Input id="pn" value={name} onChange={e => { setName(e.target.value); setDirty(true) }} /></Field>
              <Field label="Email" htmlFor="pe" hint="Changing email sends a verification link." error={err && email ? (err.startsWith('Enter') ? err : undefined) : undefined}><Input id="pe" type="email" value={email} onChange={e => { setEmail(e.target.value); setDirty(true) }} /></Field>
              <Field label="Role" hint="Only a platform admin can change roles."><Input value={student ? 'Student' : role === 'admin' ? 'Admin' : 'Teacher'} disabled /></Field>
              {student && <Field label="Student ID" hint="Shown in the exam watermark."><Input value="22B0417" disabled mono /></Field>}
            </div>
          </Panel>
          <Panel title="Sign-in methods">
            <ul className="divide-y divide-line">
              {[['google', 'Google', <GoogleMark key="g" />], ['ft', '42', <FortyTwoMark key="f" />]].map(([k, l, m]) => (
                <li key={k as string} className="flex items-center gap-4 py-3 first:pt-0">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md border border-line">{m}</span>
                  <div className="flex-1"><p className="text-[14px] font-medium">{l as string}</p><p className="text-meta text-muted">{linked[k as 'google'] ? 'Linked · used 2 days ago' : 'Not linked'}</p></div>
                  {linked[k as 'google'] ? <Button size="sm" onClick={() => setUnlink(k as 'google')}>Unlink</Button> : <Button size="sm" onClick={() => { setLinked(s => ({ ...s, [k as string]: true })); notify({ tone: 'success', title: `${l} account linked` }) }}>Link</Button>}
                </li>))}
              <li className="flex items-center gap-4 py-3 last:pb-0"><span className="flex h-9 w-9 items-center justify-center rounded-md border border-line"><Icon name="key" /></span><div className="flex-1"><p className="text-[14px] font-medium">Email and password</p><p className="text-meta text-muted">Last changed 3 Mar 2026</p></div><Button size="sm" onClick={() => navigate('/reset-password')}>Change password</Button></li>
            </ul>
          </Panel>
          <Panel title="Active sessions"><ul className="space-y-3 text-[14px]">{[['Chrome 129 on macOS', 'Paris · this device', true], ['Chrome 129 on Windows', 'Northfield campus · 2 days ago', false]].map(([d, w, cur]) => <li key={d as string} className="flex items-center justify-between"><span><span className="font-medium">{d as string}</span><span className="block text-meta text-muted">{w as string}</span></span>{cur ? <Chip tone="success" icon="check">Current</Chip> : <Button size="sm" variant="tertiary" onClick={() => notify({ tone: 'info', title: 'Session signed out', body: d as string })}>Sign out</Button>}</li>)}</ul></Panel>
        </div>
        <AvatarUploader name={name} />
      </div>
      <Confirm open={!!unlink} onClose={() => setUnlink(null)} title="Unlink sign-in method?" body="You will no longer be able to sign in with this provider. Make sure another method is available." confirmLabel="Unlink" danger onConfirm={() => { setLinked(s => ({ ...s, [unlink!]: false })); notify({ tone: 'success', title: 'Sign-in method removed' }) }} />
    </RoleShell>
  )
}

export function FileUploader({ kind, accept, maxMb, onDone, compact }: { kind: string; accept: string[]; maxMb: number; onDone?: (name: string) => void; compact?: boolean }) {
  const { notify } = useStore()
  const [file, setFile] = useState<{ name: string; size: number } | null>(null)
  const [pct, setPct] = useState(0); const [state, setState] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle'); const [err, setErr] = useState(''); const [over, setOver] = useState(false)
  const t = useRef<number>(0)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => () => clearInterval(t.current), [])
  const start = (name: string, size: number) => {
    const ext = name.split('.').pop()?.toLowerCase() || ''
    if (!accept.includes(ext)) { setFile({ name, size }); setState('error'); setErr(`.${ext} files are not accepted. Use ${accept.map(a => '.' + a).join(', ')}.`); return }
    if (size > maxMb * 1024 * 1024) { setFile({ name, size }); setState('error'); setErr(`File is ${(size / 1048576).toFixed(1)} MB. The limit is ${maxMb} MB.`); return }
    setFile({ name, size }); setState('uploading'); setPct(0); setErr('')
    t.current = window.setInterval(() => setPct(p => { if (p >= 100) { clearInterval(t.current); setState('done'); notify({ tone: 'success', title: 'Upload complete', body: name }); onDone?.(name); return 100 } return p + 12 }), 140)
  }
  const fmt = (b: number) => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB'
  return (
    <div>
      <div onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) start(f.name, f.size) }}
        className={cx('rounded-lg border border-dashed text-center transition-colors duration-150', compact ? 'p-4' : 'p-8', over ? 'border-ever bg-ever-50' : 'border-line-strong bg-surface-2')}>
        <Icon name="upload" size={22} className="mx-auto text-ever" />
        <p className="mt-2 text-[14px] font-medium">Drag a {kind} here, or <button onClick={() => ref.current?.click()} className="text-ever underline underline-offset-2">choose a file</button></p>
        <p className="text-meta text-muted mt-0.5">{accept.map(a => a.toUpperCase()).join(', ')} up to {maxMb} MB</p>
        <input ref={ref} type="file" className="sr-only" accept={accept.map(a => '.' + a).join(',')} onChange={e => { const f = e.target.files?.[0]; if (f) start(f.name, f.size) }} aria-label={`Upload ${kind}`} />
        {!compact && <div className="mt-3 flex justify-center gap-2 text-meta"><button className="text-muted hover:text-ink underline" onClick={() => start('cell-bio-midterm.' + accept[0], 1.4 * 1048576)}>Demo: valid file</button><button className="text-muted hover:text-ink underline" onClick={() => start('scan.pdf', 2e6)}>Demo: wrong type</button><button className="text-muted hover:text-ink underline" onClick={() => start('full-course.' + accept[0], 14.2 * 1048576)}>Demo: too large</button></div>}
      </div>
      {file && <div className={cx('mt-3 flex items-center gap-3 rounded-lg border px-3 py-2.5', state === 'error' ? 'border-oxide/40 bg-oxide-100/40' : 'border-line bg-surface')}>
        <Icon name="file" className={state === 'error' ? 'text-oxide' : 'text-ever'} />
        <div className="flex-1 min-w-0"><p className="text-[14px] font-medium truncate">{file.name}</p>
          {state === 'uploading' && <div className="mt-1.5 flex items-center gap-2"><Progress value={pct} label="Upload progress" /><span className="font-mono text-meta tnum w-10">{pct}%</span></div>}
          {state === 'done' && <p className="text-meta text-leaf flex items-center gap-1"><Icon name="check" size={13} />Uploaded · {fmt(file.size)}</p>}
          {state === 'error' && <p className="text-meta text-oxide">{err}</p>}</div>
        {state === 'uploading' && <IconButton icon="x" label="Cancel upload" onClick={() => { clearInterval(t.current); setFile(null); setState('idle'); notify({ tone: 'info', title: 'Upload cancelled', record: false }) }} />}
        {state === 'error' && <Button size="sm" onClick={() => start('cell-bio-midterm.' + accept[0], 1.4 * 1048576)}>Retry</Button>}
        {state === 'done' && <IconButton icon="trash" tone="danger" label="Delete file" onClick={() => { setFile(null); setState('idle'); notify({ tone: 'success', title: 'File deleted', body: file.name }) }} />}
      </div>}
    </div>
  )
}

function AvatarUploader({ name }: { name: string }) {
  const { notify } = useStore()
  const [src, setSrc] = useState<string | undefined>(); const [pct, setPct] = useState<number | null>(null); const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const pick = (f: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return setErr('Use a PNG, JPG, or WebP image.')
    if (f.size > 2 * 1048576) return setErr('Images must be 2 MB or smaller.')
    setErr(''); const url = URL.createObjectURL(f); let p = 0; setPct(0)
    const t = setInterval(() => { p += 20; setPct(p); if (p >= 100) { clearInterval(t); setPct(null); setSrc(url); notify({ tone: 'success', title: 'Avatar updated' }) } }, 120)
  }
  return (
    <Panel title="Avatar">
      <div className="flex flex-col items-center text-center">
        <div className="relative"><Avatar name={name} size={112} src={src} />{pct !== null && <svg className="absolute inset-0" viewBox="0 0 112 112" aria-label={`Uploading ${pct}%`}><circle cx="56" cy="56" r="54" stroke="var(--evergreen)" strokeWidth="3" fill="none" strokeDasharray={339} strokeDashoffset={339 - (339 * pct) / 100} transform="rotate(-90 56 56)" className="transition-[stroke-dashoffset] duration-200" /></svg>}</div>
        <p className="mt-3 text-meta text-muted">{src ? 'Custom image' : 'Default avatar from your initials'}</p>
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => e.target.files?.[0] && pick(e.target.files[0])} aria-label="Upload avatar" />
        <div className="mt-4 flex gap-2"><Button size="sm" icon="upload" onClick={() => ref.current?.click()}>Upload image</Button>{src && <Button size="sm" variant="tertiary" onClick={() => setConfirm(true)}>Remove</Button>}</div>
        {err && <p className="mt-3 text-meta text-oxide flex items-center gap-1"><Icon name="alert" size={13} />{err}</p>}
        <p className="mt-3 text-meta text-muted">PNG, JPG, or WebP. Square, at least 256 px, up to 2 MB.</p>
      </div>
      <Confirm open={confirm} onClose={() => setConfirm(false)} title="Remove avatar?" body="Your initials will be shown instead." confirmLabel="Remove" danger onConfirm={() => { setSrc(undefined); notify({ tone: 'success', title: 'Avatar removed' }) }} />
    </Panel>
  )
}

const contactsSeed = [
  { name: 'Jonas Lindqvist', email: 'j.lindqvist@northfield.edu', online: true, seen: 'Online' },
  { name: 'Marta Ferreira', email: 'm.ferreira@lisbon-polytechnic.pt', online: false, seen: 'Last seen 2 h ago' },
  { name: 'Rafael Domínguez', email: 'r.dominguez@unimad.es', online: true, seen: 'Online' },
  { name: 'Aiko Tanaka', email: 'aiko.t@kyoto-ia.jp', online: false, seen: 'Last seen yesterday' },
]
export function SharedContacts({ empty }: { empty?: boolean }) {
  const { notify } = useStore()
  const [list, setList] = useState(empty ? [] : contactsSeed)
  const [tab, setTab] = useState<'Contacts' | 'Incoming' | 'Sent'>('Contacts')
  const [q, setQ] = useState(''); const [add, setAdd] = useState(''); const [remove, setRemove] = useState<string | null>(null)
  const [incoming, setIncoming] = useState([{ name: 'Samuel Achebe', email: 's.achebe@northfield.edu' }])
  const [sent, setSent] = useState([{ name: 'Elena Petrova', email: 'e.petrova@northfield.edu' }])
  useEffect(() => { const t = setInterval(() => setList(l => l.map((c, i) => i === 1 ? { ...c, online: !c.online, seen: !c.online ? 'Online' : 'Last seen just now' } : c)), 6000); return () => clearInterval(t) }, [])
  const shown = list.filter(c => c.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <RoleShell>
      <PageHeader title="Contacts" desc="Colleagues you work with across organizations. Presence updates live." />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Panel pad={false}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4"><Segmented options={['Contacts', 'Incoming', 'Sent']} value={tab} onChange={setTab} ariaLabel="Contact lists" />{tab === 'Contacts' && <SearchInput value={q} onChange={setQ} placeholder="Search contacts" className="w-64" />}</div>
          {tab === 'Contacts' && (shown.length ? <ul className="divide-y divide-line">{shown.map(c => <li key={c.email} className="flex items-center gap-3 px-4 h-16"><span className="relative"><Avatar name={c.name} size={36} /><span className={cx('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface transition-colors duration-300', c.online ? 'bg-leaf' : 'bg-line-strong')} /></span><div className="flex-1 min-w-0"><p className="text-[14px] font-medium">{c.name}</p><p className="text-meta text-muted truncate">{c.email}</p></div><Dot online={c.online} label={c.seen} /><IconButton icon="trash" tone="danger" label={`Remove ${c.name}`} onClick={() => setRemove(c.email)} /></li>)}</ul>
            : <EmptyState art="search" title={q ? 'No contacts match' : 'No contacts yet'} body={q ? 'Try a different name.' : 'Add a colleague by email to see when they are online and share exams faster.'} />)}
          {tab === 'Incoming' && (incoming.length ? <ul className="divide-y divide-line">{incoming.map(c => <li key={c.email} className="flex items-center gap-3 px-4 h-16"><Avatar name={c.name} size={36} /><div className="flex-1"><p className="text-[14px] font-medium">{c.name}</p><p className="text-meta text-muted">{c.email}</p></div><Button size="sm" variant="primary" onClick={() => { setIncoming([]); setList(l => [...l, { ...c, online: true, seen: 'Online' }]); notify({ tone: 'success', title: 'Contact added', body: c.name }) }}>Accept</Button><Button size="sm" onClick={() => { setIncoming([]); notify({ tone: 'info', title: 'Request declined' }) }}>Decline</Button></li>)}</ul> : <EmptyState title="No incoming requests" body="Requests from colleagues appear here." />)}
          {tab === 'Sent' && (sent.length ? <ul className="divide-y divide-line">{sent.map(c => <li key={c.email} className="flex items-center gap-3 px-4 h-16"><Avatar name={c.name} size={36} /><div className="flex-1"><p className="text-[14px] font-medium">{c.name}</p><p className="text-meta text-muted">Sent {c.email === 'e.petrova@northfield.edu' ? '3 days ago' : 'just now'}</p></div><Button size="sm" onClick={() => { setSent(s => s.filter(x => x.email !== c.email)); notify({ tone: 'info', title: 'Request cancelled' }) }}>Cancel</Button></li>)}</ul> : <EmptyState title="No pending requests" body="Requests you send appear here until accepted." />)}
        </Panel>
        <Panel title="Add contact"><form onSubmit={e => { e.preventDefault(); if (!add.includes('@')) return; setSent(s => [...s, { name: add.split('@')[0], email: add }]); setAdd(''); notify({ tone: 'success', title: 'Contact request sent', body: add }) }} className="space-y-3"><Field label="Email" htmlFor="ac" hint="They must already have an Evalune account."><Input id="ac" type="email" value={add} onChange={e => setAdd(e.target.value)} placeholder="name@school.edu" /></Field><Button type="submit" variant="primary" icon="userPlus" disabled={!add.includes('@')} className="w-full">Send request</Button></form></Panel>
      </div>
      <Confirm open={!!remove} onClose={() => setRemove(null)} title="Remove contact?" body="They will not be notified. You can add them again later." confirmLabel="Remove" danger onConfirm={() => { setList(l => l.filter(c => c.email !== remove)); notify({ tone: 'success', title: 'Contact removed' }) }} />
    </RoleShell>
  )
}

export function SharedNotifications() {
  const { role, notices, markRead, markAll } = useStore()
  const list = role === 'student' ? [...notices.filter(n => n.id.startsWith('n')), ...studentNotifications] : notices
  const [f, setF] = useState<'All' | 'Unread' | 'Alerts' | 'Updates'>('All')
  const shown = list.filter(n => f === 'All' || (f === 'Unread' ? n.unread : f === 'Alerts' ? n.kind === 'alert' : n.kind !== 'alert'))
  const icons: Record<string, IconName> = { alert: 'alert', update: 'info', invite: 'invite', result: 'results', message: 'message' }
  return (
    <RoleShell>
      <PageHeader title="Notifications" desc="Every create, update, and delete that concerns you." actions={<Button onClick={markAll} icon="check">Mark all as read</Button>} />
      <Panel pad={false}>
        <div className="border-b border-line p-4"><Segmented options={['All', 'Unread', 'Alerts', 'Updates']} value={f} onChange={setF} ariaLabel="Filter notifications" /></div>
        {shown.length ? <ul className="divide-y divide-line">{shown.map(n => <li key={n.id}><button onClick={() => { markRead(n.id); navigate(n.to) }} className="flex w-full items-start gap-4 px-5 py-4 text-left hover:bg-surface-2">
          <Icon name={icons[n.kind]} className={cx('mt-0.5', n.kind === 'alert' ? 'text-oxide' : 'text-ever')} />
          <div className="flex-1"><p className={cx('text-[14px]', n.unread ? 'font-semibold' : '')}>{n.title}</p><p className="text-[14px] text-muted">{n.body}</p></div>
          <span className="text-meta text-muted whitespace-nowrap">{n.time}</span>{n.unread ? <span className="mt-1.5 h-2 w-2 rounded-full bg-ever" aria-label="Unread" /> : <span className="w-2" />}</button></li>)}</ul>
          : <EmptyState title="Nothing here" body="You're up to date. New notifications will appear here." />}
      </Panel>
    </RoleShell>
  )
}
export function SharedFileManager() {
  return (
    <RoleShell>
      <PageHeader title="File states" eyebrow="Reusable component" desc="Avatar, question image, DOCX, CSV, and PDF uploads share the same validation, progress, retry, and delete behaviour." />
      <div className="grid gap-6 lg:grid-cols-2">
        {([['question image', ['png', 'jpg', 'webp'], 5], ['DOCX exam', ['docx'], 10], ['CSV question sheet', ['csv'], 10], ['PDF attachment', ['pdf'], 10]] as const).map(([k, a, m]) => <Panel key={k} title={k[0].toUpperCase() + k.slice(1)}><FileUploader kind={k} accept={[...a]} maxMb={m} /></Panel>)}
      </div>
      <div className="mt-6"><Notice tone="info" title="Storage">Files are stored in the organization's region. Deleting a question image removes it from every draft that uses it.</Notice></div>
    </RoleShell>
  )
}
export function SharedHelpPage() { return <RoleShell><SharedHelp /></RoleShell> }
