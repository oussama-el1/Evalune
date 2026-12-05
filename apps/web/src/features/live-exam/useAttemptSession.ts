import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { PrepareAttemptResponse, RecoverAttemptResponse, StartAttemptResponse } from '@evalune/contracts'
import { getAuthenticationGeneration } from '@/lib/api'
import { attemptApi, isAttemptRejection } from './attempt-api'
import { reconcileExamDeadline, type ExamDeadline } from './useExamClock'

type Snapshot =
  | { kind: 'prepared'; value: PrepareAttemptResponse; receivedAt: number }
  | { kind: 'session'; value: StartAttemptResponse | RecoverAttemptResponse; receivedAt: number; deadline: ExamDeadline | null }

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
  const unreconciledStart = useRef<string | null>(null)
  // Keep timing across preparation and secure-route transitions within this
  // authenticated Exam scope. Only verified Attempts are recorded here.
  const deadlines = useRef(new Map<string, ExamDeadline>())
  const auth = getAuthenticationGeneration()

  useLayoutEffect(() => {
    setPending(null)
    setFeedback(null)
    return () => {
      current.current?.abort()
      current.current = null
    }
  }, [examId, routeKey, auth])

  const publishSession = useCallback((value: StartAttemptResponse | RecoverAttemptResponse, sentAt: number) => {
    const previous = deadlines.current.get(value.attemptId)
    const receivedAt = performance.now()
    if (value.endsAt === null) {
      if (previous) return false
      setSnapshot({ kind: 'session', value, receivedAt, deadline: null })
      return true
    }

    const deadline = reconcileExamDeadline(previous, Date.parse(value.serverTime), Date.parse(value.endsAt), sentAt)
    if (!deadline) return false
    deadlines.current.set(value.attemptId, deadline)
    setSnapshot({ kind: 'session', value, receivedAt, deadline })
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
          if (matches(value, examId, attemptId) && !isPreStart(value) && publishSession(value, sentAt)) {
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
        const value = await attemptApi.recover(attemptId, signal)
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
        if (!publishSession(value, sentAt)) {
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

  /** Reuse the lifecycle owner's serialized Recovery for Answer reconciliation. */
  const reconcileAnswers = useCallback(async (attemptId: string): Promise<RecoverAttemptResponse | null> => {
    const value = await transact('recovering', async (signal, active) => {
      const sentAt = performance.now()
      const recovered = await attemptApi.recover(attemptId, signal)
      if (!active() || !matches(recovered, examId, attemptId) || !publishSession(recovered, sentAt)) return null
      return recovered
    })
    return value ?? null
  }, [examId, publishSession, transact])

  return { snapshot, pending, feedback, prepare, confirmRules, run, reconcileAnswers }
}

function startUnconfirmed(attemptId: string): Feedback {
  return {
    attemptId,
    kind: 'unconfirmed',
    message: 'We could not verify whether your exam started. Check its status before trying again.',
  }
}
