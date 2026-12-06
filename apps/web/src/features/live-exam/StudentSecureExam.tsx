import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { ACTIVE_LOCATION_RECHECK_INTERVAL_MS, type AssignedQuestionResponse } from '@evalune/contracts'
import { Button, Chip, Dialog, Notice, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { SkipLink } from '@/components/SkipLink'
import { useSession } from '@/lib/session'
import { ExamQuestionSteps, ExamStateCard, SecureExamHeader } from './SecureExamPresentation'
import { QuestionNavigation, useQuestionNavigation } from './QuestionNavigation'
import { useExamSession } from './StudentExamSession'
import { StudentQuestion } from './StudentQuestion'
import { useExamClock } from './useExamClock'
import { useAttemptSubmission } from './useAttemptSubmission'
import { useAnswerAutosave } from './useAnswerAutosave'
import { getAuthenticationGeneration } from '@/lib/api'
import { useStudentIntegrity } from './useStudentIntegrity'
import { useActiveLocationMonitoring } from './useActiveLocationMonitoring'
import { StudentTeacherMessages } from './StudentTeacherMessages'
import { StudentIntegrityWarnings } from './StudentIntegrityWarnings'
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
  const { examId = '' } = useParams()
  const authGeneration = getAuthenticationGeneration()
  const submitting = useRef(false)

  const { attempt: { snapshot, pending, feedback, run, reconcileAnswers, discoverSubmission, confirmSubmission }, fullscreen, connection: { state: connection, getCredential, refresh: refreshProtected, retryEntry } } = useExamSession()
  // SecureContent is keyed by Attempt within the student, auth generation and
  // Exam boundary. Temporary loss of question access doesn't retire drafts.
  const [confirmation, setConfirmation] = useState(false)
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

  const recoverOwned = (signal?: AbortSignal) => {
    const token = getCredential()
    return token ? reconcileAnswers(attemptId, token, () => !signal?.aborted && getCredential() === token) : Promise.resolve(null)
  }
  const localCutoffReached = timed && remaining === 0
  const serverConfirmedExpiry = deadline !== null && deadline.serverTime >= deadline.endsAt
  const submittedAt = value && 'submittedAt' in value ? value.submittedAt : null
  const submitted = Boolean(submittedAt) || value?.status === 'submitted'
  const terminal = submitted || value?.status === 'flagged' || value?.status === 'graded'
  const submittedAtMs = submittedAt ? Date.parse(submittedAt) : NaN
  const submittedByDeadline = submitted && value && 'submitReason' in value && value.submitReason === 'time_up'

  const integrityEligible = Boolean(protectedSnapshot && !error && deadline)
    && connection === 'connected' && value?.status === 'in_progress' && !localCutoffReached
  const integrity = useStudentIntegrity({
    examId, attemptId, loadPolicy: timed && !terminal && connection !== 'second-session',
    eligible: integrityEligible,
    canReplayLocked: Boolean(protectedSnapshot) && connection === 'connected' && value?.status === 'locked',
    terminal: terminal || connection === 'second-session',
    fullscreen: fullscreen.active, getCredential, subscribeExit: fullscreen.subscribeExit,
    canCapture: () => !submitting.current && Boolean(deadline && performance.now() < deadline.localDeadline)
      && Boolean(getCredential()),
    reconcile: async signal => {
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(8000)])
      try {
        if (getAuthenticationGeneration() !== authGeneration) return false
        if (getCredential()) return Boolean(await recoverOwned(timeout))
        const observed = await discoverSubmission(attemptId, timeout)
        return Boolean(observed && observed.status !== 'in_progress' && observed.status !== 'disconnected')
      } catch {
        if (!timeout.aborted) refreshProtected()
        return false
      }
    },
  })

  const autosave = useAnswerAutosave({
    attemptId,
    terminal,
    observation: protectedSnapshot ? { value: protectedSnapshot.value, receivedAt: protectedSnapshot.receivedAt } : null,
    eligible: integrity.ready && Boolean(protectedSnapshot) && connection === 'connected' && value?.status === 'in_progress' && fullscreen.active && !error && !localCutoffReached && !terminal,
    localDeadline: deadline?.localDeadline ?? null,
    getCredential,
    recover: recoverOwned,
  })

  const questions = useMemo(() => validateQuestions(protectedSnapshot?.value.questions ?? []), [protectedSnapshot?.value.questions])
  const canSubmit = () => Boolean(integrity.canEdit() && questions && protectedSnapshot && deadline && !terminal && !error
    && value?.status === 'in_progress' && fullscreen.ownsFullscreen() && getCredential()
    && performance.now() < deadline.localDeadline)
  const submission = useAttemptSubmission({
    attemptId, autosave, eligible: canSubmit, expired: localCutoffReached, terminal,
    credential: getCredential, discover: discoverSubmission, confirm: confirmSubmission,
  })
  submitting.current = submission.phase !== 'editing'
  const startTime = Date.parse(protectedSnapshot?.value.startedAt ?? '')
  const lastLocationRecheck = Date.parse(protectedSnapshot?.value.locationRecheckedAt ?? '')
  const locationAnchor = Number.isFinite(lastLocationRecheck) ? Math.max(startTime, lastLocationRecheck) : startTime
  const locationDueAt = deadline && Number.isFinite(locationAnchor)
    ? deadline.localDeadline + locationAnchor + ACTIVE_LOCATION_RECHECK_INTERVAL_MS - deadline.endsAt
    : undefined
  const locationNotice = useActiveLocationMonitoring({
    examId, attemptId, examType: protectedSnapshot?.value.examType, dueAt: locationDueAt,
    enabled: auth.status === 'signed-in' && integrityEligible && fullscreen.active && !terminal && !submitting.current,
    canObserve: () => !submitting.current && Boolean(deadline && performance.now() < deadline.localDeadline)
      && fullscreen.ownsFullscreen(),
    getCredential,
    reconcile: refresh,
  })
  const { pauseCapture } = integrity
  useLayoutEffect(() => {
    if (submission.phase !== 'editing') pauseCapture()
  }, [pauseCapture, submission.phase])
  const canOpenConfirmation = integrity.ready && fullscreen.active && connection === 'connected' && Boolean(questions)
    && !localCutoffReached && !terminal && !error && value?.status === 'in_progress' && submission.phase === 'editing'
  useEffect(() => {
    if (!canOpenConfirmation) setConfirmation(false)
  }, [canOpenConfirmation])
  useEffect(() => {
    if (terminal) fullscreen.exit()
  }, [terminal, fullscreen.exit])
  const openConfirmation = () => { if (submission.canEdit() && canSubmit()) setConfirmation(true) }
  const answered = confirmation ? questions?.filter(question => isAnswered(autosave, question)).length ?? 0 : 0
  const flagged = confirmation ? questions?.filter(question => flaggedIds.has(question.examQuestionId)).length ?? 0 : 0
  const remainingLabel = remaining === null ? null : formatRemaining(remaining)
  const messageCredential = auth.status === 'signed-in' && !terminal && connection === 'connected' ? getCredential() : undefined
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
      {!terminal && <SecureExamHeader title={title} studentName={studentName} remaining={remainingLabel}
        lowTime={remaining !== null && remaining < 5 * 60_000} saveStatus={protectedSnapshot ? autosave.summary() : null}
        onRetrySave={() => { if (submission.canEdit()) autosave.retry() }}
        onSubmit={canOpenConfirmation ? openConfirmation : undefined} />}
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
      {messageCredential && protectedSnapshot && <StudentTeacherMessages attemptId={attemptId}
        credential={messageCredential} receivedAt={protectedSnapshot.receivedAt} />}
      <StudentIntegrityWarnings receipt={integrity.receipt} warnings={integrity.warnings} status={value?.status}
        lockReason={value?.lockReason} />
      <main id="main" tabIndex={-1} className="relative outline-none">
        {error && !terminal && <div className="mx-auto max-w-[1280px] px-6 py-8">
          <Notice tone="error" title="Could not verify your attempt" action={<Button onClick={refresh}>Retry</Button>}>{error.message}</Notice>
        </div>}
        {locationNotice && integrityEligible && fullscreen.active && !terminal && <div className="mx-auto max-w-[1280px] px-6 py-4">
          <Notice title="Location check">{locationNotice}</Notice>
        </div>}
        {integrity.notice && !terminal && <div className="mx-auto max-w-[1280px] px-6 py-4">
          <Notice tone="warning" title="Integrity reporting"
            action={integrity.retryDelivery && <Button onClick={integrity.retryDelivery}>Retry reporting</Button>}>
            {integrity.notice}
          </Notice>
        </div>}
        {integrity.checking && !terminal && <div className="mx-auto max-w-[1280px] px-6 py-4">
          <Notice tone="warning" title="Checking your exam status" action={<Button onClick={() => void integrity.check()}>Check status</Button>}>
            Answer editing is paused until the server confirms your attempt state.
          </Notice>
        </div>}
        {integrity.uncertain && !terminal && <div className="mx-auto max-w-[1280px] px-6 py-4">
          <Notice tone="warning" title="Confirming an integrity report">Answer editing is paused while the report is retried.</Notice>
        </div>}
        {integrityEligible && !integrity.ready && !integrity.checking && !integrity.uncertain && <div className="mx-auto max-w-[1280px] px-6 py-4">
          {integrity.policyError
            ? <Notice tone="error" title="Could not verify exam policy" action={<Button onClick={integrity.retryPolicy}>Retry</Button>}>
                Verify the exam policy before continuing.
              </Notice>
            : <div role="status" className="flex items-center gap-2"><Spinner /> Verifying exam policy…</div>}
        </div>}
        {!value && !error && <div role="status" className="mx-auto flex max-w-[1280px] items-center gap-2 px-6 py-8 text-muted"><Spinner /> Verifying your attempt…</div>}
        {value && (!error || terminal) && (
          <>
            {terminal ? (
              <ExamStateCard submitted tone="success" icon="check"
                title={value.status === 'flagged' ? 'Exam submitted for review' : value.status === 'graded' ? 'Exam graded'
                  : submittedByDeadline ? 'Time is up. Your exam was submitted.' : 'Exam submitted'}
                actions={<LinkButton variant="primary" to="/student">Back to dashboard</LinkButton>}>
                <dl className="mt-5 grid grid-cols-2 gap-2 rounded-lg bg-surface-2 p-4 text-[14px]">
                  {Number.isFinite(submittedAtMs) && <>
                    <dt className="text-muted">Submitted at</dt>
                    <dd><time className="font-mono" dateTime={submittedAt!}>{new Date(submittedAtMs).toLocaleTimeString()}</time></dd>
                  </>}
                  <dt className="text-muted">Submission reason</dt>
                  <dd>{value.submitReason ? submissionReasonLabels[value.submitReason] : 'Unavailable'}</dd>
                  <dt className="text-muted">Status</dt><dd><Chip tone="info" icon="check">{value.status === 'flagged' ? 'Flagged for review' : value.status === 'graded' ? 'Graded' : 'Submitted'}</Chip></dd>
                </dl>
              </ExamStateCard>
            ) : value.status === 'locked' && !localCutoffReached ? (
              <ExamStateCard tone="error" icon="lock" title="Your attempt is locked"
                actions={<Button loading={checking} onClick={refresh}>Check status</Button>}>
                <p>{lockReasonText('lockReason' in value ? value.lockReason : null)}</p>
              </ExamStateCard>
            ) : localCutoffReached ? (
              <ExamStateCard tone="warning" icon="timer" title={serverConfirmedExpiry ? 'Time is up' : 'Answering is paused'}
                actions={<Button loading={checking} onClick={refresh}>Check status</Button>}>
                <p>{serverConfirmedExpiry ? 'The exam deadline has passed. Waiting for the server to finish submission.' : 'The exam has not yet been confirmed as expired.'}</p>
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
        {!terminal && submission.phase !== 'editing' && submission.phase !== 'terminal' && (
          <div className="mx-auto max-w-[720px] px-6 py-6">
            <Notice title={submission.phase === 'blocked' ? 'Submission paused' : 'Submitting your exam'}>
              {submission.phase === 'flushing' && 'Waiting for your answers to save…'}
              {submission.phase === 'submitting' && 'Waiting for confirmation from the server…'}
              {submission.phase === 'recovering' && 'Checking whether the server received your submission…'}
              {submission.phase === 'blocked' && <>
                <p>Submission has not been sent. Return to the exam to check any unsaved answers. The timer is still running.</p>
                <Button onClick={submission.keepWorking}>Keep working</Button>
              </>}
              {(submission.phase === 'retry' || submission.phase === 'uncertain') && <>
                <p>{submission.phase === 'retry' ? 'The server still shows your exam in progress.' : 'Your submission has not been confirmed.'}</p>
                <Button onClick={submission.check}>Check status</Button>
                {submission.phase === 'retry' && <Button variant="primary" disabled={!canSubmit() || autosave.hasUnresolved()}
                  onClick={submission.retry}>Retry submission</Button>}
              </>}
            </Notice>
          </div>
        )}
        {integrity.ready && protectedSnapshot && deadline && value?.status === 'in_progress' && !terminal && !localCutoffReached && submission.phase === 'editing' && (
          <ExamQuestions questions={value.questions} autosave={autosave} nav={navigation}
            visible={fullscreen.active && !error && connection === 'connected' && Boolean(getCredential())} refresh={refreshProtected} refreshing={checking}
            receivedAt={protectedSnapshot.receivedAt} flaggedIds={flaggedIds}
            onToggleFlag={(id) => setFlaggedIds((current) => {
              const next = new Set(current)
              if (next.has(id)) next.delete(id)
              else next.add(id)
              return next
            })}
            onSubmit={openConfirmation}
            canInteract={() => integrity.canEdit() && submission.canEdit() && fullscreen.ownsFullscreen() && Boolean(getCredential()) && performance.now() < deadline.localDeadline} />
        )}
        {confirmation && canOpenConfirmation && <Dialog open title="Submit your exam?" onClose={() => setConfirmation(false)}
          footer={<>
            <Button onClick={() => setConfirmation(false)}>Keep working</Button>
            <Button variant="primary" onClick={() => { setConfirmation(false); submission.start() }}>Submit exam</Button>
          </>}>
          <p>You cannot change answers after submitting.</p>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[['Answered', answered], ['Unanswered', (questions?.length ?? 0) - answered], ['Flagged', flagged]].map(([label, count]) => (
              <div key={label} className="rounded-lg bg-surface-2 p-3">
                <dt className="text-meta text-muted">{label}</dt><dd className="font-mono text-[20px]">{count}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-meta text-muted">Time remaining <span className="font-mono">{remainingLabel}</span></p>
        </Dialog>}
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
  flaggedIds, onToggleFlag, canInteract, onSubmit, nav }: {
  questions: AssignedQuestionResponse[]
  nav: ReturnType<typeof useQuestionNavigation>
  autosave: AnswerAutosave
  visible: boolean
  refresh: () => void
  refreshing: boolean
  receivedAt: number
  flaggedIds: ReadonlySet<string>
  onToggleFlag: (id: string) => void
  onSubmit: () => void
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
  const answeredIds = new Set(valid.filter(assigned => isAnswered(autosave, assigned)).map((assigned) => assigned.examQuestionId))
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
          onSubmit={onSubmit} onPrevious={() => { if (canInteract()) nav.previous() }} onNext={() => { if (canInteract()) nav.next() }} />
      </div>
      <div className="h-fit lg:sticky lg:top-24">
        <QuestionNavigation ids={ids} currentId={nav.currentId} flaggedIds={flaggedIds} isAnswered={(id) => answeredIds.has(id)}
          onSelect={(id) => { if (canInteract()) nav.select(id) }} />
      </div>
    </div>
  )
}

function isAnswered(autosave: AnswerAutosave, question: AssignedQuestionResponse) {
  const answer = autosave.effective(question)
  return question.type === 'short' ? answer.text.trim().length > 0 : answer.selectedOptionIds.length > 0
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

const lockReasonLabels: Record<string, string> = {
  violation_rule: 'You reached the integrity limit for this exam. Ask your teacher for help.',
  OUT_OF_AREA: 'Your location is outside the exam area. Ask your teacher for help.',
}

/** Known codes in plain words; any other reason (a teacher's own message) is shown as written. */
function lockReasonText(reason: string | null): string {
  if (!reason) return 'Ask your teacher for help.'
  return lockReasonLabels[reason] ?? reason
}

const submissionReasonLabels = {
  student: 'Submitted by you',
  time_up: 'Time expired',
  teacher: 'Submitted by your teacher',
  violation_rule: 'Integrity policy',
  session_ended: 'Exam session ended',
} as const
