import { useEffect, useState, type ReactNode } from 'react'
import { TeacherShell } from '../../components/shells'
import { Button, Checkbox, Chip, Confirm, Drawer, Field, Input, LinkButton, Modal, Notice, PageHeader, Panel, Radio, Segmented, Select, Stepper, Switch, Textarea, cx, IconButton, Progress, Spinner } from '../../components/ui'
import Icon, { type IconName } from '../../foundations/Icons'
import { navigate, useRoute } from '../../lib/router'
import { useStore } from '../../lib/store'
import { questions as seedQ, type Q } from '../../data/sample'
import { FileUploader } from '../public-auth/shared'

type Draft = { title: string; desc: string; type: 'Remote' | 'On-site'; group: string; tags: string; start: string; end: string; duration: number; tz: string; shuffleQ: boolean; shuffleA: boolean; pool: number; nav: 'Free' | 'Linear'; security: 'Standard' | 'Strict' | 'Maximum'; violation: 'warn' | 'lock' | 'submit'; n: number; map: boolean; ip: boolean; code: boolean; radius: number; ipRange: string; visibility: 'score' | 'per-question'; showCorrect: boolean; comments: boolean }
const draft: Draft = { title: 'Cell Biology — Midterm', desc: 'Covers units 1–4: organelles, membranes, transport, and the cytoskeleton.', type: 'Remote', group: 'BIO 214 · Section A', tags: 'midterm, cell-biology', start: '2026-10-01T09:00', end: '2026-10-01T17:00', duration: 90, tz: 'Europe/London', shuffleQ: true, shuffleA: true, pool: 32, nav: 'Free', security: 'Strict', violation: 'lock', n: 3, map: true, ip: false, code: true, radius: 150, ipRange: '193.62.18.0/24', visibility: 'per-question', showCorrect: true, comments: true }
function useDraft() {
  const [d, set] = useState<Draft>({ ...draft })
  return [d, (p: Partial<Draft>) => { Object.assign(draft, p); set({ ...draft }) }] as const
}

const STEPS = [['basics', 'Basics'], ['source', 'Add questions'], ['upload', 'Import upload'], ['preview', 'Import preview'], ['manual', 'Question editor'], ['schedule', 'Schedule'], ['delivery', 'Question delivery'], ['security', 'Security'], ['location', 'On-site location'], ['results', 'Results visibility'], ['review', 'Review and publish']] as const

function WizardFrame({ step, children, onNext, nextLabel = 'Next', nextDisabled, hideNext, errors }: { step: string; children: ReactNode; onNext?: () => void; nextLabel?: string; nextDisabled?: boolean; hideNext?: boolean; errors?: string[] }) {
  const { notify } = useStore()
  const idx = STEPS.findIndex(s => s[0] === step)
  const [leave, setLeave] = useState(false)
  const [saved, setSaved] = useState('Autosaved 09:41')
  useEffect(() => { const t = setTimeout(() => setSaved('Autosaved just now'), 1500); return () => clearTimeout(t) }, [step])
  const steps = STEPS.filter(s => s[0] !== 'location' || draft.type === 'On-site')
  const vi = steps.findIndex(s => s[0] === step)
  const next = () => { onNext?.(); const n = steps[vi + 1]; navigate(n ? `/teacher/exams/new/${n[0]}` : '/teacher/exams/new/success') }
  return (
    <TeacherShell>
      <PageHeader crumbs={[{ label: 'Exams', to: '/teacher/exams' }, { label: 'New exam' }]} title={draft.title || 'Untitled exam'} desc={<span className="flex items-center gap-2 text-meta"><Chip icon="edit">Draft</Chip><span className="flex items-center gap-1 text-leaf"><Icon name="check" size={13} />{saved}</span></span>}
        actions={<><Button variant="tertiary" onClick={() => setLeave(true)}>Exit</Button><Button onClick={() => notify({ tone: 'success', title: 'Draft saved', body: draft.title })}>Save as draft</Button></>} />
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <aside className="lg:sticky lg:top-24 h-fit"><Stepper steps={steps.map(s => s[1])} current={vi} onStep={i => navigate(`/teacher/exams/new/${steps[i][0]}`)} /></aside>
        <div className="min-w-0">
          {errors && errors.length > 0 && <div className="mb-4"><Notice tone="error" title={`${errors.length} issue${errors.length > 1 ? 's' : ''} to fix before continuing`}><ul className="list-disc pl-5">{errors.map(e => <li key={e}>{e}</li>)}</ul></Notice></div>}
          {children}
          {!hideNext && <div className="mt-8 flex items-center justify-between border-t border-line pt-5">
            <Button icon="chevronL" disabled={vi <= 0} onClick={() => navigate(`/teacher/exams/new/${steps[vi - 1][0]}`)}>Back</Button>
            <span className="text-meta text-muted tnum">Step {vi + 1} of {steps.length}</span>
            <Button variant="primary" iconRight="chevronR" disabled={nextDisabled} onClick={next}>{nextLabel}</Button>
          </div>}
        </div>
      </div>
      <Confirm open={leave} onClose={() => setLeave(false)} title="Leave the exam builder?" body="Your draft is autosaved. Unsaved changes in the import preview will be lost." confirmLabel="Leave" onConfirm={() => navigate('/teacher/exams')} />
      {idx < 0 && null}
    </TeacherShell>
  )
}

export function TeacherExamWizardBasics() {
  const [d, set] = useDraft(); const [tried, setTried] = useState(false)
  const err = d.title.trim().length < 3 ? 'Give the exam a title of at least 3 characters.' : ''
  return (
    <WizardFrame step="basics" nextDisabled={tried && !!err} errors={tried && err ? [err] : []} onNext={() => setTried(true)}>
      <Panel title="Basics">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Title" htmlFor="t" error={tried ? err || undefined : undefined}><Input id="t" value={d.title} invalid={tried && !!err} onChange={e => set({ title: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><Field label="Description" optional htmlFor="ds" hint="Shown to students on the exam details page."><Textarea id="ds" value={d.desc} onChange={e => set({ desc: e.target.value })} /></Field></div>
          <Field label="Organization"><Select value="Northfield University" onChange={() => { }} options={['Northfield University', 'Lisbon Polytechnic']} /></Field>
          <Field label="Group" optional htmlFor="g"><Input id="g" value={d.group} onChange={e => set({ group: e.target.value })} /></Field>
          <Field label="Tags" optional hint="Comma separated." htmlFor="tg"><Input id="tg" value={d.tags} onChange={e => set({ tags: e.target.value })} /></Field>
          <Field label="Cover image" optional><FileUploader kind="cover image" accept={['png', 'jpg', 'webp']} maxMb={5} compact /></Field>
        </div>
      </Panel>
      <Panel title="Where will students take it?" className="mt-6">
        <div className="grid gap-3 sm:grid-cols-2">{([['Remote', 'Students join from anywhere within a time window.', 'wifi'], ['On-site', 'Fixed start in a room. Location, network, and room-code checks.', 'pin']] as const).map(([k, desc, i]) => <button key={k} aria-pressed={d.type === k} onClick={() => set({ type: k })} className={cx('rounded-lg border p-4 text-left transition-colors', d.type === k ? 'border-ever bg-ever-50' : 'border-line hover:border-line-strong')}><span className="flex items-center justify-between"><Icon name={i} className="text-ever" />{d.type === k && <Icon name="check" className="text-ever" />}</span><p className="mt-2 font-semibold">{k}</p><p className="text-meta text-muted">{desc}</p></button>)}</div>
      </Panel>
    </WizardFrame>
  )
}

export function TeacherExamWizardSource() {
  const opts: [string, string, IconName, string][] = [['Import DOCX', 'Use your existing Word paper. Questions are detected on our servers.', 'file', 'upload'], ['Import CSV', 'One question per row. Best for large banks.', 'list', 'upload'], ['Create manually', 'Write single-choice, multiple-choice, and short-answer questions.', 'edit', 'manual'], ['Add from question bank', 'Reuse questions from your other exams.', 'bank', 'bank']]
  return (
    <WizardFrame step="source" hideNext>
      <Panel title="How do you want to add questions?"><div className="grid gap-3 sm:grid-cols-2">{opts.map(([t, d, i, to]) => <button key={t} onClick={() => navigate(to === 'bank' ? '/teacher/questions' : `/teacher/exams/new/${to}`)} className="group rounded-lg border border-line p-5 text-left hover:border-ever transition-colors"><Icon name={i} className="text-ever" size={20} /><p className="mt-3 font-semibold">{t}</p><p className="text-[14px] text-muted">{d}</p><span className="mt-3 inline-flex items-center gap-1 text-meta font-medium text-ever">Choose<Icon name="chevronR" size={13} /></span></button>)}</div></Panel>
      <div className="mt-6 flex justify-between"><Button icon="chevronL" onClick={() => navigate('/teacher/exams/new/basics')}>Back</Button><Button variant="tertiary" onClick={() => navigate('/teacher/exams/new/schedule')}>Skip, add questions later</Button></div>
    </WizardFrame>
  )
}

export function TeacherImportUpload({ state: initial }: { state?: 'parsing' | 'queued' }) {
  const { notify } = useStore()
  const [fmt, setFmt] = useState<'DOCX' | 'CSV'>('DOCX'); const [state, setState] = useState<'idle' | 'parsing' | 'queued' | 'done'>(initial || 'idle'); const [p, setP] = useState(0)
  useEffect(() => { if (state !== 'parsing') return; const t = setInterval(() => setP(x => { if (x >= 100) { clearInterval(t); setState('done'); return 100 } return x + 7 }), 160); return () => clearInterval(t) }, [state])
  return (
    <WizardFrame step="upload" nextLabel="Review imported questions" nextDisabled={state !== 'done'}>
      <Panel title="Import questions" actions={<Segmented options={['DOCX', 'CSV']} value={fmt} onChange={setFmt} ariaLabel="File format" />}>
        <FileUploader key={fmt} kind={fmt + ' file'} accept={[fmt.toLowerCase()]} maxMb={10} onDone={() => setState('parsing')} />
        <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" icon="download" onClick={() => notify({ tone: 'success', title: 'Template downloaded', body: 'evalune-questions-template.csv', record: false })}>CSV template</Button><Button size="sm" icon="download" onClick={() => notify({ tone: 'success', title: 'Template downloaded', body: 'evalune-exam-template.docx', record: false })}>DOCX template</Button><span className="self-center text-meta text-muted">Templates show the expected columns and answer-key format.</span></div>
      </Panel>
      {state === 'parsing' && <Panel className="mt-6" title="Detecting questions"><div className="flex items-center gap-3"><Spinner className="text-ever" /><div className="flex-1"><Progress value={p} label="Parsing progress" /></div><span className="font-mono text-meta tnum w-10">{p}%</span></div><p className="mt-3 text-meta text-muted">{p < 40 ? 'Reading document structure' : p < 80 ? 'Matching options to questions · 24 found' : 'Suggesting answer keys where none are marked'}. Processing runs on Evalune servers.</p></Panel>}
      {state === 'queued' && <div className="mt-6"><Notice tone="warning" title="Question detection is busy" action={<Button size="sm" onClick={() => { setState('parsing'); setP(0) }}>Retry now</Button>}>Your file is queued at position 3. We will notify you when it is ready, usually within 4 minutes. You can leave this page. CSV imports do not need detection and work now.</Notice></div>}
      {state === 'done' && <div className="mt-6"><Notice tone="success" title="8 questions detected" action={<Button size="sm" variant="primary" onClick={() => navigate('/teacher/exams/new/preview')}>Review</Button>}>4 OK, 2 need checking, 2 have errors. Nothing is saved to the exam until you confirm.</Notice></div>}
      <p className="mt-4 text-meta text-muted">Demo: <button className="underline" onClick={() => setState('queued')}>show queued state</button></p>
    </WizardFrame>
  )
}

const statusChip = (s?: Q['status']) => s === 'OK' ? <Chip tone="success" icon="check">OK</Chip> : s === 'Check' ? <Chip tone="warning" icon="alert">Check</Chip> : <Chip tone="error" icon="x">Error</Chip>
export function TeacherImportPreview({ state }: { state?: 'has-errors' | 'saved' }) {
  const { notify } = useStore()
  const [qs, setQs] = useState<Q[]>(seedQ.map(q => ({ ...q })))
  const [f, setF] = useState<'All' | 'OK' | 'Check' | 'Error'>(state === 'has-errors' ? 'Error' : 'All')
  const [sel, setSel] = useState<number[]>([]); const [edit, setEdit] = useState<Q | null>(null); const [dirty, setDirty] = useState(false); const [saved, setSaved] = useState(state === 'saved'); const [del, setDel] = useState<number[] | null>(null)
  const counts = { OK: qs.filter(q => q.status === 'OK').length, Check: qs.filter(q => q.status === 'Check').length, Error: qs.filter(q => q.status === 'Error').length }
  const shown = qs.filter(q => f === 'All' || q.status === f)
  const upd = (q: Q) => { setQs(l => l.map(x => x.n === q.n ? q : x)); setDirty(true); setSaved(false) }
  const move = (n: number, d: -1 | 1) => { setQs(l => { const i = l.findIndex(x => x.n === n); const j = i + d; if (j < 0 || j >= l.length) return l; const c = [...l]; [c[i], c[j]] = [c[j], c[i]]; return c }); setDirty(true) }
  return (
    <WizardFrame step="preview" nextLabel="Continue to schedule" nextDisabled={!saved}>
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-lg border border-line bg-surface px-4 py-3">
        <Segmented options={['All', 'OK', 'Check', 'Error']} value={f} onChange={setF} ariaLabel="Filter by status" />
        <span className="text-meta text-muted tnum"><span className="text-leaf font-medium">{counts.OK} OK</span> · <span className="text-signal-ink font-medium">{counts.Check} Check</span> · <span className="text-oxide font-medium">{counts.Error} Error</span> · {qs.length} questions · {qs.reduce((a, q) => a + q.points, 0)} points</span>
        <div className="ml-auto flex gap-2">
          {sel.length > 0 && <><Button size="sm" onClick={() => { setQs(l => [...l, ...l.filter(q => sel.includes(q.n)).map(q => ({ ...q, n: Math.max(...l.map(x => x.n)) + 1 + q.n }))]); setSel([]); setDirty(true) }}>Duplicate {sel.length}</Button><Button size="sm" variant="danger" onClick={() => setDel(sel)}>Delete {sel.length}</Button></>}
          <Button size="sm" icon="plus" onClick={() => { const n = Math.max(...qs.map(x => x.n)) + 1; const q: Q = { n, type: 'Single choice', text: '', options: ['', ''], correct: [], points: 1, tags: [], difficulty: 'Medium', status: 'Error', issue: 'New question needs text and an answer.' }; setQs(l => [...l, q]); setEdit(q) }}>Add question</Button>
        </div>
      </div>
      {dirty && !saved && <div className="mb-4"><Notice tone="warning" title="Unsaved changes">Nothing becomes part of the exam until you select Save questions.</Notice></div>}
      {saved && <div className="mb-4"><Notice tone="success" title="Questions saved to the exam">{qs.length} questions, {qs.reduce((a, q) => a + q.points, 0)} points.</Notice></div>}
      <ol className="space-y-2">
        {shown.map((q, i) => <li key={q.n} className={cx('rounded-lg border bg-surface', q.status === 'Error' ? 'border-oxide/40' : q.status === 'Check' ? 'border-signal/60' : 'border-line')}>
          <div className="flex items-start gap-3 p-4">
            <Checkbox checked={sel.includes(q.n)} onChange={v => setSel(s => v ? [...s, q.n] : s.filter(x => x !== q.n))} />
            <span className="font-mono text-meta text-muted w-6 pt-0.5 tnum">{qs.indexOf(q) + 1}</span>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">{statusChip(q.status)}<span className="text-meta text-muted">{q.type} · {q.points} pt</span></div>
              <p className={cx('mt-1.5 text-[15px]', !q.text && 'italic text-muted')}>{q.text || 'No question text'}</p>
              {q.options && <ul className="mt-2 grid gap-1 sm:grid-cols-2">{q.options.map((o, oi) => <li key={oi} className={cx('flex items-center gap-2 text-[14px]', q.correct?.includes(oi) ? 'text-leaf font-medium' : 'text-ink-2')}><span className="font-mono text-meta w-4">{String.fromCharCode(65 + oi)}</span>{o}{q.correct?.includes(oi) && <Icon name="check" size={14} label="Correct" />}</li>)}</ul>}
              {q.issue && <p className={cx('mt-2 flex items-start gap-1.5 text-meta', q.status === 'Error' ? 'text-oxide' : 'text-signal-ink')}><Icon name="info" size={13} className="mt-0.5" />{q.issue}</p>}
              {q.status === 'Check' && q.issue?.includes('suggested') && <Button size="sm" variant="secondary" className="mt-2" icon="check" onClick={() => upd({ ...q, status: 'OK', issue: undefined })}>Confirm suggested answer key</Button>}
            </div>
            <div className="flex items-center">
              <IconButton icon="chevronU" label="Move up" onClick={() => move(q.n, -1)} /><IconButton icon="chevronD" label="Move down" onClick={() => move(q.n, 1)} />
              <IconButton icon="edit" label="Edit question" onClick={() => setEdit({ ...q })} />
              <IconButton icon="trash" label="Delete question" tone="danger" onClick={() => setDel([q.n])} />
            </div>
          </div>
        </li>)}
        {!shown.length && <li className="rounded-lg border border-line bg-surface p-8 text-center text-[14px] text-muted">No questions with status {f}. {f === 'Error' && 'All errors are fixed.'}</li>}
      </ol>
      <div className="sticky bottom-0 mt-4 flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 shadow-[0_-8px_24px_-16px_rgba(23,27,26,.2)]">
        <span className="text-meta text-muted">{counts.Error ? `Fix ${counts.Error} error${counts.Error > 1 ? 's' : ''} to save.` : counts.Check ? `${counts.Check} item${counts.Check > 1 ? 's' : ''} to check. You can still save.` : 'All questions are ready.'}</span>
        <Button variant="primary" disabled={counts.Error > 0 || saved} onClick={() => { setSaved(true); setDirty(false); notify({ tone: 'success', title: 'Questions saved', body: `${qs.length} questions added to ${draft.title}` }) }}>{saved ? 'Saved' : 'Save questions'}</Button>
      </div>
      <QuestionDrawer q={edit} onClose={() => setEdit(null)} onSave={q => { const ok = q.text.trim() && q.points > 0 && (q.type === 'Short answer' || (q.correct && q.correct.length > 0)); upd({ ...q, status: ok ? 'OK' : 'Error', issue: ok ? undefined : q.issue }); setEdit(null) }} />
      <Confirm open={!!del} onClose={() => setDel(null)} danger title={`Delete ${del?.length === 1 ? 'question' : del?.length + ' questions'}?`} body="Removed from this import preview only." confirmLabel="Delete" onConfirm={() => { setQs(l => l.filter(q => !del?.includes(q.n))); setSel([]); setDirty(true); setSaved(false) }} />
    </WizardFrame>
  )
}

function QuestionDrawer({ q, onClose, onSave }: { q: Q | null; onClose: () => void; onSave: (q: Q) => void }) {
  const [d, setD] = useState<Q | null>(q)
  useEffect(() => setD(q), [q])
  if (!d) return null
  return <Drawer open={!!q} onClose={onClose} title={`Edit question`} sub={d.type} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => onSave(d)}>Apply</Button></>}><QuestionForm q={d} onChange={setD} /></Drawer>
}

function QuestionForm({ q, onChange }: { q: Q; onChange: (q: Q) => void }) {
  const set = (p: Partial<Q>) => onChange({ ...q, ...p })
  const single = q.type === 'Single choice'
  return (
    <div className="space-y-5">
      <Field label="Type"><Segmented options={['Single choice', 'Multiple choice', 'Short answer'] as Q['type'][]} value={q.type} onChange={t => set({ type: t, options: t === 'Short answer' ? undefined : q.options || ['', ''], correct: [] })} ariaLabel="Question type" /></Field>
      <Field label="Question text" htmlFor="qt" error={!q.text.trim() ? 'Question text is required.' : undefined}><Textarea id="qt" value={q.text} invalid={!q.text.trim()} onChange={e => set({ text: e.target.value })} /></Field>
      {q.options && <fieldset><legend className="text-[14px] font-medium mb-2">Options <span className="font-normal text-muted">· mark {single ? 'the correct answer' : 'every correct answer'} · teacher only</span></legend>
        <ul className="space-y-2">{q.options.map((o, i) => <li key={i} className="flex items-center gap-2">
          <button aria-label={`Mark option ${String.fromCharCode(65 + i)} correct`} aria-pressed={q.correct?.includes(i)} onClick={() => set({ correct: single ? [i] : q.correct?.includes(i) ? q.correct.filter(x => x !== i) : [...(q.correct || []), i] })} className={cx('h-10 w-10 shrink-0 rounded-lg border font-mono text-[13px] flex items-center justify-center', q.correct?.includes(i) ? 'bg-leaf text-white border-leaf' : 'border-line-strong text-muted hover:border-ink-2')}>{q.correct?.includes(i) ? <Icon name="check" size={16} /> : String.fromCharCode(65 + i)}</button>
          <Input aria-label={`Option ${String.fromCharCode(65 + i)}`} value={o} onChange={e => set({ options: q.options!.map((x, j) => j === i ? e.target.value : x) })} />
          <IconButton icon="trash" label="Remove option" onClick={() => set({ options: q.options!.filter((_, j) => j !== i), correct: q.correct?.filter(x => x !== i).map(x => x > i ? x - 1 : x) })} /></li>)}</ul>
        {q.options.length < 6 && <Button size="sm" variant="tertiary" icon="plus" className="mt-2" onClick={() => set({ options: [...q.options!, ''] })}>Add option {String.fromCharCode(65 + q.options.length)}</Button>}
        {!q.correct?.length && <p className="mt-2 text-meta text-oxide flex items-center gap-1"><Icon name="alert" size={13} />Mark at least one correct answer.</p>}
        {!single && <div className="mt-3"><Checkbox checked onChange={() => { }} label="Allow partial credit (points split across correct options)" /></div>}
      </fieldset>}
      {q.type === 'Short answer' && <><Field label="Reference answer" hint="Used by the teacher and by the scoring suggestion." htmlFor="ra"><Textarea id="ra" value={q.reference || ''} onChange={e => set({ reference: e.target.value })} /></Field><Field label="Grading notes" optional htmlFor="gn"><Textarea id="gn" placeholder="Award 2 points for mentioning lateral movement, 2 for cholesterol or unsaturated tails." /></Field></>}
      <div className="grid grid-cols-3 gap-3"><Field label="Points" htmlFor="pt" error={q.points <= 0 ? 'Must be above 0.' : undefined}><Input id="pt" type="number" mono min={0} value={q.points} onChange={e => set({ points: Number(e.target.value) })} /></Field><Field label="Difficulty"><Select value={q.difficulty} onChange={v => set({ difficulty: v as Q['difficulty'] })} options={['Easy', 'Medium', 'Hard']} /></Field><Field label="Tags" htmlFor="tgs"><Input id="tgs" value={q.tags.join(', ')} onChange={e => set({ tags: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} /></Field></div>
      <Field label="Image" optional><FileUploader kind="question image" accept={['png', 'jpg', 'webp']} maxMb={5} compact /></Field>
      <Field label="PDF attachment" optional hint="Reference material students can open during this question."><FileUploader kind="PDF attachment" accept={['pdf']} maxMb={10} compact /></Field>
    </div>
  )
}

export function TeacherManualQuestionEditor() {
  const { notify } = useStore()
  const [list, setList] = useState<Q[]>([seedQ[0], seedQ[1], seedQ[2]].map(q => ({ ...q })))
  const [cur, setCur] = useState(0); const [preview, setPreview] = useState(false); const [drag, setDrag] = useState<number | null>(null); const [del, setDel] = useState(false)
  const q = list[cur]
  return (
    <WizardFrame step="manual">
      <div className="grid gap-6 xl:grid-cols-[260px_1fr]">
        <Panel pad={false} title="Questions" actions={<IconButton icon="plus" label="Add question" onClick={() => { setList(l => [...l, { n: l.length + 10, type: 'Single choice', text: '', options: ['', ''], correct: [], points: 1, tags: [], difficulty: 'Medium' }]); setCur(list.length) }} />}>
          <ol>{list.map((x, i) => <li key={x.n} draggable onDragStart={() => setDrag(i)} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag === null) return; setList(l => { const c = [...l]; const [m] = c.splice(drag, 1); c.splice(i, 0, m); return c }); setCur(i); setDrag(null) }}>
            <button onClick={() => setCur(i)} className={cx('relative flex w-full items-start gap-2 border-b border-line px-3 py-3 text-left', i === cur ? 'bg-ever-50' : 'hover:bg-surface-2')}>
              {i === cur && <span className="absolute left-0 top-2 bottom-2 w-[3px] bg-ever" />}
              <Icon name="drag" size={16} className="text-muted cursor-grab mt-0.5" label="Drag to reorder" />
              <span className="font-mono text-meta text-muted w-5">{i + 1}</span><span className="flex-1 min-w-0"><span className="block truncate text-[14px]">{x.text || 'Untitled question'}</span><span className="text-[12px] text-muted">{x.type} · {x.points} pt</span></span></button></li>)}</ol>
        </Panel>
        <Panel title={`Question ${cur + 1}`} actions={<div className="flex gap-1"><IconButton icon="eye" label="Preview as student" onClick={() => setPreview(true)} /><IconButton icon="duplicate" label="Duplicate" onClick={() => { setList(l => [...l.slice(0, cur + 1), { ...q, n: Date.now() }, ...l.slice(cur + 1)]); notify({ tone: 'success', title: 'Question duplicated' }) }} /><IconButton icon="trash" tone="danger" label="Delete question" onClick={() => setDel(true)} /></div>}>
          {q && <QuestionForm q={q} onChange={nq => setList(l => l.map((x, i) => i === cur ? nq : x))} />}
          <div className="mt-6 flex justify-end"><Button variant="primary" onClick={() => notify({ tone: 'success', title: 'Question saved', body: `Question ${cur + 1} · ${q.points} pt` })}>Save question</Button></div>
        </Panel>
      </div>
      <Modal open={preview} onClose={() => setPreview(false)} title="Student preview" width="max-w-2xl"><p className="text-meta text-muted">Question {cur + 1} · {q?.points} pt · answer keys hidden</p><p className="mt-2 text-body font-medium">{q?.text || 'Untitled question'}</p>{q?.options ? <ul className="mt-4 space-y-2">{q.options.map((o, i) => <li key={i} className="flex items-center gap-3 rounded-lg border border-line px-3 h-11"><span className={cx('h-4 w-4 border border-line-strong', q.type === 'Single choice' ? 'rounded-full' : 'rounded-[3px]')} />{o || <span className="text-muted italic">Empty option</span>}</li>)}</ul> : <div className="mt-4 h-28 rounded-lg border border-line" />}</Modal>
      <Confirm open={del} onClose={() => setDel(false)} danger title="Delete this question?" body="It is removed from this exam. Copies in the question bank stay." confirmLabel="Delete" onConfirm={() => { setList(l => l.filter((_, i) => i !== cur)); setCur(0); notify({ tone: 'success', title: 'Question deleted' }) }} />
    </WizardFrame>
  )
}

export function TeacherExamWizardSchedule() {
  const [d, set] = useDraft()
  const errs: string[] = []
  if (d.type === 'Remote' && d.end <= d.start) errs.push('The window must end after it starts.')
  if (d.duration < 5) errs.push('Duration must be at least 5 minutes.')
  if (d.type === 'Remote' && d.end > d.start && (new Date(d.end).getTime() - new Date(d.start).getTime()) / 60000 < d.duration) errs.push('The window is shorter than the exam duration.')
  return (
    <WizardFrame step="schedule" errors={errs} nextDisabled={errs.length > 0}>
      <Panel title={d.type === 'Remote' ? 'Remote window' : 'On-site fixed start'} actions={<Segmented options={['Remote', 'On-site']} value={d.type} onChange={t => set({ type: t })} ariaLabel="Exam type" />}>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label={d.type === 'Remote' ? 'Window opens' : 'Start time'} htmlFor="s1"><Input id="s1" type="datetime-local" mono value={d.start} onChange={e => set({ start: e.target.value })} /></Field>
          {d.type === 'Remote' && <Field label="Window closes" htmlFor="s2" error={d.end <= d.start ? 'Must be after the opening time.' : undefined}><Input id="s2" type="datetime-local" mono value={d.end} invalid={d.end <= d.start} onChange={e => set({ end: e.target.value })} /></Field>}
          <Field label="Duration (minutes)" htmlFor="s3"><Input id="s3" type="number" mono value={d.duration} onChange={e => set({ duration: Number(e.target.value) })} /></Field>
          <Field label="Timezone"><Select value={d.tz} onChange={v => set({ tz: v })} options={['Europe/London', 'Europe/Paris', 'Europe/Lisbon', 'UTC']} /></Field>
        </div>
        <div className="mt-5"><Notice tone="info" title="The server keeps time">Each attempt's countdown starts when the student begins and is held by the server. {d.type === 'Remote' ? 'Students who start late still get the full duration, but must submit before the window closes.' : 'Everyone starts together; late arrivals lose the time they missed unless you add time.'}</Notice></div>
      </Panel>
    </WizardFrame>
  )
}

export function TeacherExamWizardDelivery() {
  const [d, set] = useDraft()
  return (
    <WizardFrame step="delivery" errors={d.pool < 1 || d.pool > 32 ? ['Pool size must be between 1 and 32.'] : []}>
      <Panel title="Question delivery"><div className="divide-y divide-line">
        <div className="pb-4"><Switch checked={d.shuffleQ} onChange={v => set({ shuffleQ: v })} label="Shuffle questions" desc="Each student gets their own order, fixed for the whole attempt." /></div>
        <div className="py-4"><Switch checked={d.shuffleA} onChange={v => set({ shuffleA: v })} label="Shuffle answer options" desc="Options A–F are reordered per student." /></div>
        <div className="py-4 grid gap-5 sm:grid-cols-2"><Field label="Question pool size" hint="Draw this many from the 32 saved questions." htmlFor="pl"><Input id="pl" type="number" mono value={d.pool} onChange={e => set({ pool: Number(e.target.value) })} /></Field>
          <Field label="Navigation"><div className="space-y-2 pt-1"><Radio name="nav" checked={d.nav === 'Free'} onChange={() => set({ nav: 'Free' })} label="Free navigation" desc="Students can move between questions and flag for review." /><Radio name="nav" checked={d.nav === 'Linear'} onChange={() => set({ nav: 'Linear' })} label="One way" desc="Answers lock when the student moves on." /></div></Field></div>
      </div></Panel>
    </WizardFrame>
  )
}

export function TeacherExamWizardSecurity() {
  const [d, set] = useDraft()
  const levels: [Draft['security'], string, string[]][] = [['Standard', 'Detect and warn', ['Fullscreen required', 'Tab and focus changes logged', 'Copy and paste blocked']], ['Strict', 'Recommended for graded exams', ['Everything in Standard', 'Single screen required', 'Lock after repeated violations']], ['Maximum', 'High-stakes, supervised rooms', ['Everything in Strict', 'Auto-submit after violations', 'Second session refused immediately']]]
  return (
    <WizardFrame step="security">
      <div className="grid gap-3 md:grid-cols-3">{levels.map(([k, s, items]) => <button key={k} aria-pressed={d.security === k} onClick={() => set({ security: k, violation: k === 'Standard' ? 'warn' : k === 'Strict' ? 'lock' : 'submit' })} className={cx('rounded-lg border bg-surface p-5 text-left transition-colors', d.security === k ? 'border-ever ring-1 ring-ever' : 'border-line hover:border-line-strong')}><div className="flex items-center justify-between"><p className="text-card font-semibold">{k}</p>{d.security === k && <Icon name="check" className="text-ever" />}</div><p className="text-meta text-muted">{s}</p><ul className="mt-4 space-y-1.5">{items.map(i => <li key={i} className="flex gap-2 text-[14px]"><Icon name="check" size={15} className="text-leaf mt-0.5" />{i}</li>)}</ul></button>)}</div>
      <Panel title="When a rule is broken" className="mt-6"><div className="grid gap-5 sm:grid-cols-[1fr_200px]"><div className="space-y-3"><Radio name="v" checked={d.violation === 'warn'} onChange={() => set({ violation: 'warn' })} label="Warn only" desc="Student sees a warning; you see an alert." /><Radio name="v" checked={d.violation === 'lock'} onChange={() => set({ violation: 'lock' })} label="Lock the attempt after N violations" desc="You can unlock it from the live monitor." /><Radio name="v" checked={d.violation === 'submit'} onChange={() => set({ violation: 'submit' })} label="Auto-submit after N violations" desc="The attempt is submitted and marked Flagged." /></div>
        <Field label="N violations" htmlFor="nv"><Input id="nv" type="number" mono min={1} max={10} value={d.n} disabled={d.violation === 'warn'} onChange={e => set({ n: Number(e.target.value) })} /></Field></div></Panel>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Panel title="What the browser can block"><ul className="space-y-2 text-[14px]">{['Copy, cut, paste, right-click', 'Print and common shortcuts (Ctrl+P, Ctrl+S)', 'Opening the exam in a second tab or device'].map(i => <li key={i} className="flex gap-2"><Icon name="lock" size={15} className="text-ever mt-0.5" />{i}</li>)}</ul></Panel>
        <Panel title="What it can only detect"><ul className="space-y-2 text-[14px]">{['Leaving fullscreen, switching tabs, window blur', 'A second screen or a window that is too small', 'Missed heartbeats and disconnections'].map(i => <li key={i} className="flex gap-2"><Icon name="eye" size={15} className="text-ocean mt-0.5" />{i}</li>)}</ul></Panel>
      </div>
      <div className="mt-6"><Notice tone="info" title="Alerts are not proof">Detections can have innocent causes, such as a notification stealing focus. You review every alert and decide the outcome. Evalune never uses the camera, microphone, or screen recording.</Notice></div>
    </WizardFrame>
  )
}

export function TeacherExamWizardLocation() {
  const [d, set] = useDraft(); const [locErr, setLocErr] = useState(false)
  const ipOk = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/.test(d.ipRange)
  const errs = [!d.map && !d.ip && !d.code && 'Choose at least one location method.', d.ip && !ipOk && 'Enter the school IP as an address or CIDR range, for example 193.62.18.0/24.'].filter(Boolean) as string[]
  return (
    <WizardFrame step="location" errors={errs} nextDisabled={errs.length > 0}>
      <Notice tone="info" title="Recommended: map area plus room code">The map check confirms students are near the building; the rotating code confirms they are in the room. Exact positions are never stored, only pass/fail and distance.</Notice>
      <Panel title="Map area" className="mt-6" actions={<Switch checked={d.map} onChange={v => set({ map: v })} label="Use map area" />}>
        <div className={cx('grid gap-6 lg:grid-cols-[1fr_260px]', !d.map && 'opacity-40 pointer-events-none')}>
          <MapRadius radius={d.radius} />
          <div className="space-y-4">
            <Field label="Location" htmlFor="ad"><Input id="ad" defaultValue="Hartley Building, Northfield Campus" /></Field>
            <Button size="sm" icon="target" onClick={() => setLocErr(e => !e)}>Use my current location</Button>
            {locErr && <p className="text-meta text-oxide flex gap-1"><Icon name="alert" size={13} className="mt-0.5" />Location permission was denied in your browser. Search for the address instead.</p>}
            <Field label={`Radius · ${d.radius} m`} hint="50–500 m. Larger radii tolerate poor indoor GPS."><input type="range" min={50} max={500} step={10} value={d.radius} onChange={e => set({ radius: Number(e.target.value) })} className="w-full accent-[var(--evergreen)]" aria-label="Radius in metres" /></Field>
          </div>
        </div>
      </Panel>
      <Panel title="School network" className="mt-6" actions={<Switch checked={d.ip} onChange={v => set({ ip: v })} label="Use school network" />}>
        <div className={cx('max-w-md', !d.ip && 'opacity-40 pointer-events-none')}><Field label="Allowed public IP or range" htmlFor="ip" error={d.ip && !ipOk ? 'Not a valid IPv4 address or CIDR range.' : undefined} hint="Ask IT for the campus egress range."><Input id="ip" mono value={d.ipRange} invalid={d.ip && !ipOk} onChange={e => set({ ipRange: e.target.value })} /></Field></div>
      </Panel>
      <Panel title="Rotating room code" className="mt-6" actions={<Switch checked={d.code} onChange={v => set({ code: v })} label="Use room code" />}><p className="text-[14px] text-muted">A 6-digit code shown on the projector changes every 60 seconds. Students type it in the lobby.</p></Panel>
    </WizardFrame>
  )
}
export function MapRadius({ radius, student }: { radius: number; student?: { dx: number; dy: number; inside: boolean } }) {
  const r = 30 + (radius - 50) * 0.18
  return (
    <svg viewBox="0 0 400 240" className="w-full rounded-lg border border-line bg-[#EEF1EF]" role="img" aria-label={`Map with ${radius} metre radius around Hartley Building`}>
      <g id="map-streets" stroke="#fff" strokeWidth="10"><path d="M0 70h400M0 170h400M120 0v240M290 0v240" /><path d="M0 230L400 20" strokeWidth="6" /></g>
      <g id="map-blocks" fill="#E1E6E3"><rect x="140" y="88" width="60" height="62" /><rect x="214" y="90" width="60" height="30" /><rect x="214" y="128" width="60" height="26" /><rect x="20" y="88" width="84" height="62" /><rect x="310" y="88" width="76" height="62" /></g>
      <g id="map-radius"><circle cx="200" cy="120" r={r} fill="var(--evergreen)" fillOpacity=".10" stroke="var(--evergreen)" strokeWidth="1.5" strokeDasharray="4 3" className="transition-all duration-200" /></g>
      <g id="map-pin" transform="translate(200 120)"><path d="M0 0c-8-10-12-15-12-21a12 12 0 0 1 24 0c0 6-4 11-12 21z" fill="var(--evergreen)" /><circle cy="-21" r="4" fill="#fff" /></g>
      {student && <g id="map-student" transform={`translate(${200 + student.dx} ${120 + student.dy})`}><circle r="7" fill={student.inside ? 'var(--leaf)' : 'var(--oxide)'} stroke="#fff" strokeWidth="2" /><circle r="16" fill="none" stroke={student.inside ? 'var(--leaf)' : 'var(--oxide)'} strokeOpacity=".3" /></g>}
      <text x="12" y="228" fontSize="10" fill="var(--muted)" fontFamily="IBM Plex Mono">{radius} m</text>
    </svg>
  )
}

export function TeacherExamWizardResults() {
  const [d, set] = useDraft()
  return (
    <WizardFrame step="results">
      <Panel title="What students see after you publish"><div className="space-y-3"><Radio name="vis" checked={d.visibility === 'score'} onChange={() => set({ visibility: 'score' })} label="Score only" desc="Total score and pass status." /><Radio name="vis" checked={d.visibility === 'per-question'} onChange={() => set({ visibility: 'per-question' })} label="Per-question correction" desc="Score for each question and whether it was correct." /></div>
        <div className="mt-5 border-t border-line pt-5 space-y-3"><Switch checked={d.showCorrect} onChange={v => set({ showCorrect: v })} label="Show correct answers" desc="Only with per-question correction." /><Switch checked={d.comments} onChange={v => set({ comments: v })} label="Show teacher comments" /></div>
        <div className="mt-5"><Notice tone="info" title="Nothing is shown before publication">Students see “Awaiting results” until you select Publish results.</Notice></div></Panel>
    </WizardFrame>
  )
}

export function TeacherExamWizardReview() {
  const { notify } = useStore(); const [d] = useDraft(); const [confirm, setConfirm] = useState(false)
  const rows: [string, string, string][] = [['Questions', '32 questions · 60 points', 'preview'], ['Type', d.type, 'basics'], ['Schedule', d.type === 'Remote' ? `${d.start.replace('T', ' ')} → ${d.end.slice(11)} · ${d.duration} min` : `${d.start.replace('T', ' ')} · ${d.duration} min`, 'schedule'], ['Delivery', `${d.shuffleQ ? 'Shuffled' : 'Fixed'} order · pool ${d.pool} · ${d.nav} navigation`, 'delivery'], ['Security', `${d.security} · ${d.violation === 'warn' ? 'warn only' : d.violation === 'lock' ? `lock after ${d.n}` : `auto-submit after ${d.n}`}`, 'security'], ...(d.type === 'On-site' ? [['Location', [d.map && `map ${d.radius} m`, d.ip && d.ipRange, d.code && 'room code'].filter(Boolean).join(' · '), 'location'] as [string, string, string]] : []), ['Results', d.visibility === 'score' ? 'Score only' : 'Per-question correction', 'results']]
  return (
    <WizardFrame step="review" hideNext>
      <Notice tone="warning" title="2 items to check before publishing">Question 2 uses a suggested answer key you confirmed. Question 5 has only 3 options.</Notice>
      <Panel title="Summary" className="mt-6" pad={false}><dl className="divide-y divide-line">{rows.map(([k, v, s]) => <div key={k} className="grid grid-cols-[160px_1fr_auto] items-center gap-4 px-5 py-3.5"><dt className="text-[14px] text-muted">{k}</dt><dd className="text-[14px] font-medium">{v}</dd><Button size="sm" variant="tertiary" onClick={() => navigate(`/teacher/exams/new/${s}`)}>Edit</Button></div>)}</dl></Panel>
      <div className="mt-6 flex flex-wrap justify-between gap-2"><Button icon="eye" onClick={() => navigate('/student/exam/cell-bio-midterm/session/single')}>Preview as student</Button><Button variant="primary" icon="send" onClick={() => setConfirm(true)}>Publish exam</Button></div>
      <Confirm open={confirm} onClose={() => setConfirm(false)} title="Publish this exam?" body={<>Status changes from <strong>Draft</strong> to <strong>Published</strong>. Questions can no longer be edited once the first student starts. Invited students are notified.</>} confirmLabel="Publish" onConfirm={() => { notify({ tone: 'success', title: 'Exam published', body: draft.title, to: '/teacher/exams/cell-bio-midterm' }); navigate('/teacher/exams/new/success') }} />
    </WizardFrame>
  )
}

export function TeacherExamPublishSuccess() {
  const { notify } = useStore()
  return (
    <TeacherShell>
      <div className="mx-auto max-w-[620px] py-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-leaf-100 text-leaf"><svg width="26" height="26" viewBox="0 0 20 20"><path className="anim-draw" d="M4.5 10.5l3.5 3.5 7.5-8" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="square" /></svg></span>
        <h1 className="mt-5 text-title font-semibold">{draft.title} is published</h1>
        <p className="mt-2 text-muted">Status: Published. It opens Thu 1 Oct at 09:00. The link stops working when the window closes.</p>
        <div className="mt-8 flex items-center gap-2 rounded-lg border border-line bg-surface p-2 pl-4"><span className="flex-1 text-left font-mono text-[15px]">evalune.app/exam/K7Q-4MP</span><Button icon="copy" onClick={() => { navigator.clipboard?.writeText('https://evalune.app/exam/K7Q-4MP'); notify({ tone: 'success', title: 'Link copied', record: false }) }}>Copy</Button></div>
        <div className="mt-6 flex flex-wrap justify-center gap-2"><LinkButton variant="primary" icon="invite" to="/teacher/exams/cell-bio-midterm/invitations">Invite students</LinkButton><LinkButton to="/teacher/exams/cell-bio-midterm">View exam overview</LinkButton></div>
      </div>
    </TeacherShell>
  )
}

export function TeacherExamWizardRouter() {
  const { params } = useRoute()
  const m: Record<string, () => ReactNode> = { basics: TeacherExamWizardBasics, source: TeacherExamWizardSource, upload: () => <TeacherImportUpload />, preview: () => <TeacherImportPreview />, manual: TeacherManualQuestionEditor, schedule: TeacherExamWizardSchedule, delivery: TeacherExamWizardDelivery, security: TeacherExamWizardSecurity, location: TeacherExamWizardLocation, results: TeacherExamWizardResults, review: TeacherExamWizardReview, success: TeacherExamPublishSuccess }
  const C = m[params.step || 'basics'] || TeacherExamWizardBasics
  return <C />
}
