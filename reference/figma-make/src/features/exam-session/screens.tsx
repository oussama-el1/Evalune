import { useEffect, useState, type ReactNode } from 'react'
import { TeacherShell } from '../../components/shells'
import { AttemptStatusChip, Button, Chip, Confirm, Drawer, IconButton, KPI, KPIRow, LinkButton, Modal, Notice, Panel, SearchInput, Select, Spinner, TableWrap, Td, Textarea, Th, cx } from '../../components/ui'
import { EvaluneMark } from '../../foundations/Logo'
import Icon from '../../foundations/Icons'
import Link, { navigate, useRoute } from '../../lib/router'
import { useStore } from '../../lib/store'
import { examById, integrityEvents, liveStudents, questions, type LiveStudent } from '../../data/sample'
import { ExamHeader } from '../teacher-organization/exam'

/* ---------- Student secure exam ---------- */
export const SESSION_STATES = ['single', 'multiple', 'short', 'submit', 'time-up', 'reconnecting', 'recovery', 'second-session', 'fullscreen-exit', 'warning', 'locked', 'unlocked', 'force-submitted', 'teacher-message', 'time-added', 'privacy', 'desktop-only', 'submitted'] as const
type SS = typeof SESSION_STATES[number]
const fmt = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

function Overlay({ tone = 'neutral', icon, title, children, actions }: { tone?: 'neutral' | 'error' | 'warning' | 'success'; icon: Parameters<typeof Icon>[0]['name']; title: string; children: ReactNode; actions?: ReactNode }) {
  const c = { neutral: 'bg-ocean-100 text-ocean', error: 'bg-oxide-100 text-oxide', warning: 'bg-signal-100 text-signal-ink', success: 'bg-leaf-100 text-leaf' }[tone]
  return <div role="alertdialog" aria-modal="true" aria-labelledby="ov-t" className="fixed inset-0 z-40 flex items-center justify-center bg-canvas/95 p-6 anim-fade"><div className="w-full max-w-[480px] rounded-xl border border-line bg-surface p-8 shadow-[0_24px_60px_-30px_rgba(23,27,26,.35)] anim-pop"><span className={cx('flex h-12 w-12 items-center justify-center rounded-full', c)}><Icon name={icon} size={22} /></span><h2 id="ov-t" className="mt-5 text-section font-semibold">{title}</h2><div className="mt-2 text-[15px] text-ink-2 space-y-2">{children}</div>{actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}</div></div>
}

export function StudentSecureExam() {
  const { params } = useRoute(); const exam = examById(params.id); const st = (params.state || 'single') as SS
  const base = `/student/exam/${exam.id}/session`
  const go = (s: SS) => navigate(`${base}/${s}`)
  const [left, setLeft] = useState(st === 'time-up' ? 0 : 38 * 60 + 12 + (st === 'time-added' ? 600 : 0))
  const [cur, setCur] = useState(st === 'multiple' ? 1 : st === 'short' ? 2 : 0)
  const [ans, setAns] = useState<Record<number, number[] | string>>({ 0: [1], 1: [0, 1], 3: [2], 4: [1], 5: [0], 6: [2], 7: [1] })
  const [flags, setFlags] = useState<number[]>([4])
  const [save, setSave] = useState<'saved' | 'saving' | 'offline' | 'failed'>(st === 'reconnecting' ? 'offline' : 'saved')
  const [pendingSync, setPendingSync] = useState(st === 'reconnecting' ? 2 : 0)
  const [confirm, setConfirm] = useState(st === 'submit')
  useEffect(() => { setCur(st === 'multiple' ? 1 : st === 'short' ? 2 : cur) }, [st])
  useEffect(() => { if (['time-up', 'submitted', 'force-submitted', 'locked', 'second-session'].includes(st)) return; const t = setInterval(() => setLeft(x => Math.max(0, x - 1)), 1000); return () => clearInterval(t) }, [st])
  useEffect(() => { if (st !== 'reconnecting') return; const t = setTimeout(() => { setSave('saving'); setTimeout(() => { setSave('saved'); setPendingSync(0) }, 900) }, 3200); return () => clearTimeout(t) }, [st])
  const qs = questions.slice(0, 8); const q = qs[cur]
  const answered = (i: number) => { const a = ans[i]; return Array.isArray(a) ? a.length > 0 : !!a && a.trim().length > 0 }
  const setA = (v: number[] | string) => { setAns(a => ({ ...a, [cur]: v })); if (save === 'offline') { setPendingSync(p => p + 1); return } setSave('saving'); setTimeout(() => setSave('saved'), 600) }
  const low = left < 300
  const blocked = (e: { preventDefault: () => void }) => e.preventDefault()

  if (st === 'desktop-only') return <div className="min-h-screen bg-canvas flex items-center justify-center p-6"><div className="max-w-[360px] text-center"><EvaluneMark size={36} /><h1 className="mt-6 text-section font-semibold">Use a desktop computer</h1><p className="mt-2 text-[15px] text-muted">Secure exams run only in Chrome on a desktop or laptop with a screen of at least 1280 × 720. Your attempt has not started.</p><div className="mt-6 rounded-lg border border-line bg-surface p-4 text-left text-[14px]"><p className="font-medium">Cell Biology — Midterm</p><p className="text-muted">Open on your computer:</p><p className="mt-1 font-mono">evalune.app/exam/K7Q-4MP</p></div><div className="mt-4"><LinkButton to="/student">Back to dashboard</LinkButton></div></div></div>
  if (st === 'submitted' || st === 'time-up' || st === 'force-submitted') return <div className="min-h-screen bg-canvas flex items-center justify-center p-6"><div className="w-full max-w-[520px] rounded-xl border border-line bg-surface p-8"><span className={cx('flex h-12 w-12 items-center justify-center rounded-full', st === 'force-submitted' ? 'bg-oxide-100 text-oxide' : 'bg-leaf-100 text-leaf')}><Icon name={st === 'force-submitted' ? 'lock' : 'check'} size={22} /></span>
    <h1 className="mt-5 text-section font-semibold">{st === 'time-up' ? 'Time is up. Your answers were submitted.' : st === 'force-submitted' ? 'Your teacher submitted this attempt' : 'Exam submitted'}</h1>
    <p className="mt-2 text-[15px] text-muted">{st === 'force-submitted' ? 'Dr. Amara Okafor ended your attempt at 09:58 after repeated FULLSCREEN_EXIT events. Everything you answered was kept. Your teacher will review the record before grading.' : `All ${Object.keys(ans).length} answers were saved on the server at ${st === 'time-up' ? '10:30:00' : '09:52:14'}. You can close this window.`}</p>
    <dl className="mt-5 rounded-lg bg-surface-2 p-4 text-[14px] grid grid-cols-2 gap-2"><dt className="text-muted">Receipt</dt><dd className="font-mono">ATT-4F81-22B0417</dd><dt className="text-muted">Answered</dt><dd className="font-mono">{Object.keys(ans).length} / 32</dd><dt className="text-muted">Status</dt><dd><Chip tone={st === 'force-submitted' ? 'warning' : 'info'} icon={st === 'force-submitted' ? 'flag' : 'check'}>{st === 'force-submitted' ? 'Flagged' : 'Submitted'}</Chip></dd></dl>
    <div className="mt-6 flex gap-2"><LinkButton variant="primary" to="/student">Back to dashboard</LinkButton><LinkButton to="/student/results/genetics-quiz-3/pending">View status</LinkButton></div></div></div>

  return (
    <div className="min-h-screen bg-canvas select-none" onCopy={blocked} onPaste={blocked} onCut={blocked} onContextMenu={blocked}>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-[0.045]"><div className="absolute -inset-40 rotate-[-24deg] grid grid-cols-4 gap-x-24 gap-y-20 font-mono text-[13px]">{Array.from({ length: 48 }).map((_, i) => <span key={i}>Léa Moreau · 22B0417 · 09:14</span>)}</div></div>
      <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-line bg-surface px-6">
        <EvaluneMark size={22} /><div className="min-w-0"><p className="truncate text-[14px] font-semibold">{exam.title}</p><p className="text-[12px] text-muted">Léa Moreau · 22B0417</p></div>
        <div className="ml-auto flex items-center gap-5">
          <span aria-live="polite" className={cx('flex items-center gap-1.5 text-meta', save === 'saved' ? 'text-leaf' : save === 'saving' ? 'text-muted' : 'text-oxide')}>{save === 'saving' ? <Spinner /> : <Icon name={save === 'saved' ? 'check' : 'wifiOff'} size={14} />}{save === 'saved' ? 'All answers saved' : save === 'saving' ? 'Saving' : `Offline · ${pendingSync} answer${pendingSync === 1 ? '' : 's'} queued`}</span>
          <div className={cx('flex items-center gap-2 rounded-lg border px-3 h-10', low ? 'border-oxide bg-oxide-100 text-oxide' : 'border-line')} role="timer" aria-label={`Time remaining ${fmt(left)}`}><Icon name="timer" size={16} /><span className="font-mono text-[17px] font-medium tnum">{fmt(left)}</span></div>
          <Button variant="primary" onClick={() => setConfirm(true)}>Submit</Button>
        </div>
      </header>
      {st === 'time-added' && <div className="relative z-10 border-b border-leaf/30 bg-leaf-100 px-6 py-2.5 text-[14px] text-leaf flex items-center gap-2 anim-slide"><Icon name="clock" size={16} />Your teacher added 10 minutes. New end time 10:40.</div>}
      {st === 'warning' && <div className="relative z-10 border-b border-signal/50 bg-signal-100 px-6 py-2.5 text-[14px] text-signal-ink flex items-center gap-2 anim-slide"><Icon name="alert" size={16} />Warning 2 of 3: you switched tabs (TAB_HIDDEN). One more and your attempt will be locked.</div>}
      {st === 'privacy' && <div className="relative z-10 border-b border-ocean/30 bg-ocean-100 px-6 py-2.5 text-[14px] text-ocean flex items-center gap-2"><Icon name="shield" size={16} />Recording only fullscreen, focus, shortcut, and connection events. No camera, microphone, or screen capture.</div>}
      <div className="relative z-10 mx-auto grid max-w-[1280px] gap-8 px-6 py-8 grid-cols-[1fr_280px]">
        <main>
          <div className="flex items-center justify-between"><p className="text-meta text-muted">Question <span className="font-mono">{cur + 1}</span> of <span className="font-mono">32</span> · {q.type} · {q.points} pt</p>
            <Button size="sm" variant={flags.includes(cur) ? 'secondary' : 'tertiary'} icon="flag" aria-pressed={flags.includes(cur)} onClick={() => setFlags(f => f.includes(cur) ? f.filter(x => x !== cur) : [...f, cur])}>{flags.includes(cur) ? 'Flagged for review' : 'Flag for review'}</Button></div>
          <h1 className="mt-4 text-[21px] leading-snug font-medium max-w-[720px]">{q.text}</h1>
          {q.type === 'Multiple choice' && <p className="mt-2 text-meta text-muted">Select all that apply. Partial credit is given.</p>}
          <div className="mt-6 max-w-[720px]">
            {q.options ? <ul className="space-y-2" role={q.type === 'Single choice' ? 'radiogroup' : 'group'}>{q.options.map((o, i) => { const a = (ans[cur] as number[]) || []; const on = a.includes(i); return <li key={i}><button role={q.type === 'Single choice' ? 'radio' : 'checkbox'} aria-checked={on} onClick={() => setA(q.type === 'Single choice' ? [i] : on ? a.filter(x => x !== i) : [...a, i])} className={cx('flex w-full min-h-14 items-center gap-4 rounded-lg border px-4 text-left text-[16px] transition-colors', on ? 'border-ever bg-ever-50' : 'border-line bg-surface hover:border-line-strong')}><span className={cx('flex h-5 w-5 shrink-0 items-center justify-center border-2', q.type === 'Single choice' ? 'rounded-full' : 'rounded-[4px]', on ? 'border-ever bg-ever text-white' : 'border-line-strong')}>{on && (q.type === 'Single choice' ? <span className="h-2 w-2 rounded-full bg-white" /> : <Icon name="check" size={12} />)}</span><span className="font-mono text-meta text-muted w-4">{String.fromCharCode(65 + i)}</span>{o}</button></li> })}</ul>
              : <div><textarea aria-label="Your answer" value={(ans[cur] as string) || ''} onChange={e => setA(e.target.value)} onPaste={blocked} rows={8} className="w-full rounded-lg border border-line bg-surface p-4 text-[16px] leading-relaxed focus:border-ever outline-none" placeholder="Write your answer" /><p className="mt-1 text-right text-meta text-muted tnum">{((ans[cur] as string) || '').split(/\s+/).filter(Boolean).length} words · paste disabled</p></div>}
          </div>
          <div className="mt-8 flex max-w-[720px] justify-between"><Button icon="chevronL" disabled={cur === 0} onClick={() => setCur(c => c - 1)}>Previous</Button><Button variant="primary" iconRight="chevronR" onClick={() => cur < qs.length - 1 ? setCur(c => c + 1) : setConfirm(true)}>{cur < qs.length - 1 ? 'Next' : 'Review and submit'}</Button></div>
        </main>
        <aside aria-label="Question navigator" className="h-fit rounded-xl border border-line bg-surface p-4 sticky top-24">
          <p className="text-meta font-medium">Questions</p>
          <ol className="mt-3 grid grid-cols-6 gap-1.5">{Array.from({ length: 32 }).map((_, i) => { const real = i < qs.length; const a = real ? answered(i) : i < 21; return <li key={i}><button disabled={!real} onClick={() => setCur(i)} aria-label={`Question ${i + 1}${a ? ', answered' : ''}${flags.includes(i) ? ', flagged' : ''}`} aria-current={i === cur ? 'step' : undefined} className={cx('relative h-9 w-full rounded-md font-mono text-[12px] border', i === cur ? 'border-ink ring-1 ring-ink' : 'border-line', a ? 'bg-ever text-white border-ever' : 'bg-surface', !real && 'cursor-default')}>{i + 1}{flags.includes(i) && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-signal" />}</button></li> })}</ol>
          <ul className="mt-4 space-y-1 text-[12px] text-muted"><li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-ever" />Answered</li><li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-line" />Not answered</li><li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-signal" />Flagged</li></ul>
          <div className="mt-4 border-t border-line pt-3 text-[12px] text-muted space-y-1"><p className="flex items-center gap-1.5"><Icon name="fullscreen" size={13} />Fullscreen required</p><p className="flex items-center gap-1.5"><Icon name="lock" size={13} />Copy and paste blocked</p></div>
        </aside>
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Submit your exam?" footer={<><Button onClick={() => setConfirm(false)}>Keep working</Button><Button variant="primary" onClick={() => go('submitted')}>Submit exam</Button></>}>
        <p className="text-[15px]">You cannot change answers after submitting.</p>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-center"><div className="rounded-lg bg-surface-2 p-3"><dt className="text-meta text-muted">Answered</dt><dd className="font-mono text-[20px]">27</dd></div><div className="rounded-lg bg-signal-100 p-3"><dt className="text-meta text-signal-ink">Unanswered</dt><dd className="font-mono text-[20px]">5</dd></div><div className="rounded-lg bg-surface-2 p-3"><dt className="text-meta text-muted">Flagged</dt><dd className="font-mono text-[20px]">{flags.length}</dd></div></dl>
        <p className="mt-3 text-meta text-muted">Time remaining <span className="font-mono">{fmt(left)}</span></p>
      </Modal>

      {st === 'fullscreen-exit' && <Overlay tone="warning" icon="fullscreen" title="Return to fullscreen to continue" actions={<Button variant="primary" icon="fullscreen" onClick={() => { document.documentElement.requestFullscreen?.().catch(() => { }); go('single') }}>Return to fullscreen</Button>}><p>Questions are hidden while you are outside fullscreen. This was recorded as FULLSCREEN_EXIT (violation 2 of 3).</p><p className="text-muted text-[14px]">The timer is still running: <span className="font-mono">{fmt(left)}</span></p></Overlay>}
      {st === 'locked' && <Overlay tone="error" icon="lock" title="Your attempt is locked"><p>You reached 3 violations, so the exam paused. Your answers are saved. Your teacher has been notified and can unlock your attempt.</p><p className="flex items-center gap-2 text-muted text-[14px]"><Spinner />Waiting for your teacher</p><Link to={`${base}/unlocked`} className="text-meta underline text-muted">Demo: teacher unlocks</Link></Overlay>}
      {st === 'unlocked' && <Overlay tone="success" icon="unlock" title="Your teacher unlocked your attempt" actions={<Button variant="primary" onClick={() => go('single')}>Return to exam</Button>}><p className="rounded-lg bg-surface-2 p-3 text-[14px]"><span className="font-medium">Dr. Amara Okafor:</span> Please stay in fullscreen for the rest of the exam. Next exit will submit.</p></Overlay>}
      {st === 'teacher-message' && <Overlay icon="message" title="Message from your teacher" actions={<Button variant="primary" onClick={() => go('single')}>Got it</Button>}><p className="rounded-lg bg-surface-2 p-3 text-[14px]"><span className="font-medium">Dr. Amara Okafor · 09:31</span><br />Question 14 has a typo: option C should read 7–10 nm. Answer as if corrected.</p></Overlay>}
      {st === 'reconnecting' && <div className="fixed bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-xl border border-line bg-surface px-5 py-3 shadow-[0_16px_40px_-20px_rgba(23,27,26,.4)] flex items-center gap-3 text-[14px]">{save === 'offline' ? <><Spinner className="text-oxide" /><span><span className="font-medium">Connection lost. Reconnecting.</span> Keep answering, we will sync when back.</span></> : <><Icon name="check" className="text-leaf" /><span className="font-medium">Reconnected. All answers synced.</span></>}</div>}
      {st === 'recovery' && <Overlay icon="refresh" title="Resume where you left off" actions={<Button variant="primary" onClick={() => go('single')}>Resume exam</Button>}><p>Your browser closed at 09:44. The timer kept running on the server. Your 21 saved answers are restored and you will continue on question 12.</p><p className="font-mono text-[14px]">Time remaining {fmt(left)}</p></Overlay>}
      {st === 'second-session' && <Overlay tone="error" icon="monitor" title="This exam is open somewhere else" actions={<LinkButton to="/student">Back to dashboard</LinkButton>}><p>Your attempt is already running in another browser or device (SECOND_SESSION). Only one session is allowed. Close the other window, or ask your teacher for help.</p></Overlay>}
      <nav aria-label="Demo states" className="fixed bottom-14 left-3 z-50 max-w-[260px] rounded-lg border border-line bg-surface/95 p-2 text-[11px] hidden xl:block"><p className="px-1 pb-1 font-medium text-muted">Session demo states</p><div className="flex flex-wrap gap-1">{SESSION_STATES.map(s => <Link key={s} to={`${base}/${s}`} className={cx('rounded px-1.5 py-0.5 font-mono', s === st ? 'bg-ever text-white' : 'bg-surface-2 hover:bg-line')}>{s}</Link>)}</div></nav>
    </div>
  )
}

/* ---------- Teacher live monitor ---------- */
export function TeacherLiveMonitor({ state }: { state?: 'empty' | 'connection-lost' }) {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore()
  const [rows, setRows] = useState<LiveStudent[]>(state === 'empty' ? [] : liveStudents.map(s => ({ ...s })))
  const [q, setQ] = useState(''); const [f, setF] = useState('All'); const [open, setOpen] = useState<LiveStudent | null>(null)
  const [act, setAct] = useState<null | { kind: 'unlock' | 'submit' | 'time' | 'message' | 'cancel' | 'admit' | 'all-time' | 'end'; s?: LiveStudent }>(null)
  const [mins, setMins] = useState(10); const [msg, setMsg] = useState(''); const [lost, setLost] = useState(state === 'connection-lost'); const [tick, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 4000); return () => clearInterval(t) }, [])
  useEffect(() => { if (!tick) return; setRows(r => r.map(s => s.status === 'In progress' && Math.random() > 0.6 ? { ...s, answered: Math.min(s.total, s.answered + 1), updated: 'just now' } : s)) }, [tick])
  const upd = (id: string, p: Partial<LiveStudent>) => { setRows(r => r.map(s => s.id === id ? { ...s, ...p } : s)); setOpen(o => o && o.id === id ? { ...o, ...p } : o) }
  const shown = rows.filter(s => (f === 'All' || s.status === f || (f === 'Alerts' && s.alert)) && (s.name + s.sid).toLowerCase().includes(q.toLowerCase()))
  const c = (st: string) => rows.filter(s => s.status === st).length
  const doAct = (comment?: string) => {
    if (!act) return; const s = act.s
    if (act.kind === 'unlock' && s) { upd(s.id, { status: 'In progress', alert: undefined }); notify({ tone: 'success', title: `${s.name} unlocked`, body: comment ? `Message sent: ${comment}` : undefined, to: `/teacher/exams/${exam.id}/integrity/${s.id}` }) }
    if (act.kind === 'submit' && s) { upd(s.id, { status: 'Flagged', left: '—', answered: s.answered }); notify({ tone: 'success', title: `Attempt submitted for ${s.name}`, body: 'Marked Flagged for review.' }) }
    if (act.kind === 'cancel' && s) { upd(s.id, { status: 'Flagged', left: '—' }); notify({ tone: 'warning', title: `Attempt cancelled for ${s.name}`, body: comment }) }
    if (act.kind === 'time' && s) notify({ tone: 'success', title: `${mins} minutes added for ${s.name}` })
    if (act.kind === 'all-time') notify({ tone: 'success', title: `${mins} minutes added for everyone`, body: 'New end 10:40' })
    if (act.kind === 'message') notify({ tone: 'success', title: s ? `Message sent to ${s.name}` : 'Message sent to all students', body: msg, record: false })
    if (act.kind === 'end') { notify({ tone: 'warning', title: 'Exam ended', body: 'All active attempts were submitted.' }); navigate(`/teacher/exams/${exam.id}/grading`) }
    setAct(null); setMsg('')
  }
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="monitor" />
      {lost && <div className="mb-4"><Notice tone="error" title="Live updates paused" action={<Button size="sm" icon="refresh" onClick={() => setLost(false)}>Reconnect</Button>}>Your connection to Evalune dropped at 09:42:10. Student attempts continue on the server. Data below may be out of date.</Notice></div>}
      <KPIRow cols={6}><KPI label="In progress" value={c('In progress')} icon="play" /><KPI label="Submitted" value={c('Submitted') + c('Graded') + 15} icon="check" /><KPI label="Not started" value={c('Invited') + c('Ready')} icon="clock" /><KPI label="Disconnected" value={c('Disconnected')} icon="wifiOff" tone={c('Disconnected') ? 'warn' : undefined} /><KPI label="Locked" value={c('Locked')} icon="lock" tone={c('Locked') ? 'down' : undefined} /><KPI label="Alerts" value={rows.filter(r => r.alert).length} icon="alert" tone="warn" /></KPIRow>
      <Panel className="mt-6" pad={false} title={<span className="flex items-center gap-2">Students<span className={cx('flex items-center gap-1 text-meta font-normal', lost ? 'text-oxide' : 'text-leaf')}><span className={cx('h-2 w-2 rounded-full', lost ? 'bg-oxide' : 'bg-leaf anim-pulse')} />{lost ? 'Paused' : 'Live'}</span></span> as unknown as string}
        actions={<div className="flex flex-wrap gap-2"><SearchInput value={q} onChange={setQ} placeholder="Name or ID" /><Select ariaLabel="Filter" value={f} onChange={setF} options={['All', 'Alerts', 'In progress', 'Locked', 'Disconnected', 'Submitted', 'Flagged', 'Ready', 'Invited']} /><Button size="sm" icon="clock" onClick={() => setAct({ kind: 'all-time' })}>Add time for all</Button><Button size="sm" icon="message" onClick={() => setAct({ kind: 'message' })}>Message all</Button><Button size="sm" variant="danger" icon="stop" onClick={() => setAct({ kind: 'end' })}>End exam</Button></div>}>
        {!rows.length ? <div className="p-12 text-center"><p className="font-medium">No one has joined yet</p><p className="text-[14px] text-muted">The exam opens at 09:00. Students appear here when they enter the lobby.</p></div> :
          <TableWrap><table className="w-full text-[14px]"><thead><tr><Th>Student</Th><Th>Status</Th><Th>Progress</Th><Th>Time left</Th><Th>Connection</Th><Th>Violations</Th><Th>Last alert</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>{shown.map(s => <tr key={s.id} className={cx('border-t border-line hover:bg-surface-2 cursor-pointer', s.status === 'Locked' && 'bg-oxide-100/40')} onClick={() => setOpen(s)}>
              <Td><p className="font-medium">{s.name}</p><p className="font-mono text-[12px] text-muted">{s.sid}</p></Td>
              <Td><AttemptStatusChip status={s.status} /></Td>
              <Td><div className="flex items-center gap-2"><div className="h-1.5 w-20 rounded-full bg-line overflow-hidden"><div className="h-full bg-ever transition-all" style={{ width: `${s.answered / s.total * 100}%` }} /></div><span className="font-mono text-[12px] tnum">{s.answered}/{s.total}</span></div></Td>
              <Td mono>{s.left}</Td>
              <Td><span className={cx('flex items-center gap-1.5', s.conn === 'Stable' ? 'text-leaf' : s.conn === 'Weak' ? 'text-signal-ink' : 'text-oxide')}><Icon name={s.conn === 'Offline' ? 'wifiOff' : 'wifi'} size={14} />{s.conn}</span></Td>
              <Td mono>{s.violations}</Td>
              <Td>{s.alert ? <span className="font-mono text-[12px] text-oxide">{s.alert}</span> : <span className="text-muted">—</span>}</Td>
              <Td className="text-right whitespace-nowrap" >{s.status === 'Locked' ? <Button size="sm" variant="primary" icon="unlock" onClick={e => { e.stopPropagation(); setAct({ kind: 'unlock', s }) }}>Unlock</Button> : <IconButton icon="chevronR" label={`Open ${s.name}`} onClick={() => setOpen(s)} />}</Td>
            </tr>)}</tbody></table></TableWrap>}
      </Panel>
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name || ''} sub={<span className="font-mono">{open?.sid}</span>} footer={open && <><Button icon="message" onClick={() => setAct({ kind: 'message', s: open })}>Message</Button><Button icon="clock" onClick={() => setAct({ kind: 'time', s: open })}>Add time</Button>{open.status === 'Locked' && <Button variant="primary" icon="unlock" onClick={() => setAct({ kind: 'unlock', s: open })}>Unlock</Button>}</>}>
        {open && <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 text-[14px]"><div><p className="text-muted text-meta">Status</p><AttemptStatusChip status={open.status} /></div><div><p className="text-muted text-meta">Time left</p><p className="font-mono">{open.left}</p></div><div><p className="text-muted text-meta">Answered</p><p className="font-mono">{open.answered}/{open.total}</p></div><div><p className="text-muted text-meta">Updated</p><p>{open.updated}</p></div></div>
          <div><p className="text-meta font-medium mb-2">Event timeline</p><ol className="border-l border-line ml-1.5 space-y-3">{integrityEvents.slice(0, 6).map((e, i) => <li key={i} className="relative pl-4"><span className={cx('absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full', e.sev === 'High' ? 'bg-oxide' : e.sev === 'Medium' ? 'bg-signal' : 'bg-ocean')} /><p className="font-mono text-[12px]">{e.t} · {e.type}</p><p className="text-[13px] text-muted">{e.detail}</p></li>)}</ol></div>
          <Notice tone="info" title="Alerts are signals, not proof">Review the full report before making a decision.</Notice>
          <div className="flex flex-wrap gap-2"><LinkButton size="sm" to={`/teacher/exams/${exam.id}/integrity/${open.id}`}>Full integrity report</LinkButton><Button size="sm" variant="danger" onClick={() => setAct({ kind: 'submit', s: open })}>Force submit</Button><Button size="sm" variant="tertiary" onClick={() => setAct({ kind: 'cancel', s: open })}>Cancel attempt</Button></div>
        </div>}
      </Drawer>
      <Confirm open={act?.kind === 'unlock'} onClose={() => setAct(null)} onConfirm={doAct} title={`Unlock ${act?.s?.name}?`} body="The student returns to the exam with their saved answers. The timer has been running. Add a message they will see when it reopens." confirmLabel="Unlock attempt" requireComment />
      <Confirm open={act?.kind === 'submit'} onClose={() => setAct(null)} onConfirm={doAct} danger title={`Force submit for ${act?.s?.name}?`} body="Their saved answers are submitted now and the attempt is marked Flagged. This cannot be undone." confirmLabel="Force submit" />
      <Confirm open={act?.kind === 'cancel'} onClose={() => setAct(null)} onConfirm={doAct} danger title={`Cancel attempt for ${act?.s?.name}?`} body="The attempt will score zero pending your review. Give a reason for the record." confirmLabel="Cancel attempt" requireComment />
      <Confirm open={act?.kind === 'end'} onClose={() => setAct(null)} onConfirm={doAct} danger title="End the exam for everyone?" body={`${c('In progress')} attempts in progress will be submitted immediately. Status changes to Closed.`} confirmLabel="End exam" typeToConfirm="END" />
      <Modal open={act?.kind === 'time' || act?.kind === 'all-time'} onClose={() => setAct(null)} title={act?.s ? `Add time for ${act.s.name}` : 'Add time for everyone'} footer={<><Button onClick={() => setAct(null)}>Cancel</Button><Button variant="primary" onClick={() => doAct()}>Add {mins} minutes</Button></>}><div className="flex gap-2">{[5, 10, 15, 30].map(m => <Button key={m} variant={mins === m ? 'primary' : 'secondary'} onClick={() => setMins(m)} className="font-mono">+{m}</Button>)}</div><p className="mt-3 text-meta text-muted">The student sees a notice with the new end time.</p></Modal>
      <Modal open={act?.kind === 'message'} onClose={() => setAct(null)} title={act?.s ? `Message ${act.s.name}` : 'Message all students'} footer={<><Button onClick={() => setAct(null)}>Cancel</Button><Button variant="primary" disabled={!msg.trim()} onClick={() => doAct()}>Send</Button></>}><Textarea aria-label="Message" value={msg} onChange={e => setMsg(e.target.value)} placeholder="Question 14 has a typo: option C should read 7–10 nm." /><p className="mt-2 text-meta text-muted">Shown as an overlay the student must acknowledge.</p></Modal>
    </TeacherShell>
  )
}

/* ---------- Projector ---------- */
export function TeacherProjectorRoomCode() {
  const { params } = useRoute(); const exam = examById(params.id)
  const [s, setS] = useState(60); const [code, setCode] = useState('418027'); const [hidden, setHidden] = useState(false)
  useEffect(() => { const t = setInterval(() => setS(x => { if (x <= 1) { setCode(String(Math.floor(100000 + Math.random() * 899999))); return 60 } return x - 1 }), 1000); return () => clearInterval(t) }, [])
  const R = 54, C = 2 * Math.PI * R
  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <header className="flex items-center justify-between border-b border-line px-10 h-20"><div className="flex items-center gap-3"><EvaluneMark size={28} /><div><p className="font-semibold text-[18px]">{exam.title}</p><p className="text-muted">Hartley Building · Room 2.14 · {exam.window}</p></div></div><div className="flex gap-2"><Button icon={hidden ? 'eye' : 'eyeOff'} onClick={() => setHidden(h => !h)}>{hidden ? 'Show code' : 'Hide code'}</Button><Button icon="fullscreen" onClick={() => document.documentElement.requestFullscreen?.().catch(() => { })}>Fullscreen</Button><LinkButton to={`/teacher/exams/${exam.id}/monitor`} icon="chevronL">Monitor</LinkButton></div></header>
      <main className="flex-1 grid place-items-center px-10">
        <div className="text-center">
          <p className="text-[22px] text-muted">Enter this room code in Evalune</p>
          <p aria-live="polite" className="mt-6 font-mono text-[min(18vw,180px)] font-medium tracking-[0.08em] leading-none tnum">{hidden ? '••• •••' : `${code.slice(0, 3)} ${code.slice(3)}`}</p>
          <div className="mt-10 flex items-center justify-center gap-5">
            <svg width="128" height="128" viewBox="0 0 128 128" role="img" aria-label={`Code changes in ${s} seconds`}><circle cx="64" cy="64" r={R} fill="none" stroke="var(--line)" strokeWidth="8" /><circle cx="64" cy="64" r={R} fill="none" stroke={s <= 10 ? 'var(--signal)' : 'var(--evergreen)'} strokeWidth="8" strokeDasharray={C} strokeDashoffset={C * (1 - s / 60)} transform="rotate(-90 64 64)" className="transition-[stroke-dashoffset] duration-1000 ease-linear" /><text x="64" y="72" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="26" fill="var(--graphite)">{s}</text></svg>
            <p className="text-left text-[18px] text-muted max-w-[260px]">The code changes every 60 seconds. Codes shared outside the room expire quickly.</p>
          </div>
        </div>
      </main>
      <footer className="flex justify-center gap-10 border-t border-line py-5 text-[18px]"><span><span className="font-mono font-medium">19</span> <span className="text-muted">checked in</span></span><span><span className="font-mono font-medium">7</span> <span className="text-muted">waiting</span></span><span><span className="font-mono font-medium">26</span> <span className="text-muted">invited</span></span></footer>
    </div>
  )
}
