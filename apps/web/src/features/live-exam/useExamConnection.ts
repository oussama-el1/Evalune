import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { AttemptStatus, ExamConnectionAck } from '@evalune/contracts'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { connectExamRealtime } from '@/lib/exam-realtime'

type ConnectionState = 'connecting' | 'connected' | 'interrupted' | 'recovering' | 'recovery-error' | 'second-session' | 'unavailable'
const HEARTBEAT_MS = 10_000
const MAX_JOIN_ATTEMPTS = 3
const ROUTE_RESUME_MS = 30_000

// A document-local handoff covers immediate Dashboard → Resume while the old
// transport's close is in flight. A fresh tab or browser reload has no handoff.
let departed: { id: string; auth: ReturnType<typeof getAuthenticationGeneration>; token: string; expiresAt: number } | undefined

export function useExamConnection(
  attemptId: string | undefined,
  status: AttemptStatus | undefined,
  recover: (id: string, token: string, isCurrent: () => boolean) => Promise<unknown>,
) {
  const [entry, setEntry] = useState(0)
  const [view, setView] = useState<{ id: string; entry: number; state: ConnectionState }>()
  const rejected = useRef<{ id: string; entry: number; auth: ReturnType<typeof getAuthenticationGeneration> } | null>(null)
  const latest = useRef({ recover, status })
  latest.current = { recover, status }
  const access = useRef<{ id: string; credential: () => string | undefined; refresh: () => boolean } | null>(null)
  const enabled = Boolean(attemptId && status && ['in_progress', 'disconnected', 'locked'].includes(status))

  useLayoutEffect(() => {
    if (!attemptId || !enabled) return
    const id = attemptId
    const auth = getAuthenticationGeneration()
    const lifetime = { id, entry, auth }
    rejected.current = null
    const socket = connectExamRealtime()
    let stopped = false
    let ownership: string | undefined
    if (departed && (departed.auth !== auth || departed.expiresAt <= Date.now())) departed = undefined
    let resumeToken = departed?.id === id ? departed.token : undefined
    if (departed?.id === id) departed = undefined
    let ready = false
    let request = 0
    let ownershipEpoch = 0
    let pending = false
    let joinAttempts = 0
    let recovering: { epoch: number; version: number } | undefined
    let reconcileNeeded = false
    let observedStatus: AttemptStatus | undefined
    let observedDeadline: string | undefined
    let reconcileVersion = 0
    let heartbeat: number | undefined
    let retry: number | undefined

    const active = () => !stopped && auth === getAuthenticationGeneration() && !auth.ended
    const publish = (state: ConnectionState) => setView({ id, entry, state })
    const getCredential = () => active() && ready && socket.connected ? ownership : undefined
    const scope = { id, credential: getCredential, refresh: () => {
      if (!active() || !socket.connected || !ownership) return false
      reconcileNeeded = true
      void reconcile()
      return true
    } }
    access.current = scope

    function clearTraffic() {
      window.clearInterval(heartbeat)
      window.clearTimeout(retry)
      ++request
      ++ownershipEpoch
      pending = false
      ready = false
      ownership = undefined
    }

    function stop(state?: ConnectionState) {
      stopped = true
      clearTraffic()
      resumeToken = undefined
      if (access.current === scope) access.current = null
      if (state === 'second-session') rejected.current = lifetime
      if (state) publish(state)
      socket.removeAllListeners()
      socket.disconnect()
    }

    function rejoin() {
      clearTraffic()
      publish('interrupted')
      if (joinAttempts >= MAX_JOIN_ATTEMPTS) {
        stop('unavailable')
        return
      }
      retry = window.setTimeout(() => send(true), 1500)
    }

    async function reconcile() {
      const token = ownership
      if (!active() || !token || !reconcileNeeded) return
      const epoch = ownershipEpoch
      const version = reconcileVersion
      if (recovering?.epoch === epoch && recovering.version === version) return
      const requestScope = { epoch, version }
      recovering = requestScope
      const isLeaseCurrent = () => active() && socket.connected && ownership === token && epoch === ownershipEpoch
      const isCurrent = () => isLeaseCurrent() && version === reconcileVersion
      ready = false
      publish('recovering')
      try {
        const result = await latest.current.recover(id, token, isCurrent)
        if (result && isCurrent()) {
          reconcileNeeded = false
          ready = true
          joinAttempts = 0
          publish('connected')
        }
      } catch (error) {
        if (!isCurrent()) return
        if (error instanceof ApiError && error.code === 'EXAM_CONNECTION_REQUIRED') rejoin()
        else publish('recovery-error')
      } finally {
        if (recovering === requestScope) recovering = undefined
      }
    }

    function send(join: boolean) {
      if (!active() || pending || !socket.connected || (!join && !ownership)) return
      if (join) ++joinAttempts
      pending = true
      const generation = ++request
      const acknowledge = (error: Error | null, reply: ExamConnectionAck) => {
        if (!active() || generation !== request) return
        pending = false
        if (error || !reply) { rejoin(); return }
        if (!reply.ok) {
          if (reply.code === 'SECOND_SESSION') stop('second-session')
          else if (reply.code === 'UNAVAILABLE' || reply.code === 'CONFLICT') rejoin()
          else stop('unavailable')
          return
        }
        if (reply.attemptId !== id || !reply.resumeToken
          || (!join && reply.resumeToken !== ownership)) { stop('unavailable'); return }
        if (join) {
          ownership = resumeToken = reply.resumeToken
          heartbeat = window.setInterval(() => send(false), HEARTBEAT_MS)
        }
        const deadlineChanged = reply.endsAt !== undefined && reply.endsAt !== observedDeadline
        if (join || deadlineChanged || reply.status !== observedStatus || reply.status !== latest.current.status) {
          if (join || deadlineChanged || reply.status !== observedStatus) ++reconcileVersion
          observedStatus = reply.status
          observedDeadline = reply.endsAt
          reconcileNeeded = true
          ready = false
          publish('recovering')
        }
        void reconcile()
      }
      if (join) socket.timeout(8000).emit('exam:join', { attemptId: id, ...(resumeToken ? { resumeToken } : {}) }, acknowledge)
      else socket.timeout(8000).emit('heartbeat', { attemptId: id }, acknowledge)
    }

    publish('connecting')
    socket.on('exam:intervention', (signal) => {
      if (!active() || !socket.connected || !ownership || signal?.attemptId !== id.toLowerCase()) return
      ++reconcileVersion
      reconcileNeeded = true
      void reconcile()
    })
    socket.on('connect', () => {
      if (!active()) return
      clearTraffic()
      joinAttempts = 0
      send(true)
    })
    socket.on('disconnect', (reason) => {
      if (!active()) return
      clearTraffic()
      if (reason === 'io server disconnect') stop('unavailable')
      else publish('interrupted')
    })
    socket.on('connect_error', () => {
      if (!active()) return
      if (!socket.active) stop('unavailable')
      else publish('interrupted')
    })
    queueMicrotask(() => { if (active()) socket.connect() })
    return () => {
      if (rejected.current === lifetime) rejected.current = null
      if (resumeToken && active()) departed = { id, auth, token: resumeToken, expiresAt: Date.now() + ROUTE_RESUME_MS }
      stop()
    }
  }, [attemptId, enabled, entry])

  const getCredential = useCallback(() =>
    enabled && access.current?.id === attemptId ? access.current?.credential() : undefined,
  [attemptId, enabled])

  const refresh = useCallback(() =>
    enabled && access.current?.id === attemptId ? access.current?.refresh() ?? false : false,
  [attemptId, enabled])

  const retryEntry = useCallback(() => {
    const scope = rejected.current
    if (!enabled || !scope || scope.id !== attemptId || scope.entry !== entry
      || scope.auth !== getAuthenticationGeneration() || scope.auth.ended) return false
    // Consume eligibility before scheduling React state so repeated clicks cannot
    // create overlapping transports. The old scope stays stopped.
    rejected.current = null
    setEntry(current => current + 1)
    return true
  }, [attemptId, enabled, entry])

  const state = enabled ? (view && view.id === attemptId && view.entry === entry ? view.state : 'connecting') : null
  return { state, getCredential, refresh, retryEntry }
}
