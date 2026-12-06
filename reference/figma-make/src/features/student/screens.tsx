import { useEffect, useState, type ReactNode } from 'react'
import { StudentShell } from '../../components/shells'
import { Button, Chip, ExamStatusChip, Input, LinkButton, Notice, PageHeader, Panel, Spinner, Tabs, cx, Field, Progress } from '../../components/ui'
import Icon, { type IconName } from '../../foundations/Icons'
import Link, { navigate, useRoute } from '../../lib/router'
import { useStore } from '../../lib/store'
import { exams, examById, questions, studentNotifications, type Exam } from '../../data/sample'
import { MapRadius } from '../teacher-organization/wizard'

const mine = { upcoming: ['cell-bio-midterm', 'organic-chem-lab', 'anatomy-practical'], progress: ['cell-bio-midterm'], awaiting: ['genetics-quiz-3', 'microbio-entry'], past: ['biochem-unit-2'] }

function ExamRow({ e, cta }: { e: Exam; cta?: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 border-t border-line px-5 py-4 first:border-t-0 sm:flex-row sm:items-center">
      <Link to={`/student/exams/${e.id}`} className="flex-1 min-w-0 group">
        <p className="font-semibold group-hover:text-ever">{e.title}</p>
        <p className="text-meta text-muted flex flex-wrap gap-x-3"><span>{e.course}</span><span className="flex items-center gap-1"><Icon name={e.type === 'Remote' ? 'wifi' : 'pin'} size={12} />{e.type}</span><span>{e.date} · {e.window}</span><span className="font-mono">{e.duration} min</span></p>
      </Link>
      <div className="flex items-center gap-3">{cta}</div>
    </li>
  )
}

export function StudentDashboard({ state }: { state?: 'empty' }) {
  const [tab, setTab] = useState('upcoming')
  const list = state === 'empty' ? [] : (mine as Record<string, string[]>)[tab].map(id => examById(id))
  return (
    <StudentShell>
      <PageHeader eyebrow="Thursday 1 October" title="Good morning, Léa" desc="One exam is open now. Everything else is on schedule." />
      {state !== 'empty' && <section aria-label="Next exam" className="mb-8 grid gap-0 overflow-hidden rounded-xl border border-ever/30 bg-surface md:grid-cols-[1fr_auto]">
        <div className="p-6"><div className="flex items-center gap-2"><ExamStatusChip status="Open" /><span className="text-meta text-muted">Closes 17:00 today</span></div><h2 className="mt-3 text-section font-semibold">Cell Biology — Midterm</h2><p className="text-[14px] text-muted">BIO 214 · Dr. Amara Okafor · 32 questions · 90 minutes · Remote</p></div>
        <div className="flex flex-col justify-center gap-2 border-t border-line bg-ever-50 p-6 md:border-l md:border-t-0"><span className="text-meta text-muted">You have answered 21 of 32</span><LinkButton variant="primary" icon="play" to="/student/exam/cell-bio-midterm/session/single">Resume exam</LinkButton></div>
      </section>}
      <Tabs tabs={[{ id: 'upcoming', label: 'Upcoming', count: 3 }, { id: 'progress', label: 'In progress', count: 1 }, { id: 'awaiting', label: 'Awaiting results', count: 2 }, { id: 'past', label: 'Past', count: 1 }]} value={tab} onChange={setTab} />
      <Panel pad={false} className="mt-4">
        {list.length ? <ul>{list.map(e => <ExamRow key={e.id} e={e} cta={tab === 'past' ? <><span className="font-mono text-[15px] font-semibold tnum">42/50</span><LinkButton size="sm" to={`/student/results/${e.id}`}>View result</LinkButton></> : tab === 'awaiting' ? <Chip tone="info" icon="clock">Awaiting results</Chip> : tab === 'progress' ? <LinkButton size="sm" variant="primary" to="/student/exam/cell-bio-midterm/session/single">Resume</LinkButton> : e.status === 'Open' ? <LinkButton size="sm" variant="primary" to={`/student/exams/${e.id}/lobby`}>Start</LinkButton> : <LinkButton size="sm" to={`/student/exams/${e.id}`}>Details</LinkButton>} />)}</ul>
          : <div className="p-10 text-center"><p className="font-medium">No exams yet</p><p className="mt-1 text-[14px] text-muted">When a teacher invites you, the exam appears here. You can also join with a code.</p><div className="mt-4"><LinkButton to="/exam/K7Q-4MP">Join with a code</LinkButton></div></div>}
      </Panel>
    </StudentShell>
  )
}

export function StudentInProgress() {
  return <StudentShell><PageHeader title="In progress" desc="Answers save automatically. The timer keeps running on the server if you close the tab." /><Panel pad={false}><ul><ExamRow e={exams[0]} cta={<><span className="font-mono text-[15px] tnum">38:12 left</span><LinkButton size="sm" variant="primary" to="/student/exam/cell-bio-midterm/session/single">Resume</LinkButton></>} /></ul></Panel></StudentShell>
}

export function StudentResultsList() {
  return (
    <StudentShell><PageHeader title="Results" />
      <Panel pad={false}><ul>
        <ExamRow e={examById('biochem-unit-2')} cta={<><span className="font-mono font-semibold tnum">42/50</span><Chip tone="success" icon="check">Passed</Chip><LinkButton size="sm" to="/student/results/biochem-unit-2">View</LinkButton></>} />
        <ExamRow e={examById('genetics-quiz-3')} cta={<><Chip tone="info" icon="clock">Awaiting results</Chip><LinkButton size="sm" to="/student/results/genetics-quiz-3/pending">Details</LinkButton></>} />
        <ExamRow e={examById('microbio-entry')} cta={<><Chip icon="eyeOff">Not published</Chip><LinkButton size="sm" to="/student/results/microbio-entry/not-published">Details</LinkButton></>} />
      </ul></Panel>
    </StudentShell>
  )
}

export function StudentNotifications() {
  const [list, setList] = useState(studentNotifications)
  return (
    <StudentShell><PageHeader title="Notifications" actions={<Button size="sm" onClick={() => setList(l => l.map(n => ({ ...n, unread: false })))}>Mark all as read</Button>} />
      <Panel pad={false}><ul>{list.map(n => <li key={n.id} className="border-t border-line first:border-t-0"><button onClick={() => { setList(l => l.map(x => x.id === n.id ? { ...x, unread: false } : x)); navigate(n.to) }} className="flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-surface-2">
        <span className={cx('mt-1.5 h-2 w-2 rounded-full', n.unread ? 'bg-ever' : 'bg-transparent')} aria-label={n.unread ? 'Unread' : undefined} />
        <Icon name={n.kind === 'result' ? 'results' : 'invite'} className="text-ever mt-0.5" /><span className="flex-1"><span className={cx('block', n.unread && 'font-semibold')}>{n.title}</span><span className="text-[14px] text-muted">{n.body}</span></span><span className="text-meta text-muted whitespace-nowrap">{n.time}</span></button></li>)}</ul></Panel>
    </StudentShell>
  )
}

export function StudentExamDetails({ state }: { state?: 'cancelled' }) {
  const { params } = useRoute(); const e = examById(params.id)
  const cancelled = state === 'cancelled'
  return (
    <StudentShell>
      <PageHeader crumbs={[{ label: 'Exams', to: '/student' }, { label: e.title }]} title={e.title} desc={<span className="flex gap-2 items-center">{cancelled ? <Chip tone="error" icon="x">Cancelled</Chip> : <ExamStatusChip status={e.status} />}<span className="text-meta text-muted">{e.course} · {e.owner}</span></span>} />
      {cancelled && <div className="mb-6"><Notice tone="error" title="This exam was cancelled">Dr. Amara Okafor cancelled this sitting on 30 Sep. A new date will be shared by email. Nothing you need to do now.</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Panel title="Before you start"><ul className="space-y-3 text-[14px]">{([['clock', `${e.duration} minutes once you start. The timer keeps running if you leave.`], ['monitor', 'Desktop Chrome, fullscreen, one screen only.'], ['lock', 'Copy, paste, and printing are blocked during the exam.'], ['eye', 'Leaving fullscreen or switching tabs is recorded and shared with your teacher.'], ['shield', 'No camera, microphone, or screen recording is used.'], ...(e.type === 'On-site' ? [['pin', 'You must be in the exam room. Location and a room code are checked.']] : [])] as [IconName, string][]).map(([i, t]) => <li key={t} className="flex gap-3"><Icon name={i} className="text-ever shrink-0" />{t}</li>)}</ul></Panel>
        <Panel title="When"><dl className="space-y-2 text-[14px]"><div className="flex justify-between"><dt className="text-muted">Date</dt><dd>{e.date}</dd></div><div className="flex justify-between"><dt className="text-muted">Window</dt><dd className="font-mono">{e.window}</dd></div><div className="flex justify-between"><dt className="text-muted">Questions</dt><dd className="font-mono">{e.questions}</dd></div></dl>
          <div className="mt-5">{cancelled ? <Button disabled className="w-full">Unavailable</Button> : e.status === 'Open' || e.type === 'On-site' ? <LinkButton variant="primary" className="w-full" to={`/student/exams/${e.id}/lobby`}>Go to lobby</LinkButton> : <Button disabled className="w-full">Opens {e.date}</Button>}</div></Panel>
      </div>
    </StudentShell>
  )
}

type Check = { label: string; state: 'pending' | 'pass' | 'fail'; fix?: string }
export function StudentLobby({ state }: { state?: 'failed' }) {
  const { params } = useRoute(); const e = examById(params.id)
  const [checks, setChecks] = useState<Check[]>([{ label: 'Browser: Chrome 129 on desktop', state: 'pending' }, { label: 'Screen size at least 1280 × 720', state: 'pending' }, { label: 'Single display detected', state: 'pending', fix: 'Disconnect the second monitor, then run the check again.' }, { label: 'Stable connection to Evalune', state: 'pending' }, { label: 'Fullscreen permission', state: 'pending' }])
  const [agree, setAgree] = useState(false)
  const run = (fail: boolean) => { setChecks(c => c.map(x => ({ ...x, state: 'pending' }))); checks.forEach((_, i) => setTimeout(() => setChecks(c => c.map((x, j) => j === i ? { ...x, state: fail && i === 2 ? 'fail' : 'pass' } : x)), 350 * (i + 1))) }
  useEffect(() => run(state === 'failed'), [])
  const ok = checks.every(c => c.state === 'pass')
  return (
    <StudentShell panel={false}>
      <div className="mx-auto max-w-[720px]">
        <PageHeader crumbs={[{ label: e.title, to: `/student/exams/${e.id}` }, { label: 'Lobby' }]} title="System check" desc="We check your setup before the timer starts." />
        <Panel pad={false}><ul>{checks.map(c => <li key={c.label} className="flex items-start gap-3 border-t border-line px-5 py-3.5 first:border-t-0">{c.state === 'pending' ? <Spinner className="text-muted mt-0.5" /> : c.state === 'pass' ? <Icon name="check" className="text-leaf" label="Passed" /> : <Icon name="x" className="text-oxide" label="Failed" />}<div className="flex-1"><p className="text-[14px]">{c.label}</p>{c.state === 'fail' && <p className="text-meta text-oxide">{c.fix}</p>}</div><span className={cx('text-meta', c.state === 'pass' ? 'text-leaf' : c.state === 'fail' ? 'text-oxide' : 'text-muted')}>{c.state === 'pending' ? 'Checking' : c.state === 'pass' ? 'Passed' : 'Failed'}</span></li>)}</ul></Panel>
        {checks.some(c => c.state === 'fail') && <div className="mt-4"><Notice tone="error" title="One check failed" action={<Button size="sm" onClick={() => run(false)}>Check again</Button>}>Fix the issue above to continue. The exam timer has not started.</Notice></div>}
        <Panel className="mt-6" title="Privacy"><p className="text-[14px] text-ink-2">During the exam, Evalune records fullscreen exits, tab and focus changes, blocked shortcuts, and connection events{e.type === 'On-site' ? ', plus whether you passed the location check (not your exact position)' : ''}. Your teacher reviews these and decides any outcome.</p>
          <label className="mt-4 flex min-h-11 items-center gap-3 text-[14px] cursor-pointer"><input type="checkbox" className="h-5 w-5 accent-[var(--evergreen)]" checked={agree} onChange={x => setAgree(x.target.checked)} />I understand the exam rules</label></Panel>
        <div className="mt-6 flex justify-end"><Button variant="primary" size="lg" disabled={!ok || !agree} onClick={() => navigate(e.type === 'On-site' ? `/student/exams/${e.id}/location/checking` : `/student/exams/${e.id}/waiting`)}>{e.type === 'On-site' ? 'Continue to location check' : 'Continue'}</Button></div>
      </div>
    </StudentShell>
  )
}

const LOC: Record<string, { tone: 'info' | 'success' | 'warning' | 'error'; title: string; body: string; icon: IconName; inside?: boolean }> = {
  permission: { tone: 'info', title: 'Allow location access', body: 'Chrome will ask for your location once. Only pass or fail and your distance are stored.', icon: 'pin' },
  checking: { tone: 'info', title: 'Checking your location', body: 'This takes a few seconds. Stay near a window if indoor signal is weak.', icon: 'target' },
  passed: { tone: 'success', title: 'You are inside the exam area', body: 'Hartley Building · 38 m from the centre. Enter the room code next.', icon: 'check', inside: true },
  denied: { tone: 'error', title: 'Location permission denied', body: 'Open Chrome site settings, allow location for evalune.app, then try again. Or ask your teacher to admit you manually.', icon: 'lock' },
  outside: { tone: 'error', title: 'You appear to be outside the exam area', body: 'Your device reports 420 m from Hartley Building. If you are in the room, the signal may be inaccurate. Your teacher has been notified as OUT_OF_AREA.', icon: 'alert', inside: false },
  'wrong-network': { tone: 'error', title: 'Not on the school network', body: 'Connect to the Northfield-Exams Wi-Fi network. Mobile hotspots and VPNs are not accepted.', icon: 'wifiOff' },
  'manual-pending': { tone: 'warning', title: 'Waiting for your teacher', body: 'You asked to be admitted manually. Dr. Amara Okafor can see your request on the live monitor.', icon: 'clock' },
  admitted: { tone: 'success', title: 'Admitted by your teacher', body: 'You can enter the room code and continue.', icon: 'check', inside: true },
}
export function StudentLocationCheck() {
  const { params } = useRoute(); const e = examById(params.id); const s = params.state || 'checking'; const L = LOC[s] || LOC.checking; const { notify } = useStore()
  const [code, setCode] = useState(''); const [codeErr, setCodeErr] = useState('')
  useEffect(() => { if (s === 'checking') { const t = setTimeout(() => navigate(`/student/exams/${e.id}/location/passed`), 2200); return () => clearTimeout(t) } }, [s])
  const can = s === 'passed' || s === 'admitted'
  return (
    <StudentShell panel={false}>
      <div className="mx-auto max-w-[720px]">
        <PageHeader crumbs={[{ label: e.title, to: `/student/exams/${e.id}` }, { label: 'Location check' }]} title="On-site check" desc="Map area, school network, and room code." />
        <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
          <MapRadius radius={150} student={L.inside === undefined ? undefined : L.inside ? { dx: 22, dy: 10, inside: true } : { dx: 150, dy: -70, inside: false }} />
          <div className="space-y-4">
            <Notice tone={L.tone} title={L.title}>{L.body}</Notice>
            {s === 'checking' && <div className="flex items-center gap-2 text-[14px] text-muted"><Spinner />Locating</div>}
            {s === 'permission' && <Button variant="primary" onClick={() => navigate(`/student/exams/${e.id}/location/checking`)}>Allow and check</Button>}
            {['denied', 'outside', 'wrong-network'].includes(s) && <div className="flex flex-wrap gap-2"><Button onClick={() => navigate(`/student/exams/${e.id}/location/checking`)} icon="refresh">Try again</Button><Button variant="tertiary" onClick={() => { notify({ tone: 'info', title: 'Request sent to your teacher', record: false }); navigate(`/student/exams/${e.id}/location/manual-pending`) }}>Ask teacher to admit me</Button></div>}
            {s === 'manual-pending' && <Button variant="tertiary" onClick={() => navigate(`/student/exams/${e.id}/location/admitted`)}>Demo: teacher admits</Button>}
          </div>
        </div>
        <Panel className="mt-6" title="Room code" sub="Shown on the projector. It changes every 60 seconds.">
          <form className="flex flex-wrap items-end gap-3" onSubmit={x => { x.preventDefault(); if (code !== '418 027' && code.replace(' ', '') !== '418027') { setCodeErr('That code does not match. Check the projector, the code may have just changed.'); return } navigate(`/student/exams/${e.id}/waiting`) }}>
            <div className="w-48"><Field label="6-digit code" htmlFor="rc" error={codeErr || undefined}><Input id="rc" mono inputMode="numeric" disabled={!can} value={code} invalid={!!codeErr} onChange={x => { setCode(x.target.value); setCodeErr('') }} placeholder="000 000" className="text-[18px] tracking-[0.2em]" /></Field></div>
            <Button type="submit" variant="primary" disabled={!can || code.replace(/\D/g, '').length < 6}>Continue</Button><span className="text-meta text-muted pb-3">Demo code: <span className="font-mono">418 027</span></span>
          </form>
        </Panel>
        <p className="mt-4 text-meta text-muted">Demo states: {Object.keys(LOC).map(k => <Link key={k} to={`/student/exams/${e.id}/location/${k}`} className="mr-3 underline">{k}</Link>)}</p>
      </div>
    </StudentShell>
  )
}

export function StudentWaitingRoom() {
  const { params } = useRoute(); const e = examById(params.id); const [n, setN] = useState(e.type === 'On-site' ? 45 : 5)
  useEffect(() => { const t = setInterval(() => setN(x => Math.max(0, x - 1)), 1000); return () => clearInterval(t) }, [])
  return (
    <StudentShell panel={false}>
      <div className="mx-auto max-w-[520px] py-10 text-center">
        <p className="text-meta text-muted">{e.title}</p>
        <h1 className="mt-2 text-title font-semibold">{n > 0 ? (e.type === 'On-site' ? 'Waiting for the start' : 'Preparing your exam') : 'Ready'}</h1>
        <p className="mt-6 font-mono text-[56px] font-medium tnum leading-none" aria-live="polite">{String(Math.floor(n / 60)).padStart(2, '0')}:{String(n % 60).padStart(2, '0')}</p>
        <p className="mt-4 text-[14px] text-muted">{e.type === 'On-site' ? 'Everyone in the room starts together at 10:30.' : 'Your countdown of 90 minutes starts when you enter.'} The exam opens in fullscreen.</p>
        <div className="mt-8"><Button variant="primary" size="lg" icon="fullscreen" disabled={n > 0} onClick={() => navigate(`/student/exam/${e.id}/session/single`)}>Enter fullscreen and start</Button></div>
        <p className="mt-6 flex items-center justify-center gap-2 text-meta text-leaf"><Icon name="wifi" size={14} />Connected · server time 10:29:{String(60 - Math.min(n, 59)).padStart(2, '0')}</p>
      </div>
    </StudentShell>
  )
}

export function StudentResultPending({ state }: { state?: 'not-published' }) {
  const { params } = useRoute(); const e = examById(params.id)
  return (
    <StudentShell><div className="mx-auto max-w-[620px] py-8">
      <PageHeader crumbs={[{ label: 'Results', to: '/student/results' }, { label: e.title }]} title={e.title} />
      <Panel><div className="flex gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ocean-100 text-ocean"><Icon name={state ? 'eyeOff' : 'clock'} /></span><div>
        <h2 className="text-card font-semibold">{state ? 'Results will not be shown here' : 'Awaiting results'}</h2>
        <p className="mt-1 text-[14px] text-muted">{state ? 'Your teacher chose not to publish scores for this assessment on Evalune. Contact them directly if you have a question.' : 'Your answers were submitted on Mon 28 Sep at 08:41. Short answers are being graded. You will be notified when results are published.'}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-[14px]"><div><dt className="text-muted">Submission ID</dt><dd className="font-mono">ATT-4F81-22B0417</dd></div><div><dt className="text-muted">Status</dt><dd><Chip tone="info" icon="check">Submitted</Chip></dd></div></dl>
      </div></div></Panel>
    </div></StudentShell>
  )
}

export function StudentResultDetail() {
  const { params } = useRoute(); const e = examById(params.id)
  const per = questions.slice(0, 6).map((q, i) => ({ q, got: [1, 2, 3, 0, 1, 2][i], ok: [true, false, true, false, true, true][i] }))
  return (
    <StudentShell>
      <PageHeader crumbs={[{ label: 'Results', to: '/student/results' }, { label: e.title }]} title={e.title} desc="Published Wed 23 Sep by Jonas Lindqvist" actions={<Button icon="download" onClick={() => window.print()}>Download PDF</Button>} />
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <Panel><p className="text-meta text-muted">Your score</p><p className="mt-1 font-mono text-[44px] font-medium tnum leading-none">42<span className="text-muted text-[24px]">/50</span></p><div className="mt-3"><Progress value={84} label="Score 84%" /></div><div className="mt-4 flex gap-2"><Chip tone="success" icon="check">Passed</Chip><Chip>Class average 36.8</Chip></div>
          <p className="mt-5 border-t border-line pt-4 text-[14px] text-ink-2"><span className="font-medium">Teacher comment.</span> Strong on enzyme kinetics. Revisit allosteric regulation before the final.</p></Panel>
        <Panel title="Per-question correction" pad={false}><ol>{per.map(({ q, got, ok }, i) => <li key={q.n} className="border-t border-line px-5 py-4 first:border-t-0"><div className="flex items-start gap-3"><span className="font-mono text-meta text-muted w-5">{i + 1}</span><div className="flex-1"><p className="text-[14px]">{q.text}</p>{q.options && q.correct?.length ? <p className="mt-1 text-meta text-muted">Correct answer: <span className="text-leaf font-medium">{q.correct.map(c => q.options![c]).join(', ')}</span></p> : null}</div><span className="flex items-center gap-2 whitespace-nowrap">{ok ? <Chip tone="success" icon="check">Correct</Chip> : <Chip tone="error" icon="x">Incorrect</Chip>}<span className="font-mono text-[14px] tnum">{got}/{q.points}</span></span></div></li>)}</ol></Panel>
      </div>
    </StudentShell>
  )
}
