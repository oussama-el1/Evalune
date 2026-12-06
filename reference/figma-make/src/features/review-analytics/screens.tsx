import { useEffect, useState } from 'react'
import { TeacherShell } from '../../components/shells'
import { AttemptStatusChip, BarChart, Button, Chip, Confirm, KPI, KPIRow, LineChart, LinkButton, Notice, Panel, Radio, Segmented, Spinner, Switch, TableWrap, Td, Textarea, Th, cx, Input, Field, Progress } from '../../components/ui'
import Icon from '../../foundations/Icons'
import { navigate, useRoute } from '../../lib/router'
import { useStore } from '../../lib/store'
import { examById, integrityEvents, liveStudents, questions } from '../../data/sample'
import { ExamHeader } from '../teacher-organization/exam'

export function TeacherGradingOverview() {
  const { params } = useRoute(); const exam = examById(params.id)
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="grading" />
      <KPIRow><KPI label="Submitted" value="59/61" icon="check" /><KPI label="Auto-graded" value="10 of 12 questions" icon="grid" /><KPI label="Short answers to review" value="34" icon="edit" tone="warn" /><KPI label="Integrity cases" value="3" icon="shield" tone="warn" /></KPIRow>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Choice questions" sub="Graded automatically against the answer key"><Notice tone="warning" title="Answer key may be wrong on Q4" action={<LinkButton size="sm" to={`/teacher/exams/${exam.id}/grading/qcm`}>Review</LinkButton>}>Only 8% chose the keyed answer, while 81% chose option C.</Notice></Panel>
        <Panel title="Short answers" sub="Q3 and Q8 · 34 answers"><Progress value={42} label="42% reviewed" /><p className="mt-2 text-meta text-muted tnum">14 of 34 reviewed · AI suggestions available</p><div className="mt-4 flex gap-2"><LinkButton variant="primary" size="sm" to={`/teacher/exams/${exam.id}/grading/short`}>Continue reviewing</LinkButton><LinkButton size="sm" to={`/teacher/exams/${exam.id}/grading/similar`}>Similar answers · 2</LinkButton></div></Panel>
        <Panel title="Integrity" sub="Decisions needed before publishing"><ul className="divide-y divide-line">{liveStudents.filter(s => s.violations > 1).map(s => <li key={s.id} className="flex items-center justify-between py-2.5"><span><span className="font-medium">{s.name}</span> <span className="font-mono text-[12px] text-muted">{s.alert}</span></span><LinkButton size="sm" to={`/teacher/exams/${exam.id}/integrity/${s.id}`}>Decide</LinkButton></li>)}</ul></Panel>
        <Panel title="Next"><p className="text-[14px] text-muted">Once every short answer and integrity case is decided, you can publish results.</p><div className="mt-4"><LinkButton to={`/teacher/exams/${exam.id}/results`} icon="results">Go to results publication</LinkButton></div></Panel>
      </div>
    </TeacherShell>
  )
}

export function TeacherQcmSummary() {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore(); const [fix, setFix] = useState(false); const [fixed, setFixed] = useState(false)
  const data = [{ k: 'Q1', v: 92 }, { k: 'Q2', v: 64 }, { k: 'Q4', v: 8, tone: 'var(--oxide)' }, { k: 'Q5', v: 71 }, { k: 'Q6', v: 55 }, { k: 'Q7', v: 83 }, { k: 'Q9', v: 47 }, { k: 'Q10', v: 76 }]
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="grading" />
      {!fixed ? <Notice tone="warning" title="Possible answer-key error on Q4" action={<Button size="sm" onClick={() => setFix(true)}>Change key to C</Button>}>“During which phase of mitosis do sister chromatids separate?” is keyed B (Metaphase). 81% of students chose C (Anaphase).</Notice> : <Notice tone="success" title="Q4 regraded">Key changed to C. 50 scores were recalculated. Logged in the audit trail.</Notice>}
      <Panel className="mt-6" title="Correct rate by question"><BarChart data={fixed ? data.map(d => d.k === 'Q4' ? { k: 'Q4', v: 81 } : d) : data} label="Percentage of students answering correctly" unit="%" /></Panel>
      <Panel className="mt-6" title="Q4 answer distribution" pad={false}><table className="w-full text-[14px]"><thead><tr><Th>Option</Th><Th>Text</Th><Th>Chosen</Th><Th>Key</Th></tr></thead><tbody>{[['A', 'Prophase', 4], ['B', 'Metaphase', 8], ['C', 'Anaphase', 81], ['D', 'Telophase', 7]].map(([o, t, p]) => <tr key={o as string} className="border-t border-line"><Td mono>{o}</Td><Td>{t}</Td><Td mono>{p}%</Td><Td>{(fixed ? o === 'C' : o === 'B') && <Chip tone="success" icon="check">Key</Chip>}</Td></tr>)}</tbody></table></Panel>
      <Confirm open={fix} onClose={() => setFix(false)} title="Change the Q4 answer key to C?" body="All 59 submissions are regraded. Students are not notified until results are published." confirmLabel="Change and regrade" onConfirm={() => { setFixed(true); notify({ tone: 'success', title: 'Q4 regraded', body: '50 scores changed', to: '/admin/audit' }) }} />
    </TeacherShell>
  )
}

const shortAnswers = [
  { s: 'Léa Moreau', text: 'The membrane is fluid because phospholipids can move sideways within each layer. Cholesterol stops it getting too rigid at low temperature and unsaturated tails have kinks that keep them apart.', ai: 4, conf: 0.91, reason: 'Mentions lateral movement of phospholipids, the role of cholesterol, and unsaturated tails. All three elements of the reference answer are present.' },
  { s: 'Kwame Mensah', text: 'Because it is made of liquid and the proteins float around in it.', ai: 1, conf: 0.74, reason: 'Recognises protein movement but does not refer to lipid behaviour, which the question requires.' },
  { s: 'Ingrid Halvorsen', text: 'Lipids flip between the two layers constantly which makes it fluid.', ai: 1, conf: 0.52, reason: 'Describes transverse flip-flop, which is rare. Lateral diffusion is the key idea. Low confidence: partially correct concept.' },
]
export function TeacherShortAnswerReview({ state }: { state?: 'ai-down' }) {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore()
  const [i, setI] = useState(0); const [score, setScore] = useState<number | null>(null); const [done, setDone] = useState<number[]>([]); const [streamed, setStreamed] = useState(''); const [comment, setComment] = useState('')
  const a = shortAnswers[i]; const aiDown = state === 'ai-down'
  useEffect(() => { setStreamed(''); setScore(null); if (aiDown) return; let k = 0; const t = setInterval(() => { k += 3; setStreamed(a.reason.slice(0, k)); if (k >= a.reason.length) clearInterval(t) }, 18); return () => clearInterval(t) }, [i])
  const commit = (v: number, how: string) => { setDone(d => [...d, i]); notify({ tone: 'success', title: `${a.s}: ${v}/4`, body: how, record: false }); if (i < shortAnswers.length - 1) setI(i + 1) }
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.target as HTMLElement).tagName === 'TEXTAREA' || (e.target as HTMLElement).tagName === 'INPUT') return; if (e.key === 'a' && !aiDown) commit(a.ai, 'Suggestion accepted'); if (/^[0-4]$/.test(e.key)) setScore(Number(e.key)); if (e.key === 'ArrowRight') setI(x => Math.min(shortAnswers.length - 1, x + 1)); if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)) }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) })
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="grading" />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Panel title="Q3 · Short answer · 4 points"><p className="text-[15px]">{questions[2].text}</p><details className="mt-3 text-[14px]"><summary className="cursor-pointer text-ever font-medium">Reference answer</summary><p className="mt-2 text-ink-2">{questions[2].reference}</p></details></Panel>
          <Panel title={`${a.s}`} sub={`Answer ${i + 1} of 34 · ${done.length + 14} reviewed`} actions={<div className="flex gap-1"><Button size="sm" icon="chevronL" disabled={i === 0} onClick={() => setI(i - 1)}>Prev</Button><Button size="sm" iconRight="chevronR" disabled={i === shortAnswers.length - 1} onClick={() => setI(i + 1)}>Next</Button></div>}>
            <p className="rounded-lg bg-surface-2 p-4 text-[16px] leading-relaxed">{a.text}</p>
            {done.includes(i) && <p className="mt-3 flex items-center gap-1.5 text-meta text-leaf"><Icon name="check" size={13} />Graded</p>}
          </Panel>
        </div>
        <aside className="space-y-6">
          <Panel title="Suggestion">
            {aiDown ? <Notice tone="warning" title="Suggestions unavailable">The scoring assistant is not responding. Grade manually; nothing is lost. Suggestions will return automatically.</Notice> : <>
              <div className="flex items-baseline justify-between"><p className="font-mono text-[32px] tnum">{a.ai}<span className="text-[18px] text-muted">/4</span></p><Chip tone={a.conf > 0.8 ? 'success' : a.conf > 0.6 ? 'info' : 'warning'} icon={a.conf > 0.6 ? 'check' : 'alert'}>{Math.round(a.conf * 100)}% confidence</Chip></div>
              <p className="mt-3 min-h-[80px] text-[14px] text-ink-2" aria-live="polite">{streamed}{streamed.length < a.reason.length && <span className="inline-block w-1.5 h-4 bg-ever align-middle anim-pulse ml-0.5" />}</p>
              <p className="mt-2 text-[12px] text-muted">A suggestion only. You make the final decision.</p>
              <Button variant="primary" className="mt-4 w-full" onClick={() => commit(a.ai, 'Suggestion accepted')}>Accept {a.ai}/4 <kbd className="ml-2 rounded border border-white/30 px-1 font-mono text-[11px]">A</kbd></Button></>}
          </Panel>
          <Panel title={aiDown ? 'Score' : 'Override'}>
            <div className="flex gap-1.5" role="radiogroup" aria-label="Score">{[0, 1, 2, 3, 4].map(v => <button key={v} role="radio" aria-checked={score === v} onClick={() => setScore(v)} className={cx('h-11 flex-1 rounded-lg border font-mono', score === v ? 'bg-ever text-white border-ever' : 'border-line hover:border-line-strong')}>{v}</button>)}</div>
            <div className="mt-3"><Textarea aria-label="Comment for student" rows={2} value={comment} onChange={e => setComment(e.target.value)} placeholder="Comment for the student (optional)" /></div>
            <Button className="mt-3 w-full" disabled={score === null} onClick={() => score !== null && commit(score, aiDown ? 'Manual grade' : 'Override saved')}>Save {score ?? '–'}/4</Button>
          </Panel>
          <p className="text-[12px] text-muted">Shortcuts: <kbd className="font-mono">A</kbd> accept · <kbd className="font-mono">0–4</kbd> score · <kbd className="font-mono">← →</kbd> navigate</p>
        </aside>
      </div>
    </TeacherShell>
  )
}

export function TeacherSimilarAnswers() {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore(); const [dec, setDec] = useState<string | null>(null)
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="grading" />
      <Notice tone="info" title="Similarity is a signal, not proof">Short answers about the same concept naturally overlap. Compare the text and context before deciding.</Notice>
      <Panel className="mt-6" title="Q3 · 84% similar" sub="SIMILAR_ANSWERS · Arjun Patel and Tomás Rivera">
        <div className="grid gap-4 md:grid-cols-2">{[['Arjun Patel', 'Phospholipids move sideways in the layer so the membrane is fluid; cholesterol stops it going rigid at low temperatures.', '09:51'], ['Tomás Rivera', 'Phospholipids move sideways in each layer so the membrane is fluid, and cholesterol stops it becoming rigid when cold.', '09:52']].map(([n, t, tm]) => <div key={n} className="rounded-lg border border-line p-4"><p className="font-medium">{n} <span className="font-mono text-[12px] text-muted">submitted {tm}</span></p><p className="mt-2 text-[15px] leading-relaxed">{t}</p></div>)}</div>
        <div className="mt-5 flex flex-wrap gap-2">{dec ? <Chip tone={dec === 'dismiss' ? 'success' : 'warning'} icon="check">{dec === 'dismiss' ? 'Dismissed as coincidental' : 'Sent to integrity review'}</Chip> : <><Button onClick={() => { setDec('dismiss'); notify({ tone: 'success', title: 'Similarity dismissed' }) }}>Dismiss</Button><Button variant="primary" onClick={() => { setDec('review'); navigate(`/teacher/exams/${exam.id}/integrity/s6`) }}>Open integrity review</Button></>}</div>
      </Panel>
    </TeacherShell>
  )
}

export function TeacherIntegrityReport() {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore()
  const s = liveStudents.find(x => x.id === params.student) || liveStudents[1]
  const [d, setD] = useState<'accept' | 'penalty' | 'cancel'>('accept'); const [pts, setPts] = useState(5); const [why, setWhy] = useState(''); const [conf, setConf] = useState(false); const [done, setDone] = useState(false)
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="grading" />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Panel title={`Integrity report · ${s.name}`} sub={`${s.sid} · ${integrityEvents.length} events · ${s.violations} violations`} pad={false}>
          <TableWrap><table className="w-full text-[14px]"><thead><tr><Th>Time</Th><Th>Event</Th><Th>Severity</Th><Th>Duration</Th><Th>Detail</Th></tr></thead><tbody>{integrityEvents.map((e, i) => <tr key={i} className="border-t border-line"><Td mono>{e.t}</Td><Td mono className="text-[12px]">{e.type}</Td><Td><Chip tone={e.sev === 'High' ? 'error' : e.sev === 'Medium' ? 'warning' : 'info'} icon={e.sev === 'High' ? 'alert' : 'info'}>{e.sev}</Chip></Td><Td mono>{e.dur}</Td><Td className="text-ink-2">{e.detail}</Td></tr>)}</tbody></table></TableWrap>
        </Panel>
        <aside className="space-y-6">
          <Panel title="Context"><dl className="space-y-2 text-[14px]"><div className="flex justify-between"><dt className="text-muted">Status</dt><dd><AttemptStatusChip status={s.status} /></dd></div><div className="flex justify-between"><dt className="text-muted">Score before decision</dt><dd className="font-mono">16/20</dd></div><div className="flex justify-between"><dt className="text-muted">Policy</dt><dd>Strict · lock after 3</dd></div></dl></Panel>
          <Panel title="Decision">
            {done ? <Notice tone="success" title="Decision recorded">{d === 'accept' ? 'Attempt accepted without penalty.' : d === 'penalty' ? `${pts} points deducted.` : 'Attempt cancelled.'} The student sees the outcome when results are published.</Notice> : <>
              <div className="space-y-3"><Radio name="d" checked={d === 'accept'} onChange={() => setD('accept')} label="Accept attempt" desc="No penalty. Events stay in the record." /><Radio name="d" checked={d === 'penalty'} onChange={() => setD('penalty')} label="Apply a penalty" desc="Deduct points from the final score." /><Radio name="d" checked={d === 'cancel'} onChange={() => setD('cancel')} label="Cancel attempt" desc="Score becomes 0." /></div>
              {d === 'penalty' && <div className="mt-4 w-32"><Field label="Points" htmlFor="pp"><Input id="pp" type="number" mono value={pts} onChange={e => setPts(Number(e.target.value))} /></Field></div>}
              <div className="mt-4"><Field label="Reason for the record" htmlFor="wy" hint={d !== 'accept' ? 'Required. Visible to admins and the student.' : 'Optional.'}><Textarea id="wy" value={why} onChange={e => setWhy(e.target.value)} /></Field></div>
              <Button variant={d === 'accept' ? 'primary' : 'danger'} className="mt-4 w-full" disabled={d !== 'accept' && !why.trim()} onClick={() => setConf(true)}>Record decision</Button></>}
          </Panel>
        </aside>
      </div>
      <Confirm open={conf} onClose={() => setConf(false)} danger={d !== 'accept'} title="Record this decision?" body={`${s.name}: ${d === 'accept' ? 'accept without penalty' : d === 'penalty' ? `deduct ${pts} points` : 'cancel attempt'}. This is logged in the audit trail.`} confirmLabel="Record" onConfirm={() => { setDone(true); notify({ tone: 'success', title: 'Integrity decision recorded', body: s.name, to: `/teacher/exams/${exam.id}/integrity/${s.id}` }) }} />
    </TeacherShell>
  )
}

export function TeacherResultsPublication({ state }: { state?: 'blocked' | 'published' }) {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore()
  const [pub, setPub] = useState(state === 'published' || exam.status === 'Results published'); const [conf, setConf] = useState(false); const [per, setPer] = useState(true); const [notifyS, setNotifyS] = useState(true)
  const checks: [string, boolean][] = [['All submissions graded', state !== 'blocked'], ['Short answers reviewed (34/34)', state !== 'blocked'], ['Integrity decisions recorded (3/3)', state !== 'blocked'], ['Answer key confirmed', true]]
  const ready = checks.every(c => c[1])
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="results" />
      {pub && <div className="mb-6"><Notice tone="success" title="Results published">59 students were notified at 14:02. Status: Results published.</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Panel title="Before publishing"><ul className="space-y-2">{checks.map(([l, ok]) => <li key={l} className="flex items-center gap-2 text-[14px]">{ok ? <Icon name="check" className="text-leaf" label="Done" /> : <Icon name="x" className="text-oxide" label="Not done" />}<span className={ok ? '' : 'text-oxide'}>{l}</span></li>)}</ul>{!ready && <div className="mt-4"><LinkButton size="sm" to={`/teacher/exams/${exam.id}/grading`}>Go to grading</LinkButton></div>}</Panel>
          <Panel title="Score distribution"><BarChart data={[{ k: '0–4', v: 2 }, { k: '5–8', v: 4 }, { k: '9–12', v: 11 }, { k: '13–16', v: 24 }, { k: '17–20', v: 18 }]} label="Students per score band" /></Panel>
          <Panel title="Visibility"><Switch checked={per} onChange={setPer} label="Per-question correction" desc="Otherwise score only." /><div className="mt-3"><Switch checked={notifyS} onChange={setNotifyS} label="Notify students by email and in Evalune" /></div></Panel>
        </div>
        <Panel title="Notification preview"><div className="rounded-lg border border-line p-4 text-[14px]"><p className="text-meta text-muted">To: 59 students · From: Evalune</p><p className="mt-2 font-semibold">Results published: {exam.title}</p><p className="mt-2 text-ink-2">Hello Léa, Dr. Amara Okafor has published results for {exam.title}. {per ? 'Your score and per-question corrections' : 'Your score'} are available.</p><p className="mt-3 text-ever font-medium">View my result</p></div>
          <Button variant="primary" className="mt-5 w-full" icon="send" disabled={!ready || pub} onClick={() => setConf(true)}>{pub ? 'Published' : 'Publish results'}</Button></Panel>
      </div>
      <Confirm open={conf} onClose={() => setConf(false)} title="Publish results to 59 students?" body="Students see results immediately. Changes after publishing are logged and students are notified again." confirmLabel="Publish results" onConfirm={() => { setPub(true); notify({ tone: 'success', title: 'Results published', body: exam.title, to: `/teacher/exams/${exam.id}/results` }) }} />
    </TeacherShell>
  )
}

export function TeacherExamAnalytics() {
  const { params } = useRoute(); const exam = examById(params.id); const { notify } = useStore()
  const [fmt, setFmt] = useState<'PDF' | 'CSV' | 'JSON' | 'XML'>('PDF'); const [exp, setExp] = useState<'idle' | 'preparing' | 'done' | 'failed'>('idle')
  const run = (fail = false) => { setExp('preparing'); setTimeout(() => { setExp(fail ? 'failed' : 'done'); if (!fail) notify({ tone: 'success', title: `${fmt} export ready`, body: `${exam.id}-results.${fmt.toLowerCase()}` }) }, 1800) }
  return (
    <TeacherShell>
      <ExamHeader exam={exam} active="analytics" />
      <KPIRow><KPI label="Average" value="14.2 / 20" icon="analytics" /><KPI label="Median" value="15" icon="target" /><KPI label="Pass rate" value="86%" delta="+4 pts vs Quiz 2" tone="up" icon="check" /><KPI label="Avg time" value="24 min" icon="clock" /></KPIRow>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Panel title="Average by quiz"><LineChart label="Average score over the term" labels={['Quiz 1', 'Quiz 2', 'Quiz 3']} series={[{ name: 'BIO 221', values: [12.1, 13.4, 14.2], color: 'var(--evergreen)' }, { name: 'Department', values: [12.8, 13.0, 13.3], color: 'var(--ocean)', dashed: true }]} /></Panel>
          <Panel title="Hardest questions" pad={false}><table className="w-full text-[14px]"><thead><tr><Th>Question</Th><Th>Correct</Th><Th>Discrimination</Th></tr></thead><tbody>{[['Q9 · Recombination frequency', '47%', '0.41'], ['Q6 · Three-point cross', '55%', '0.38'], ['Q2 · Linked genes', '64%', '0.22']].map(r => <tr key={r[0]} className="border-t border-line"><Td>{r[0]}</Td><Td mono>{r[1]}</Td><Td mono>{r[2]}</Td></tr>)}</tbody></table></Panel>
        </div>
        <Panel title="Export">
          <Segmented options={['PDF', 'CSV', 'JSON', 'XML']} value={fmt} onChange={v => { setFmt(v); setExp('idle') }} ariaLabel="Format" />
          <p className="mt-3 text-meta text-muted">{fmt === 'PDF' ? 'Summary report with charts.' : fmt === 'CSV' ? 'One row per student and question.' : `Full structured export for LMS integration (${fmt}).`}</p>
          <div className="mt-4">{exp === 'preparing' ? <p className="flex items-center gap-2 text-[14px]"><Spinner />Preparing {fmt}</p> : exp === 'done' ? <Notice tone="success" title="Ready" action={<Button size="sm" icon="download" onClick={() => notify({ tone: 'success', title: 'Downloaded', record: false })}>Download</Button>}><span className="font-mono text-[13px]">{exam.id}-results.{fmt.toLowerCase()}</span> · 184 KB</Notice> : exp === 'failed' ? <Notice tone="error" title="Export failed" action={<Button size="sm" onClick={() => run()}>Retry</Button>}>The report service timed out. Your data is unchanged.</Notice> : <Button variant="primary" icon="download" className="w-full" onClick={() => run()}>Export {fmt}</Button>}</div>
          <button className="mt-3 text-meta text-muted underline" onClick={() => run(true)}>Demo: failed export</button>
        </Panel>
      </div>
    </TeacherShell>
  )
}
