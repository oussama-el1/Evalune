import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { PrepareAttemptResponse, StudentExam } from '@evalune/contracts'
import { Button, Icon, Notice, Spinner } from '@evalune/ui'
import { getAuthenticationGeneration } from '@/lib/api'
import { formatMoment, nominalExamEnding } from '@/components/exam/exam-dates'
import { useSession } from '@/lib/session'
import { NotFoundPage } from '@/features/public/SystemPages'
import { LoadError } from './StudentDashboardPage'
import { useStudentExams } from './student-exams-api'
import { secureExamPath, useExamSession } from './StudentExamSession'
import { attemptEntry } from './student-exam-view'
import { useExamClock } from './useExamClock'

export function StudentWaitingRoom() {
  const { examId = '' } = useParams()
  const { state } = useSession()
  const { load, retry } = useStudentExams()
  if (load.kind === 'idle') return null
  if (load.kind === 'loading') return <Loading label="Loading your exam" />
  if (load.kind === 'error') return <LoadError onRetry={retry} />
  const exam = load.exams.find((item) => item.id === examId)
  if (!exam) return <NotFoundPage />
  const existing = exam.myStatus === 'joined' && exam.entryAvailability !== 'unavailable'
    ? attemptEntry(exam.id, exam.myAttempt) : null
  if (existing) return <Notice title={existing.statusLabel}>
    <Link className="underline" to={existing.to} state={{ examTitle: exam.title }}>{existing.label}</Link>
  </Notice>
  if (exam.myStatus !== 'joined' || !['lobby', 'start'].includes(exam.entryAvailability)) {
    return <Unavailable title="Waiting room unavailable" message="This exam is not currently available to start." examId={examId} />
  }
  const studentId = state.status === 'signed-in' ? state.session.user.id : ''
  const generation = getAuthenticationGeneration()
  return <Waiting key={`${examId}:${studentId}:${generation.id}`} exam={exam} />
}

export function Waiting({ exam }: { exam: StudentExam }) {
  const { attempt, fullscreen } = useExamSession()
  const navigate = useNavigate()
  const prepared = attempt.snapshot?.kind === 'prepared' ? attempt.snapshot.value : null
  const now = useExamClock(Boolean(prepared?.gates.ready))
  const estimatedServerTime = prepared && attempt.snapshot
    ? Date.parse(prepared.serverTime) + Math.max(0, now - attempt.snapshot.receivedAt) : NaN
  const nominalEnd = exam.type === 'on_site' ? nominalExamEnding(exam.windowStartsAt, exam.durationMinutes) : null
  const opensAt = Date.parse(exam.windowStartsAt)
  const closesAt = Date.parse(exam.windowEndsAt)
  const secondsUntilOpen = Math.max(0, Math.ceil((opensAt - estimatedServerTime) / 1000))
  const startWindowOpen = exam.entryAvailability === 'start' && estimatedServerTime >= opensAt && estimatedServerTime < closesAt
  const feedback = attempt.feedback?.attemptId === prepared?.attemptId ? attempt.feedback : null
  const prepareError = attempt.feedback?.kind === 'prepare-error' ? attempt.feedback.message : null
  const { prepare, confirmRules, pending } = attempt

  useEffect(() => {
    // Let Strict Mode retire its first setup before preparing.
    let retired = false
    queueMicrotask(() => { if (!retired) void prepare() })
    return () => { retired = true }
  }, [prepare])

  function openExam(attemptId: string) {
    navigate(secureExamPath(exam.id, attemptId), { replace: true, state: { examTitle: exam.title } })
  }

  return (
    <div className="mx-auto max-w-[520px] py-10 text-center">
      <title>{`${exam.title} · Waiting room · Evalune`}</title>
      <p className="text-meta text-muted">{exam.title}</p>
      <h1 className="mt-2 text-title font-semibold text-ink">
        {!prepared && !prepareError ? 'Preparing your exam' : prepared?.gates.ready ? 'Ready' : 'Waiting room'}
      </h1>
      {!prepared && !prepareError && <Loading label="Checking your exam access" />}
      {prepareError && (
        <div className="mt-8 text-left"><Notice tone="error" title="Could not prepare your exam"
          action={<Button onClick={() => void prepare()}>Retry</Button>}>{prepareError}</Notice></div>
      )}
      {prepared && (
        <div className="mt-6 space-y-6">
          {prepared.gates.ready && estimatedServerTime < opensAt && Number.isFinite(secondsUntilOpen) && (
            <p role="timer" aria-label="Time until exam opens" className="font-mono text-[56px] font-medium leading-none tabular-nums">
              {String(Math.floor(secondsUntilOpen / 60)).padStart(2, '0')}:{String(secondsUntilOpen % 60).padStart(2, '0')}
            </p>
          )}
          <p className="text-[14px] text-muted">
            {nominalEnd
              ? `${exam.entryAvailability === 'start' ? 'The scheduled exam has begun.' : 'Answering time begins at the scheduled opening.'} The exam is scheduled to end ${formatMoment(nominalEnd)}. Starting late leaves less time. Teacher-granted extra time can extend your deadline.`
              : `Your ${exam.durationMinutes}-minute duration begins when you start, plus any teacher-granted extra time.`}
            {' The exam opens in fullscreen.'}
          </p>
          {prepared.status !== 'ready' && prepared.status !== 'invited' ? (
            <Notice title="An attempt already exists">
              <Link className="underline" to={secureExamPath(exam.id, prepared.attemptId)} state={{ examTitle: exam.title }}>Open secure exam</Link>
            </Notice>
          ) : (
            <>
              {pending === 'checking-rules' ? <Loading label="Checking whether your acceptance was saved" /> : feedback?.kind === 'rules-unconfirmed' ? (
                <Notice tone="warning" title="Rules acceptance unconfirmed"
                  action={<Button onClick={() => void confirmRules(prepared.attemptId, true)}>Check acceptance</Button>}>
                  {feedback.message}
                </Notice>
              ) : (
                <>
                  <div className="text-left"><GateState value={prepared} exam={exam} /></div>
                  {!prepared.gates.rulesAccepted && (
                    <Button variant="secondary" loading={pending === 'accepting'} onClick={() => void confirmRules(prepared.attemptId, false)}>
                      I understand and accept the exam rules
                    </Button>
                  )}
                </>
              )}
              {feedback?.kind === 'rules-error' && <Notice tone="error" title="Rules acceptance failed">{feedback.message}</Notice>}
              {prepared.gates.ready && prepared.gates.rulesAccepted && (
                <div className="space-y-4">
                  {feedback?.kind === 'unconfirmed' ? (
                    <Notice tone="warning" title="Start unconfirmed"
                      action={<Button onClick={() => void attempt.run(prepared.attemptId, undefined, () => openExam(prepared.attemptId))}>Check status</Button>}>
                      {feedback.message}
                    </Notice>
                  ) : attempt.pending === 'recovering' ? <Loading label="Checking whether your exam started" /> : (
                    <Button variant="primary" size="lg" icon="fullscreen" loading={Boolean(attempt.pending)}
                      disabled={!startWindowOpen || prepared.status !== 'ready'}
                      onClick={() => void attempt.run(prepared.attemptId, fullscreen.enter, () => openExam(prepared.attemptId))}>
                      {fullscreen.active ? 'Start exam' : 'Enter fullscreen and start'}
                    </Button>
                  )}
                  {!startWindowOpen && <p className="text-meta text-muted">
                    {estimatedServerTime < opensAt ? 'The exam has not opened for starting yet.' : 'The start window is unavailable.'}
                  </p>}
                  {fullscreen.error && <Notice tone="error" title="Fullscreen unavailable">{fullscreen.error}</Notice>}
                  {feedback?.kind === 'rejected' && <Notice tone="error" title="Could not start your exam">{feedback.message}</Notice>}
                </div>
              )}
            </>
          )}
          <p className="flex items-center justify-center gap-2 text-meta text-muted">
            <Icon name="clock" size={14} />Server time at last check <time dateTime={prepared.serverTime} className="font-mono">
              {new Date(prepared.serverTime).toLocaleTimeString()}
            </time>
          </p>
          <p className="text-meta text-muted"><Link className="underline" to={`/student/exams/${exam.id}/lobby`}>Return to lobby</Link></p>
        </div>
      )}
    </div>
  )
}

function GateState({ value, exam }: { value: PrepareAttemptResponse; exam: StudentExam }) {
  const missing = [!value.gates.systemPassed && 'System check',
    exam.type === 'on_site' && !value.gates.locationPassed && 'Location check',
    !value.gates.rulesAccepted && 'Exam rules'].filter(Boolean)
  if (missing.length === 0) return <Notice tone="success" title="Checks complete">Your server-recorded checks and rules acceptance are complete.</Notice>
  return <Notice title="Complete the required steps">{missing.join(', ')}. Return to the lobby for checks; accept the rules here.</Notice>
}

export function Loading({ label }: { label: string }) {
  return <div role="status" className="mt-8 flex items-center justify-center gap-2 text-[14px] text-muted"><Spinner />{label}…</div>
}

export function Unavailable({ title, message, examId }: { title: string; message: string; examId: string }) {
  return <div className="mx-auto max-w-[720px] px-4 py-12"><Notice title={title}>{message} <Link className="underline" to={`/student/exams/${examId}`}>Exam details</Link></Notice></div>
}
