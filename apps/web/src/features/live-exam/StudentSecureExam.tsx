import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import type { AssignedQuestionResponse } from '@evalune/contracts'
import { Button, Chip, Notice, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { SkipLink } from '@/components/SkipLink'
import { useSession } from '@/lib/session'
import { ExamQuestionSteps, ExamStateCard, SecureExamHeader } from './SecureExamPresentation'
import { QuestionNavigation, useQuestionNavigation } from './QuestionNavigation'
import { useExamSession } from './StudentExamSession'
import { StudentQuestion } from './StudentQuestion'
import { useExamClock } from './useExamClock'
import { useAnswerAutosave } from './useAnswerAutosave'
import type { AnswerAutosave } from './answer-autosave'

export function StudentSecureExam() {
  const { examId = '', attemptId } = useParams()
  const waiting = `/student/exams/${encodeURIComponent(examId)}/waiting`
  if (!attemptId) return (
    <main id="main" className="mx-auto max-w-[1280px] px-6 py-8">
      <Notice title="Attempt link required">
        Open the link for your own attempt or return to the <Link to={waiting} className="underline">waiting room</Link>.
      </Notice>
    </main>
  )
  return <SecureContent key={attemptId} attemptId={attemptId} waiting={waiting} />
}

export function SecureContent({ attemptId, waiting }: { attemptId: string; waiting: string }) {
  const { attempt: { snapshot, pending, feedback, run, reconcileAnswers }, fullscreen, connection: { state: connection, getCredential, refresh: refreshProtected, retryEntry } } = useExamSession()
  // SecureContent is keyed by Attempt within the student, auth generation and
  // Exam boundary. Temporary loss of question access doesn't retire drafts.
  const [flaggedIds, setFlaggedIds] = useState<ReadonlySet<string>>(() => new Set())
  const { state } = useLocation()
  const { state: auth } = useSession()
  const studentName = auth.status === 'signed-in' ? auth.session.user.name : undefined
  const title = typeof state?.examTitle === 'string' ? state.examTitle : 'Secure exam'
  const received = snapshot?.kind === 'session' && snapshot.value.attemptId === attemptId ? snapshot : null
  const value = received?.value
  const protectedSnapshot = received?.contentAccess === 'protected' ? received : null
  // Keep navigation in the Attempt scope even when Recovery temporarily hides questions.
  const navigationIds = useRef<readonly string[]>([])
  const observedIds = useMemo(() => validateQuestions(protectedSnapshot?.value.questions ?? [])?.map((question) => question.examQuestionId) ?? [], [protectedSnapshot?.value.questions])
  if (observedIds?.length && observedIds.join() !== navigationIds.current.join()) navigationIds.current = observedIds
  const navigation = useQuestionNavigation(navigationIds.current)
  const error = feedback?.attemptId === attemptId ? feedback : null
  const deadline = received?.deadline ?? null
  const running = value?.status === 'in_progress' || value?.status === 'disconnected'
  const timed = running || value?.status === 'locked'
  const now = useExamClock(deadline !== null && timed)
  const remaining = deadline ? Math.max(0, deadline.localDeadline - now) : null
  const checkedDeadline = useRef<number | null>(null)

  const hasSnapshot = Boolean(received)
  useEffect(() => {
    if (hasSnapshot) return
    let retired = false
    queueMicrotask(() => { if (!retired) void run(attemptId) })
    return () => { retired = true }
  }, [attemptId, hasSnapshot, run])

  const refresh = useCallback(() => {
    if (!refreshProtected()) void run(attemptId)
  }, [attemptId, refreshProtected, run])

  useEffect(() => {
    if (deadline === null || remaining !== 0 || !timed || pending || checkedDeadline.current === deadline.endsAt) return
    checkedDeadline.current = deadline.endsAt
    refresh()
  }, [deadline, pending, refresh, remaining, timed])

  const recoverOwned = () => {
    const token = getCredential()
    return token ? reconcileAnswers(attemptId, token, () => getCredential() === token) : Promise.resolve(null)
  }
  const localCutoffReached = running && remaining === 0
  const serverConfirmedExpiry = deadline !== null && deadline.serverTime >= deadline.endsAt
  const submittedAt = value && 'submittedAt' in value ? value.submittedAt : null
  const submitted = Boolean(submittedAt) || value?.status === 'submitted'
  const terminal = submitted || value?.status === 'flagged' || value?.status === 'graded'
  const submittedAtMs = submittedAt ? Date.parse(submittedAt) : NaN
  const submittedByDeadline = submitted && value && 'submitReason' in value && value.submitReason === 'time_up'

  const autosave = useAnswerAutosave({
    attemptId,
    observation: protectedSnapshot ? { value: protectedSnapshot.value, receivedAt: protectedSnapshot.receivedAt } : null,
    eligible: Boolean(protectedSnapshot) && connection === 'connected' && value?.status === 'in_progress' && fullscreen.active && !error && !localCutoffReached && !terminal,
    localDeadline: deadline?.localDeadline ?? null,
    getCredential,
    recover: recoverOwned,
  })

  const remainingLabel = remaining === null ? null : formatRemaining(remaining)
  const checking = pending === 'recovering' || connection === 'recovering'

  if (connection === 'second-session' || connection === 'unavailable') {
    return (
      <main id="main" className="min-h-screen bg-canvas">
        <ExamStateCard fullHeight tone="error" icon="monitor"
          title={connection === 'second-session' ? 'This exam is open somewhere else' : 'Could not connect to your exam'}
          actions={<>
            {connection === 'second-session' && <Button onClick={retryEntry}>Try again</Button>}
            <LinkButton to="/student">Back to dashboard</LinkButton>
          </>}>
          {connection === 'second-session'
            ? <p>Your attempt is already running in another browser or device (SECOND_SESSION). Only one session is allowed. Close the other window, or ask your teacher for help.</p>
            : <p>Return to the dashboard to try entering the exam again.</p>}
        </ExamStateCard>
      </main>
    )
  }

  return (
    <div className="min-h-screen bg-canvas">
      <title>{`${title} · Evalune`}</title>
      <SkipLink />
      {!submitted && <SecureExamHeader title={title} studentName={studentName} remaining={remainingLabel}
        lowTime={remaining !== null && remaining < 5 * 60_000} saveStatus={protectedSnapshot ? autosave.summary() : null}
        onRetrySave={() => autosave.retry()} />}
      {studentName && value?.status === 'in_progress' && !terminal && (
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden opacity-[0.045]">
          <div className="absolute -inset-40 grid rotate-[-24deg] grid-cols-4 gap-x-24 gap-y-20 font-mono text-[13px]">
            {Array.from({ length: 48 }, (_, index) => <span key={index}>{studentName}</span>)}
          </div>
        </div>
      )}
      {connection && connection !== 'connected' && (
        <div role="status" className="fixed bottom-6 left-1/2 z-30 flex w-[calc(100%-3rem)] max-w-lg -translate-x-1/2 items-center gap-3 rounded-xl border border-line bg-surface px-5 py-3 text-[14px] shadow-[0_16px_40px_-20px_rgba(23,27,26,.4)]">
          <span className="text-oxide"><Spinner /></span>
          <span>{connection === 'connecting' ? 'Connecting to your exam…'
              : connection === 'recovering' ? 'Connected. Checking your saved answers…'
                : connection === 'recovery-error' ? 'Connected, but your attempt could not be recovered. Retrying…'
                  : 'Exam connection interrupted. Reconnecting and checking your saved answers…'}</span>
          {connection === 'recovery-error' && <Button size="sm" onClick={refreshProtected}>Retry recovery</Button>}
        </div>
      )}
      <main id="main" tabIndex={-1} className="relative outline-none">
        {error && <div className="mx-auto max-w-[1280px] px-6 py-8">
          <Notice tone="error" title="Could not verify your attempt" action={<Button onClick={refresh}>Retry</Button>}>{error.message}</Notice>
        </div>}
        {!value && !error && <div role="status" className="mx-auto flex max-w-[1280px] items-center gap-2 px-6 py-8 text-muted"><Spinner /> Verifying your attempt…</div>}
        {value && !error && (
          <>
            {submitted ? (
              <ExamStateCard submitted tone="success" icon="check"
                title={submittedByDeadline ? 'Time is up. Your exam was submitted.' : 'Exam submitted'}
                actions={<LinkButton variant="primary" to="/student">Back to dashboard</LinkButton>}>
                <dl className="mt-5 grid grid-cols-2 gap-2 rounded-lg bg-surface-2 p-4 text-[14px]">
                  {Number.isFinite(submittedAtMs) && <>
                    <dt className="text-muted">Submitted at</dt>
                    <dd><time className="font-mono" dateTime={submittedAt!}>{new Date(submittedAtMs).toLocaleTimeString()}</time></dd>
                  </>}
                  <dt className="text-muted">Status</dt><dd><Chip tone="info" icon="check">Submitted</Chip></dd>
                </dl>
              </ExamStateCard>
            ) : value.status === 'locked' ? (
              <ExamStateCard tone="error" icon="lock" title="Your attempt is locked"
                actions={<Button loading={checking} onClick={refresh}>Check status</Button>}>
                <p>{'lockReason' in value && value.lockReason ? value.lockReason : 'Ask your teacher for help.'}</p>
              </ExamStateCard>
            ) : localCutoffReached ? (
              <ExamStateCard tone="warning" icon="timer" title={serverConfirmedExpiry ? 'Time is up' : 'Answering is paused'}
                actions={<Button loading={checking} onClick={refresh}>Check status</Button>}>
                <p>{serverConfirmedExpiry ? 'The exam deadline has passed.' : 'The exam has not yet been confirmed as expired.'}</p>
              </ExamStateCard>
            ) : value.status === 'invited' || value.status === 'ready' ? (
              <ExamStateCard icon="info" title="Exam has not started" actions={<LinkButton to={waiting}>Go to waiting room</LinkButton>}>
                <p>Complete the required checks before starting the exam.</p>
              </ExamStateCard>
            ) : value.status === 'disconnected' ? (
              <ExamStateCard icon="wifiOff" title="Attempt disconnected"
                actions={<Button loading={checking} onClick={refresh}>Check status</Button>}>
                <p>The timer is still running. Wait for the server to confirm that you can continue.</p>
              </ExamStateCard>
            ) : value.status !== 'in_progress' ? (
              <ExamStateCard icon="info" title="Attempt unavailable" />
            ) : connection === 'connected' && protectedSnapshot && !fullscreen.active ? (
              <ExamStateCard tone="warning" icon="fullscreen" title="Return to fullscreen to continue"
                actions={<Button variant="primary" icon="fullscreen" onClick={() => void fullscreen.enter()}>Enter fullscreen</Button>}>
                <p>Questions are hidden while you are outside fullscreen.</p>
                <p className="text-[14px] text-muted">The timer is still running{remainingLabel ? <>: <span className="font-mono">{remainingLabel}</span></> : '.'}</p>
                {fullscreen.error && <p role="alert" className="text-[14px] text-oxide">{fullscreen.error}</p>}
              </ExamStateCard>
            ) : null}
          </>
        )}
        {protectedSnapshot && deadline && value?.status === 'in_progress' && !terminal && !localCutoffReached && (
          <ExamQuestions questions={value.questions} autosave={autosave} nav={navigation}
            visible={fullscreen.active && !error && connection === 'connected' && Boolean(getCredential())} refresh={refreshProtected} refreshing={checking}
            receivedAt={protectedSnapshot.receivedAt} flaggedIds={flaggedIds}
            onToggleFlag={(id) => setFlaggedIds((current) => {
              const next = new Set(current)
              if (next.has(id)) next.delete(id)
              else next.add(id)
              return next
            })}
            canInteract={() => Boolean(getCredential()) && performance.now() < deadline.localDeadline} />
        )}
      </main>
    </div>
  )
}

function formatRemaining(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':')
}

function ExamQuestions({ questions, autosave, visible, refresh, refreshing, receivedAt,
  flaggedIds, onToggleFlag, canInteract, nav }: {
  questions: AssignedQuestionResponse[]
  nav: ReturnType<typeof useQuestionNavigation>
  autosave: AnswerAutosave
  visible: boolean
  refresh: () => void
  refreshing: boolean
  receivedAt: number
  flaggedIds: ReadonlySet<string>
  onToggleFlag: (id: string) => void
  canInteract: () => boolean
}) {
  const valid = useMemo(() => validateQuestions(questions), [questions])
  const ids = useMemo(() => valid?.map((question) => question.examQuestionId) ?? [], [valid])
  if (!visible) return null
  const question = valid?.[nav.index]
  if (!valid || !question) return (
    <Notice tone="error" title="Questions unavailable" action={<Button loading={refreshing} onClick={refresh}>Reload questions</Button>}>
      The server did not return a complete question assignment.
    </Notice>
  )
  const { examQuestionId } = question
  const answeredIds = new Set(valid.filter((assigned) => {
    const answer = autosave.effective(assigned)
    return assigned.type === 'short' ? answer.text.trim().length > 0 : answer.selectedOptionIds.length > 0
  }).map((assigned) => assigned.examQuestionId))
  return (
    <div className="mx-auto grid max-w-[1280px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div>
        <StudentQuestion key={examQuestionId} question={{ ...question, id: examQuestionId }}
          number={nav.index + 1} total={ids.length} value={autosave.effective(question)}
          saveStatus={autosave.status(question.questionId)} onRetrySave={() => autosave.retry(question.questionId)}
          onResolveSave={(choice) => autosave.resolveConflict(question.questionId, choice)}
          flagged={flaggedIds.has(examQuestionId)} onToggleFlag={() => { if (canInteract()) onToggleFlag(examQuestionId) }}
          onRefreshImage={refresh} refreshingImage={refreshing} imageRevision={receivedAt}
          onChange={(answer) => {
            if (canInteract()) autosave.edit(question, answer)
          }} />
        <ExamQuestionSteps first={nav.index === 0} last={nav.index === ids.length - 1}
          onPrevious={() => { if (canInteract()) nav.previous() }} onNext={() => { if (canInteract()) nav.next() }} />
      </div>
      <div className="h-fit lg:sticky lg:top-24">
        <QuestionNavigation ids={ids} currentId={nav.currentId} flaggedIds={flaggedIds} isAnswered={(id) => answeredIds.has(id)}
          onSelect={(id) => { if (canInteract()) nav.select(id) }} />
      </div>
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
