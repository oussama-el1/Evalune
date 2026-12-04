import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { PrepareAttemptResponse, StudentExam } from '@evalune/contracts'
import { Button, Notice, Spinner } from '@evalune/ui'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { NotFoundPage } from '@/features/public/SystemPages'
import { LoadError } from './StudentDashboardPage'
import { useStudentExams } from './student-exams-api'
import { attemptApi } from './attempt-api'
import { useExamFullscreen } from './use-exam-fullscreen'
import { usePreparedAttempt } from './usePreparedAttempt'

export function StudentWaitingRoom() {
  const { examId = '' } = useParams()
  const { state } = useSession()
  const { load, retry } = useStudentExams()
  if (load.kind === 'idle') return null
  if (load.kind === 'loading') return <Loading label="Loading your exam" />
  if (load.kind === 'error') return <LoadError onRetry={retry} />
  const exam = load.exams.find((item) => item.id === examId)
  if (!exam) return <NotFoundPage />
  if (exam.myStatus !== 'joined' || !['published', 'open'].includes(exam.status)) {
    return <Unavailable title="Waiting room unavailable" message="This exam is not currently available to start." examId={examId} />
  }
  const studentId = state.status === 'signed-in' ? state.session.user.id : ''
  const generation = getAuthenticationGeneration()
  return <Waiting key={`${examId}:${studentId}:${generation.id}`} exam={exam} />
}

export function Waiting({ exam }: { exam: StudentExam }) {
  const { load, setLoad, retry } = usePreparedAttempt(exam.id)
  const [phase, setPhase] = useState<'idle' | 'accepting' | 'checking' | 'unconfirmed'>('idle')
  const [actionError, setActionError] = useState<string | null>(null)
  const operation = useRef<AbortController | null>(null)
  const fullscreen = useExamFullscreen()
  const authentication = getAuthenticationGeneration()

  useLayoutEffect(() => () => {
    operation.current?.abort()
    operation.current = null
  }, [exam.id, authentication])

  async function confirmRules(checkOnly: boolean) {
    if (load.kind !== 'ready' || load.value.gates.rulesAccepted || operation.current
      || authentication.ended || authentication !== getAuthenticationGeneration()
      || (checkOnly ? phase !== 'unconfirmed' : phase !== 'idle')) return

    const { attemptId } = load.value
    const controller = new AbortController()
    operation.current = controller
    const isCurrent = () => operation.current === controller && !controller.signal.aborted
      && authentication === getAuthenticationGeneration()

    setActionError(null)
    try {
      if (!checkOnly) {
        setPhase('accepting')
        try {
          const value = await attemptApi.acceptRules(attemptId, controller.signal)
          if (!isCurrent()) return
          if (matchesAttempt(value, exam.id, attemptId) && value.gates.rulesAccepted) {
            setLoad({ kind: 'ready', value })
            setPhase('idle')
            return
          }
        } catch (cause) {
          if (!isCurrent()) return
          if (isRulesRejection(cause)) {
            setActionError(cause.message)
            setPhase('idle')
            return
          }
        }
      }

      setPhase('checking')
      try {
        const value = await attemptApi.prepare(exam.id, controller.signal)
        if (!isCurrent()) return
        if (!matchesAttempt(value, exam.id, attemptId)) {
          setPhase('unconfirmed')
          return
        }
        setLoad({ kind: 'ready', value })
        setPhase('idle')
      } catch {
        if (isCurrent()) setPhase('unconfirmed')
      }
    } finally {
      if (isCurrent()) operation.current = null
    }
  }

  return (
    <div className="mx-auto max-w-[720px] px-4 py-10 text-center sm:py-16">
      <title>{`${exam.title} · Waiting room · Evalune`}</title>
      <p className="text-meta text-muted">{exam.title}</p>
      <h1 className="mt-2 text-[30px] font-semibold leading-[38px] text-ink">
        {load.kind === 'loading' ? 'Preparing your exam' : load.kind === 'ready' && load.value.gates.ready ? 'Ready' : 'Waiting room'}
      </h1>
      {load.kind === 'loading' && <Loading label="Checking your exam access" />}
      {load.kind === 'error' && (
        <div className="mt-8 text-left"><Notice tone="error" title={load.title}
          action={<Button onClick={retry}>Retry</Button>}>{load.message}</Notice></div>
      )}
      {load.kind === 'ready' && (
        <div className="mt-8 space-y-6">
          <p className="text-[14px] text-muted">Your {exam.durationMinutes}-minute attempt begins only when the server starts it. The exam opens in fullscreen.</p>
          {load.value.status === 'in_progress' ? (
            <Notice title="Attempt already started">Question recovery is not available yet. Your attempt has not been restarted. <Link className="underline" to={`/student/exams/${exam.id}/secure`}>Open secure exam</Link></Notice>
          ) : load.value.status !== 'ready' && load.value.status !== 'invited' ? (
            <Notice title="Attempt unavailable">The server reports this attempt as {load.value.status.replaceAll('_', ' ')}. It cannot start from the waiting room.</Notice>
          ) : (
            <>
              {phase === 'checking' ? <Loading label="Checking whether your acceptance was saved" /> : phase === 'unconfirmed' ? (
                <Notice tone="warning" title="Rules acceptance unconfirmed"
                  action={<Button onClick={() => void confirmRules(true)}>Check acceptance</Button>}>
                  We could not verify whether your acceptance was saved. Check its status before trying again.
                </Notice>
              ) : (
                <>
                  <div className="text-left"><GateState value={load.value} exam={exam} /></div>
                  {!load.value.gates.rulesAccepted && (
                    <Button variant="secondary" loading={phase === 'accepting'} onClick={() => void confirmRules(false)}>
                      I understand and accept the exam rules
                    </Button>
                  )}
                </>
              )}
              {actionError && <Notice tone="error" title="Rules acceptance failed">{actionError}</Notice>}
              {load.value.gates.ready && (
                <div className="space-y-4">
                  <Button variant="primary" onClick={() => void fullscreen.enter()} disabled={fullscreen.active}>Enter fullscreen</Button>
                  {fullscreen.active && <p className="text-meta text-leaf">Fullscreen is active.</p>}
                  {fullscreen.error && <Notice tone="error" title="Fullscreen unavailable">{fullscreen.error}</Notice>}
                  <Notice title="Starting is temporarily unavailable">Your assigned questions cannot be displayed yet. Your attempt has not started, so its timer has not begun.</Notice>
                  <Button variant="primary" disabled>Start exam unavailable</Button>
                </div>
              )}
            </>
          )}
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

function matchesAttempt(value: PrepareAttemptResponse | undefined, examId: string, attemptId: string): value is PrepareAttemptResponse {
  if (value?.examId !== examId || value.attemptId !== attemptId) return false
  const accepted = value.gates?.rulesAccepted
  return accepted === false ? value.rulesAcceptedAt === null
    : accepted === true && typeof value.rulesAcceptedAt === 'string' && Number.isFinite(Date.parse(value.rulesAcceptedAt))
}

function isRulesRejection(cause: unknown): cause is ApiError {
  if (!(cause instanceof ApiError)) return false
  // These codes are emitted by the auth, role and parameter guards or by the
  // rules transaction when it rejects. Transport and generic HTTP failures are ambiguous.
  switch (cause.status) {
    case 401: return ['UNAUTHENTICATED', 'SESSION_EXPIRED', 'SESSION_REVOKED'].includes(cause.code)
    case 403: return cause.code === 'FORBIDDEN'
    case 404: return cause.code === 'NOT_FOUND'
    case 409: return cause.code === 'CONFLICT' || cause.code === 'ORGANIZATION_SUSPENDED'
    case 422: return cause.code === 'VALIDATION_FAILED'
    default: return false
  }
}
