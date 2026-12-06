import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PrepareAttemptResponse, RecoverAttemptResponse, StartAttemptResponse, SubmitAttemptResponse } from '@evalune/contracts'
import { getAuthenticationGeneration } from '@/lib/api'
import { attemptApi, isAttemptRejection } from './attempt-api'
import { reconcileExamDeadline, type ExamDeadline } from './useExamClock'

type Snapshot =
  | { kind: 'prepared'; value: PrepareAttemptResponse; receivedAt: number }
  | { kind: 'session'; value: RecoverAttemptResponse; contentAccess: 'metadata' | 'protected'; receivedAt: number; deadline: ExamDeadline | null }

type ProtectedRecovery = {
  attemptId: string
  token: string
  controller: AbortController
  isCurrent: () => boolean
  response: Promise<RecoverAttemptResponse | null>
}
type Operation = 'preparing' | 'accepting' | 'checking-rules' | 'fullscreen' | 'starting' | 'recovering'
type Feedback = {
  attemptId?: string
  kind: 'prepare-error' | 'rules-error' | 'rules-unconfirmed' | 'rejected' | 'unconfirmed' | 'recovery-error'
  message: string
}

function isPreStart(value: StartAttemptResponse | RecoverAttemptResponse) {
  return (value.status === 'invited' || value.status === 'ready') && value.startedAt === null
}

function matches(value: StartAttemptResponse | RecoverAttemptResponse | undefined, examId: string, attemptId: string) {
  if (!value || value.examId !== examId || value.attemptId !== attemptId || !validDate(value.serverTime)) return false
  if (isPreStart(value)) return value.endsAt === null
  return ['in_progress', 'disconnected', 'locked', 'submitted', 'flagged', 'graded'].includes(value.status)
    && validDate(value.startedAt) && validDate(value.endsAt) && Date.parse(value.startedAt) < Date.parse(value.endsAt)
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function matchesPreparation(value: PrepareAttemptResponse | undefined, examId: string, attemptId?: string): value is PrepareAttemptResponse {
  if (!value || value.examId !== examId || !value.attemptId || (attemptId && value.attemptId !== attemptId)
    || !validDate(value.serverTime)) return false
  const gates = value.gates
  return typeof gates?.ready === 'boolean' && typeof gates.systemPassed === 'boolean'
    && typeof gates.locationPassed === 'boolean' && (gates.rulesAccepted === true
      ? validDate(value.rulesAcceptedAt)
      : gates.rulesAccepted === false && value.rulesAcceptedAt === null)
}

/** A single authoritative snapshot. Browser fullscreen and transport feedback are separate. */
export function useAttemptSession(examId: string, routeKey: string) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [pending, setPending] = useState<Operation | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const current = useRef<AbortController | null>(null)
  const protectedRequest = useRef<ProtectedRecovery | null>(null)
  const unreconciledStart = useRef<string | null>(null)
  // Keep timing across preparation and secure-route transitions within this
  // authenticated Exam scope. Only verified Attempts are recorded here.
  const deadlines = useRef(new Map<string, ExamDeadline>())
  const auth = getAuthenticationGeneration()
  const scope = useMemo(() => ({ active: false }), [examId, routeKey, auth])
  const observations = useRef(new Map<string, RecoverAttemptResponse>())

  useLayoutEffect(() => {
    scope.active = true
    setPending(null)
    setFeedback(null)
    return () => {
      scope.active = false
      current.current?.abort()
      current.current = null
      protectedRequest.current?.controller.abort()
      protectedRequest.current = null
    }
  }, [examId, routeKey, auth, scope])

  const publishSession = useCallback((
    value: RecoverAttemptResponse, sentAt: number, contentAccess: 'metadata' | 'protected', preserveDeadline = false,
  ) => {
    const observed = observations.current.get(value.attemptId)
    const serverTime = Date.parse(value.serverTime)
    if (observed) {
      const previousTime = Date.parse(observed.serverTime)
      if (serverTime < previousTime) return false
      if (observed.submittedAt) {
        if (value.submittedAt !== observed.submittedAt || value.submitReason !== observed.submitReason) return false
        // At equal server times retain established terminal state. A strictly
        // newer observation may change terminal status without changing its receipt.
        if (serverTime === previousTime && value.status !== observed.status) return false
      }
    }
    const previous = deadlines.current.get(value.attemptId)
    const receivedAt = performance.now()
    let deadline: ExamDeadline | null = null
    if (preserveDeadline) {
      deadline = previous ?? null
    } else if (value.endsAt === null) {
      if (previous) return false
    } else {
      deadline = reconcileExamDeadline(previous, Date.parse(value.serverTime), Date.parse(value.endsAt), sentAt)
      if (!deadline) return false
      deadlines.current.set(value.attemptId, deadline)
    }

    observations.current.set(value.attemptId, value)
    setSnapshot(current => {
      if (current?.kind === 'session' && current.value.attemptId === value.attemptId
        && current.value.submittedAt && !value.submittedAt) return current
      // Discovery may finish after protected Recovery. Preserve admitted content
      // for the same lifecycle state, even when discovery samples a newer clock.
      if (contentAccess === 'metadata' && current?.kind === 'session' && current.contentAccess === 'protected'
        && current.value.attemptId === value.attemptId && current.value.status === value.status
        && (!deadline || deadline.serverTime < deadline.endsAt)) {
        return { ...current, deadline, value: { ...value, questions: current.value.questions, answers: current.value.answers } }
      }
      return { kind: 'session', value, receivedAt, deadline, contentAccess }
    })
    return true
  }, [])

  const transact = useCallback(async <T,>(step: Operation, work: (signal: AbortSignal, active: () => boolean) => Promise<T>): Promise<T | undefined> => {
    if (current.current || auth.ended || auth !== getAuthenticationGeneration()) return
    const controller = new AbortController()
    current.current = controller
    const active = () => current.current === controller && !controller.signal.aborted
      && auth === getAuthenticationGeneration()
    setFeedback(null)
    setPending(step)
    try {
      return await work(controller.signal, active)
    } finally {
      if (active()) {
        current.current = null
        setPending(null)
      }
    }
  }, [auth, routeKey, examId])

  const prepare = useCallback(() => transact('preparing', async (signal, active) => {
    setSnapshot(null)
    try {
      const value = await attemptApi.prepare(examId, signal)
      if (!active()) return
      if (!matchesPreparation(value, examId)) throw new Error('The server returned invalid exam preparation data.')
      setSnapshot({ kind: 'prepared', value, receivedAt: performance.now() })
      if (unreconciledStart.current === value.attemptId) setFeedback(startUnconfirmed(value.attemptId))
    } catch (cause) {
      if (active()) setFeedback({
        kind: 'prepare-error',
        message: cause instanceof Error ? cause.message : 'Could not prepare your exam.',
      })
    }
  }), [examId, transact])

  function confirmRules(attemptId: string, checkOnly: boolean) {
    return transact(checkOnly ? 'checking-rules' : 'accepting', async (signal, active) => {
      if (!checkOnly) {
        try {
          const value = await attemptApi.acceptRules(attemptId, signal)
          if (!active()) return
          if (matchesPreparation(value, examId, attemptId) && value.gates.rulesAccepted) {
            setSnapshot({ kind: 'prepared', value, receivedAt: performance.now() })
            return
          }
        } catch (cause) {
          if (!active()) return
          if (isAttemptRejection(cause)) {
            setFeedback({ attemptId, kind: 'rules-error', message: cause.message })
            return
          }
        }
      }

      setPending('checking-rules')
      try {
        const value = await attemptApi.prepare(examId, signal)
        if (!active()) return
        if (!matchesPreparation(value, examId, attemptId)) throw new Error('Attempt did not match.')
        setSnapshot({ kind: 'prepared', value, receivedAt: performance.now() })
      } catch {
        if (active()) setFeedback({
          attemptId, kind: 'rules-unconfirmed', message: 'We could not verify whether your acceptance was saved. Check its status before trying again.',
        })
      }
    })
  }

  const run = useCallback((attemptId: string, enter?: () => Promise<boolean>, open?: () => void) =>
    transact(enter ? 'fullscreen' : 'recovering', async (signal, active) => {
      if (enter) {
        if (unreconciledStart.current === attemptId) {
          setFeedback(startUnconfirmed(attemptId))
          return
        }
        // The click must reach the browser before any network await.
        if (!(await enter()) || !active()) return
        setPending('starting')
        unreconciledStart.current = attemptId
        try {
          const sentAt = performance.now()
          const value = await attemptApi.start(attemptId, signal)
          if (!active()) return
          if (matches(value, examId, attemptId) && !isPreStart(value) && publishSession({ ...value, questions: [], answers: [],
            submittedAt: null, submitReason: null, lockReason: null }, sentAt, 'metadata')) {
            unreconciledStart.current = null
            open?.()
            return
          }
        } catch (cause) {
          if (!active()) return
          if (isAttemptRejection(cause)) {
            unreconciledStart.current = null
            setFeedback({ attemptId, kind: 'rejected', message: cause.message })
            return
          }
        }
      }

      setPending('recovering')
      try {
        const sentAt = performance.now()
        const value = await attemptApi.discover(attemptId, signal)
        if (!active()) return
        if (!matches(value, examId, attemptId)) throw new Error('The server returned an invalid Attempt.')
        if (open && isPreStart(value)) {
          if (deadlines.current.has(attemptId)) {
            setFeedback(startUnconfirmed(attemptId))
            return
          }
          if (unreconciledStart.current === attemptId) unreconciledStart.current = null
          const preparation = await attemptApi.prepare(examId, signal)
          if (!active()) return
          if (!matchesPreparation(preparation, examId, attemptId)) throw new Error('Attempt did not match.')
          setSnapshot({ kind: 'prepared', value: preparation, receivedAt: performance.now() })
          if (preparation.status !== 'ready' && preparation.status !== 'invited') open()
          return
        }
        if (!publishSession({ ...value, questions: [], answers: [] }, sentAt, 'metadata')) {
          if (open) setFeedback(startUnconfirmed(attemptId))
          return
        }
        if (unreconciledStart.current === attemptId) unreconciledStart.current = null
        if (!isPreStart(value)) open?.()
      } catch (cause) {
        if (!active()) return
        setFeedback(open ? startUnconfirmed(attemptId) : {
          attemptId,
          kind: 'recovery-error',
          message: isAttemptRejection(cause) ? cause.message : 'Could not verify your attempt. Try again.',
        })
      }
    }), [examId, publishSession, transact])

  /** Share a protected read within the same live lease. Retired reads cannot block its successor. */
  const reconcileAnswers = useCallback((attemptId: string, token: string, isCurrent: () => boolean): Promise<RecoverAttemptResponse | null> => {
    if (auth.ended || auth !== getAuthenticationGeneration() || !isCurrent()) return Promise.resolve(null)
    const pending = protectedRequest.current
    if (pending?.attemptId === attemptId && pending.token === token && pending.isCurrent()) return pending.response

    pending?.controller.abort()
    const controller = new AbortController()
    const active = () => protectedRequest.current?.controller === controller && !controller.signal.aborted
      && auth === getAuthenticationGeneration() && isCurrent()
    const sentAt = performance.now()
    // A stalled response cannot hold the current lease in reconciliation indefinitely.
    const timeout = window.setTimeout(() => controller.abort(), 8000)
    const response = attemptApi.recover(attemptId, controller.signal, token).then(recovered => {
      if (!active()) return null
      if (recovered?.contentAccess !== 'protected') throw new Error('Protected exam content was not returned.')
      if (!matches(recovered, examId, attemptId)) throw new Error('The server returned an invalid Attempt.')
      return publishSession(recovered, sentAt, 'protected') ? recovered : null
    }).finally(() => {
      window.clearTimeout(timeout)
      if (protectedRequest.current?.controller === controller) protectedRequest.current = null
    })
    protectedRequest.current = { attemptId, token, controller, isCurrent, response }
    return response
  }, [auth, examId, publishSession])

  const discoverSubmission = useCallback(async (attemptId: string, signal: AbortSignal) => {
    const sentAt = performance.now()
    const value = await attemptApi.discover(attemptId, signal)
    if (signal.aborted || auth !== getAuthenticationGeneration() || auth.ended) return null
    if (value?.contentAccess !== 'metadata' || !matches(value, examId, attemptId)) {
      throw new Error('The server returned an invalid Attempt.')
    }
    return publishSession({ ...value, questions: [], answers: [] }, sentAt, 'metadata') ? value : null
  }, [auth, examId, publishSession])

  const confirmSubmission = useCallback((attemptId: string, receipt: SubmitAttemptResponse) => {
    if (auth !== getAuthenticationGeneration() || auth.ended || receipt?.attemptId !== attemptId
      || receipt.examId !== examId || !['submitted', 'flagged', 'graded'].includes(receipt.status)
      || !validDate(receipt.submittedAt) || !validDate(receipt.serverTime)
      || Date.parse(receipt.submittedAt) > Date.parse(receipt.serverTime)
      || !['student', 'time_up', 'teacher', 'violation_rule', 'session_ended'].includes(receipt.submitReason)) return false
    if (!scope.active) return false
    const observed = observations.current.get(attemptId)
    if (!observed) return false
    const accepted = publishSession({ ...observed, ...receipt, questions: [], answers: [] },
      performance.now(), 'metadata', true)
    if (accepted) setFeedback(null)
    return accepted
  }, [auth, examId, publishSession, scope])

  return { snapshot, pending, feedback, prepare, confirmRules, run, reconcileAnswers, discoverSubmission, confirmSubmission }
}

function startUnconfirmed(attemptId: string): Feedback {
  return {
    attemptId,
    kind: 'unconfirmed',
    message: 'We could not verify whether your exam started. Check its status before trying again.',
  }
}
