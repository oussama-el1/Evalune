import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AttemptStatus, type IntegrityEventResponse, type IntegrityWarning } from '@evalune/contracts'
import { getAuthenticationGeneration } from '@/lib/api'
import { createIntegrityQueue, type IntegrityDeliveryFailure } from './integrity-event-queue'
import { lockMaximumEscape, observeIntegrityBrowser } from './integrity-browser-events'
import { getIntegrityPolicy, submitIntegrityEvents } from './student-integrity-api'

type Policy = Awaited<ReturnType<typeof getIntegrityPolicy>>
type Options = {
  examId: string
  attemptId: string
  loadPolicy: boolean
  eligible: boolean
  canReplayLocked: boolean
  terminal: boolean
  fullscreen: boolean
  canCapture: () => boolean
  getCredential: () => string | undefined
  subscribeExit: (listener: () => void) => () => void
  reconcile: (signal: AbortSignal) => Promise<boolean>
}

function validReceipt(reply: IntegrityEventResponse, attemptId: string) {
  return reply?.attemptId === attemptId && Object.values(AttemptStatus).includes(reply.attemptStatus)
    && Number.isSafeInteger(reply.violationCount) && reply.violationCount >= 0
    && (reply.warningsRemaining === null || Number.isSafeInteger(reply.warningsRemaining) && reply.warningsRemaining >= 0)
    && Array.isArray(reply.warnings) && reply.warnings.every(warning =>
      typeof warning?.eventId === 'string' && typeof warning.message === 'string')
}

const failures: Record<IntegrityDeliveryFailure, string> = {
  authorization: 'The exam connection or your access could not be verified.',
  conflict: 'The server could not accept the report in the current attempt state.',
  validation: 'The server rejected the format of an integrity report.',
  limit: 'This attempt has reached its integrity reporting limit.',
  transport: 'Some integrity reports could not be confirmed.',
}

export function useStudentIntegrity(options: Options) {
  const { attemptId, examId, loadPolicy, eligible, canReplayLocked, terminal, fullscreen, subscribeExit } = options
  const auth = getAuthenticationGeneration()
  const latest = useRef(options)
  latest.current = options
  const [policy, setPolicy] = useState<Policy>()
  const [policyError, setPolicyError] = useState(false)
  const [policyRetry, setPolicyRetry] = useState(0)
  const [receipt, setReceipt] = useState<IntegrityEventResponse>()
  const [warnings, setWarnings] = useState<IntegrityWarning[]>([])
  const [notice, setNotice] = useState<string>()
  const [checking, setChecking] = useState(false)
  const pendingCheck = useRef(false)
  const checkInFlight = useRef<AbortController | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const uncertainRef = useRef(false)
  const [deliveryFailure, setDeliveryFailure] = useState<IntegrityDeliveryFailure>()
  const live = useRef(false)
  const queue = useRef<ReturnType<typeof createIntegrityQueue> | null>(null)
  const stopped = useRef(false)
  const browser = useRef<ReturnType<typeof observeIntegrityBrowser> | null>(null)

  const current = useCallback(() => live.current && auth === getAuthenticationGeneration() && !auth.ended, [auth])
  const check = useCallback(async () => {
    if (!current() || checkInFlight.current) return
    const controller = new AbortController()
    pendingCheck.current = true
    checkInFlight.current = controller
    setChecking(true)
    try {
      const confirmed = await latest.current.reconcile(controller.signal)
      if (current() && !controller.signal.aborted && confirmed) {
        pendingCheck.current = false
        setChecking(false)
      }
    } finally {
      if (checkInFlight.current === controller) checkInFlight.current = null
    }
  }, [current])

  useEffect(() => {
    if (!loadPolicy || policy) return
    const controller = new AbortController()
    setPolicyError(false)
    queueMicrotask(() => {
      if (!current() || controller.signal.aborted) return
      void getIntegrityPolicy(examId, controller.signal).then(value => {
        if (current() && !controller.signal.aborted) setPolicy(value)
      }).catch(() => {
        if (current() && !controller.signal.aborted) setPolicyError(true)
      })
    })
    return () => controller.abort()
  }, [current, examId, loadPolicy, policy, policyRetry])

  useLayoutEffect(() => {
    live.current = true
    stopped.current = false
    const reporter = createIntegrityQueue({
      eligible: replaying => current() && (latest.current.eligible || (replaying && latest.current.canReplayLocked))
        && !latest.current.terminal
        && Boolean(latest.current.getCredential()),
      send: async (batch, signal) => {
        const credential = latest.current.getCredential()
        if (!credential) throw new Error('Exam connection changed.')
        const reply = await submitIntegrityEvents(attemptId, batch, credential, signal)
        if (!validReceipt(reply, attemptId)) throw new Error('Invalid integrity receipt.')
        if (current() && !latest.current.terminal && latest.current.getCredential() !== credential) {
          throw new Error('Exam connection changed.')
        }
        return reply
      },
      received: reply => {
        if (!current()) return
        uncertainRef.current = false
        setUncertain(false)
        setReceipt(reply)
        setWarnings(previous => {
          const distinct = new Map(previous.map(warning => [warning.eventId, warning]))
          for (const warning of reply.warnings) if (!distinct.has(warning.eventId)) distinct.set(warning.eventId, warning)
          return [...distinct.values()]
        })
        if (reply.attemptStatus !== 'in_progress') {
          reporter.discardPending()
          reporter.setEnabled(false)
          void check()
        }
      },
      uncertain: () => {
        if (!current()) return
        uncertainRef.current = true
        setUncertain(true)
      },
      failed: failure => {
        if (!current()) return
        stopped.current = true
        uncertainRef.current = false
        setUncertain(false)
        setDeliveryFailure(failure)
        setNotice(failures[failure])
        void check()
      },
      overflow: () => setNotice('The integrity reporting queue is full. Some new observations were not queued.'),
    })
    queue.current = reporter
    return () => {
      live.current = false
      reporter.dispose()
      checkInFlight.current?.abort()
      checkInFlight.current = null
      if (queue.current === reporter) queue.current = null
    }
  }, [attemptId, check, current])

  useLayoutEffect(() => {
    if (!eligible || checking || terminal) browser.current?.pause()
    if (canReplayLocked) queue.current?.discardPending()
    if (terminal) queue.current?.stop()
    else queue.current?.setEnabled(Boolean(policy) && (eligible || canReplayLocked) && !checking)
  }, [canReplayLocked, checking, eligible, policy, terminal])

  useEffect(() => {
    if (eligible && pendingCheck.current) void check()
  }, [check, eligible])

  useEffect(() => {
    if (!policy || terminal) return
    const observer = observeIntegrityBrowser({
      level: policy.securityLevel,
      canObserve: () => current() && !pendingCheck.current && !uncertainRef.current
        && latest.current.eligible && !latest.current.terminal && latest.current.canCapture(),
      subscribeFullscreenExit: subscribeExit,
      report: (event, occurredAt = new Date().toISOString()) => {
        if (stopped.current) return
        queue.current?.add({ ...event, clientEventId: crypto.randomUUID(), occurredAt })
      },
    })
    browser.current = observer
    return () => { observer.dispose(); if (browser.current === observer) browser.current = null }
  }, [current, policy, subscribeExit, terminal])

  useEffect(() => {
    if (policy?.securityLevel !== 'maximum' || !fullscreen || !eligible || terminal) return
    return lockMaximumEscape()
  }, [eligible, fullscreen, policy, terminal])

  const pauseCapture = useCallback(() => browser.current?.pause(), [])

  return {
    pauseCapture,
    ready: Boolean(policy) && !checking && !uncertain,
    canEdit: () => Boolean(policy) && !pendingCheck.current && !uncertainRef.current,
    uncertain,
    retryDelivery: deliveryFailure && eligible && !checking
      ? () => {
          stopped.current = false
          setDeliveryFailure(undefined)
          setNotice(undefined)
          queue.current?.resume()
        }
      : undefined,
    policyError, retryPolicy: () => setPolicyRetry(value => value + 1),
    receipt, warnings, notice, checking, check,
  }
}
