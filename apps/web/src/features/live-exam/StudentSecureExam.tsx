import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import type { AssignedQuestionResponse, SavedAttemptAnswerResponse } from '@evalune/contracts'
import { Button, Notice, Panel, Spinner } from '@evalune/ui'
import { QuestionNavigation, useQuestionNavigation } from './QuestionNavigation'
import { useExamSession } from './StudentExamSession'
import { StudentQuestion, type LocalAnswer } from './StudentQuestion'
import { useExamClock } from './useExamClock'

export function StudentSecureExam() {
  const { examId = '', attemptId } = useParams()
  const waiting = `/student/exams/${encodeURIComponent(examId)}/waiting`
  if (!attemptId) return (
    <Notice title="Attempt link required">
      Open the link for your own attempt or return to the <Link to={waiting} className="underline">waiting room</Link>.
    </Notice>
  )
  return <SecureContent key={attemptId} attemptId={attemptId} waiting={waiting} />
}

export function SecureContent({ attemptId, waiting }: { attemptId: string; waiting: string }) {
  const { attempt: { snapshot, pending, feedback, run }, fullscreen } = useExamSession()
  // SecureContent is keyed by Attempt within the student, auth generation and
  // Exam boundary. Temporary loss of question access doesn't retire drafts.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, LocalAnswer>>(() => new Map())
  const { state } = useLocation()
  const title = typeof state?.examTitle === 'string' ? state.examTitle : 'Secure exam'
  const received = snapshot?.kind === 'session' && snapshot.value.attemptId === attemptId ? snapshot : null
  const value = received?.value
  const error = feedback?.attemptId === attemptId ? feedback : null
  const deadline = received?.deadline ?? null
  const running = value?.status === 'in_progress' || value?.status === 'disconnected'
  const timed = running || value?.status === 'locked'
  const now = useExamClock(deadline !== null && timed)
  const remaining = deadline ? Math.max(0, deadline.localDeadline - now) : null
  const checkedDeadline = useRef<number | null>(null)

  useEffect(() => {
    let retired = false
    queueMicrotask(() => { if (!retired) void run(attemptId) })
    return () => { retired = true }
  }, [attemptId, run])

  useEffect(() => {
    if (deadline === null || remaining !== 0 || !timed || pending || checkedDeadline.current === deadline.endsAt) return
    checkedDeadline.current = deadline.endsAt
    void run(attemptId)
  }, [attemptId, deadline, pending, remaining, run, timed])

  const refresh = () => void run(attemptId)
  const localCutoffReached = running && remaining === 0
  const serverConfirmedExpiry = deadline !== null && deadline.serverTime >= deadline.endsAt
  const submittedAt = value && 'submittedAt' in value ? value.submittedAt : null
  const submitted = Boolean(submittedAt) || value?.status === 'submitted'
  const terminal = submitted || value?.status === 'flagged' || value?.status === 'graded'
  const submittedAtMs = submittedAt ? Date.parse(submittedAt) : NaN
  const submittedByDeadline = submitted && value && 'submitReason' in value && value.submitReason === 'time_up'

  useEffect(() => {
    if (terminal) setDrafts((current) => current.size ? new Map() : current)
  }, [terminal])

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6">
      <title>{`${title} · Evalune`}</title>
      {!submitted && (
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line bg-surface px-5 py-4">
          <h1 className="text-section font-semibold">{title}</h1>
          <div className="flex items-center gap-4">
            {remaining !== null && <span role="timer" aria-label="Time remaining" className="rounded-lg border border-line px-3 py-2 font-mono">{formatRemaining(remaining)}</span>}
            <Button disabled>Submit unavailable</Button>
          </div>
        </header>
      )}
      {error && <Notice tone="error" title="Could not verify your attempt" action={<Button onClick={refresh}>Retry</Button>}>{error.message}</Notice>}
      {!value && !error && <div role="status" className="flex items-center gap-2 text-muted"><Spinner /> Verifying your attempt…</div>}
      {value && !error && (
        <>
          {submitted ? (
            <div className="mx-auto mt-12 max-w-[500px]">
              <Panel title={submittedByDeadline ? 'Time is up. Your exam was submitted.' : 'Exam submitted'}>
                {Number.isFinite(submittedAtMs) && <p className="mb-4 text-muted">Submitted at <time dateTime={submittedAt!}>{new Date(submittedAtMs).toLocaleTimeString()}</time>.</p>}
                <Link className="text-ever underline" to="/student">Back to dashboard</Link>
              </Panel>
            </div>
          ) : value.status === 'locked' ? (
            <div className="mx-auto mt-12 max-w-[500px]">
              <Panel title="Your attempt is locked">
                <p className="mb-4">{"lockReason" in value && value.lockReason ? value.lockReason : 'Ask your teacher for help.'}</p>
                <Button loading={pending === 'recovering'} onClick={refresh}>Check status</Button>
              </Panel>
            </div>
          ) : localCutoffReached ? (
            <Notice title={serverConfirmedExpiry ? 'Time is up' : 'Answering is paused'}
              action={<Button loading={pending === 'recovering'} onClick={refresh}>Check status</Button>}>
              {serverConfirmedExpiry ? 'The exam deadline has passed.' : 'The exam has not yet been confirmed as expired.'}
            </Notice>
          ) : value.status === 'invited' || value.status === 'ready' ? (
            <Notice title="Exam has not started">
              Complete the required checks in the <Link className="underline" to={waiting}>waiting room</Link>.
            </Notice>
          ) : value.status === 'disconnected' ? (
            <Notice title="Attempt disconnected" action={<Button loading={pending === 'recovering'} onClick={refresh}>Check status</Button>}>
              The timer is still running. Wait for the server to confirm that you can continue.
            </Notice>
          ) : value.status !== 'in_progress' ? <Notice title="Attempt unavailable" /> : !fullscreen.active ? (
            <Notice tone="warning" title="Return to fullscreen to continue"
              action={<Button onClick={() => void fullscreen.enter()}>Enter fullscreen</Button>}>
              The timer is still running. Questions stay hidden outside fullscreen.
            </Notice>
          ) : null}
          {fullscreen.error && !submitted && <div className="mt-4"><Notice tone="error" title="Fullscreen unavailable">{fullscreen.error}</Notice></div>}
        </>
      )}
      {received && deadline && value?.status === 'in_progress' && !terminal && !localCutoffReached && (
        <ExamQuestions questions={value.questions} answers={'answers' in value ? value.answers : []}
          visible={fullscreen.active && !error} refresh={refresh} refreshing={pending === 'recovering'}
          receivedAt={received.receivedAt} drafts={drafts}
          onDraftChange={(id, answer) => setDrafts((current) => new Map(current).set(id, answer))}
          canInteract={() => performance.now() < deadline.localDeadline} />
      )}
    </div>
  )
}

function formatRemaining(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':')
}

function ExamQuestions({ questions, answers, visible, refresh, refreshing, receivedAt, drafts, onDraftChange, canInteract }: {
  questions: AssignedQuestionResponse[]
  answers: SavedAttemptAnswerResponse[]
  visible: boolean
  refresh: () => void
  refreshing: boolean
  receivedAt: number
  drafts: ReadonlyMap<string, LocalAnswer>
  onDraftChange: (id: string, answer: LocalAnswer) => void
  canInteract: () => boolean
}) {
  const valid = useMemo(() => validateQuestions(questions), [questions])
  const ids = useMemo(() => valid?.map((question) => question.examQuestionId) ?? [], [valid])
  const nav = useQuestionNavigation(ids)
  if (!visible) return null
  const question = valid?.[nav.index]
  if (!question) return (
    <Notice tone="error" title="Questions unavailable" action={<Button loading={refreshing} onClick={refresh}>Reload questions</Button>}>
      The server did not return a complete question assignment.
    </Notice>
  )
  const { examQuestionId, questionId } = question
  const saved = Array.isArray(answers) ? answers.find((answer) => answer?.questionId === questionId) : undefined
  // Recovery retains the persisted version in the snapshot. A local edit is
  // separate and only shadows the server value for its assigned question.
  const draft = drafts.get(examQuestionId)
  const value = draft ?? {
    selectedOptionIds: Array.isArray(saved?.selectedOptionIds)
      ? question.options.filter((option) => saved.selectedOptionIds.includes(option.id)).map(({ id }) => id) : [],
    text: typeof saved?.text === 'string' ? saved.text : '',
  }
  return (
    <div className="mt-5 grid gap-6 px-2 py-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div>
        <StudentQuestion key={examQuestionId} question={{ ...question, id: examQuestionId }}
          number={nav.index + 1} total={ids.length} value={value} unsaved={Boolean(draft)}
          onRefreshImage={refresh} refreshingImage={refreshing} imageRevision={receivedAt}
          onChange={(answer) => {
            if (canInteract()) onDraftChange(examQuestionId, answer)
          }} />
        <div className="mt-8 flex justify-between gap-3">
          <Button onClick={() => { if (canInteract()) nav.previous() }} disabled={nav.index === 0}>Previous</Button>
          <Button variant="primary" onClick={() => { if (canInteract()) nav.next() }} disabled={nav.index === ids.length - 1}>Next</Button>
        </div>
      </div>
      <aside><QuestionNavigation ids={ids} currentId={nav.currentId} onSelect={(id) => { if (canInteract()) nav.select(id) }} /></aside>
    </div>
  )
}

function validateQuestions(questions: AssignedQuestionResponse[]) {
  if (!Array.isArray(questions) || questions.length === 0) return null
  const assigned = new Set<string>()
  const underlying = new Set<string>()
  const positions = new Set<number>()
  for (const question of questions) {
    if (!question || typeof question.examQuestionId !== 'string' || !question.examQuestionId
      || typeof question.questionId !== 'string' || !question.questionId
      || assigned.has(question.examQuestionId) || underlying.has(question.questionId)
      || !Number.isInteger(question.position) || question.position < 0 || positions.has(question.position)
      || typeof question.text !== 'string' || !question.text.trim()
      || !Number.isFinite(question.points) || question.points <= 0
      || !['qcm_single', 'qcm_multiple', 'short'].includes(question.type)
      || !Array.isArray(question.options) || !Array.isArray(question.optionOrder)
      || question.options.length !== question.optionOrder.length
      || new Set(question.optionOrder).size !== question.optionOrder.length
      || (question.type === 'short' ? question.options.length !== 0 : question.options.length < 2)
      || !question.options.every((option, index) => option && typeof option.id === 'string' && option.id
        && typeof option.text === 'string' && option.text.trim() && question.optionOrder[index] === option.id)
    ) return null
    assigned.add(question.examQuestionId)
    underlying.add(question.questionId)
    positions.add(question.position)
  }
  return [...questions].sort((a, b) => a.position - b.position)
}
