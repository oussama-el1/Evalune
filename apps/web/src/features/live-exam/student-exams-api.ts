import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { StudentExam, StudentExamList } from '@evalune/contracts'
import { api, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'

export const studentExamsApi = {
  /** 200 · 401 · 403 for teachers and admins */
  list: (signal: AbortSignal) => api<StudentExamList>('/students/me/exams', { signal }),
}

export type StudentExamsLoad =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; exams: StudentExam[] }
  | { kind: 'error' }

type SettledLoad = Extract<StudentExamsLoad, { kind: 'ready' | 'error' }>
type TimedExamList = { exams: StudentExam[]; serverTime: number; sentAt: number; receivedAt: number }
const MAX_TIMER_MS = 2_147_483_647

function nextBoundary({ exams, serverTime, sentAt, receivedAt }: TimedExamList): number {
  let next = Infinity
  function add(iso: string | null, anchor: number) {
    if (!iso) return
    const time = Date.parse(iso)
    if (time > serverTime) next = Math.min(next, anchor + time - serverTime)
  }
  for (const exam of exams) {
    if (exam.entryAvailability === 'before_lobby') add(exam.lobbyOpensAt, receivedAt)
    if (exam.entryAvailability === 'lobby') add(exam.windowStartsAt, receivedAt)
    if (exam.entryAvailability === 'lobby' || exam.entryAvailability === 'start') add(exam.windowEndsAt, sentAt)
    if (exam.myAttempt && !exam.myAttempt.deadlineReached
      && ['in_progress', 'disconnected', 'locked'].includes(exam.myAttempt.status)) {
      add(exam.myAttempt.endsAt, receivedAt)
    }
  }
  return next
}

function closeElapsed(exams: StudentExam[], timing: TimedExamList): StudentExam[] {
  const projected = timing.serverTime + performance.now() - timing.sentAt
  return exams.map(exam =>
    (exam.entryAvailability === 'lobby' || exam.entryAvailability === 'start') && Date.parse(exam.windowEndsAt) <= projected
      ? { ...exam, entryAvailability: 'closed' } : exam)
}

/** My exams, scoped to the current student and synchronized at schedule boundaries. */
export function useStudentExams(): { load: StudentExamsLoad; retry: () => void } {
  const { state } = useSession()
  const authentication = getAuthenticationGeneration()
  const studentId = state.status === 'signed-in' && state.session.user.role === 'student'
    ? state.session.user.id : null
  const scope = useMemo(() => ({ studentId, authentication }), [studentId, authentication])
  const [settled, setSettled] = useState<{ scope: typeof scope; load: SettledLoad; timing?: TimedExamList } | null>(null)
  const active = useRef<AbortController | null>(null)
  const enabled = Boolean(scope.studentId && !scope.authentication.ended)

  const refresh = useCallback(() => {
    if (!enabled || active.current || authentication !== getAuthenticationGeneration()) return
    const controller = new AbortController()
    active.current = controller
    const isCurrent = () => active.current === controller && !controller.signal.aborted &&
      authentication === getAuthenticationGeneration()
    const sentAt = performance.now()
    void studentExamsApi.list(controller.signal).then(({ exams, serverTime }) => {
      const timing = { exams, serverTime: Date.parse(serverTime), sentAt, receivedAt: performance.now() }
      if (isCurrent()) setSettled({ scope, load: { kind: 'ready', exams: closeElapsed(exams, timing) }, timing })
    }).catch(() => {
      if (isCurrent()) setSettled({ scope, load: { kind: 'error' } })
    }).finally(() => {
      if (active.current === controller) active.current = null
    })
  }, [authentication, enabled, scope])

  useLayoutEffect(() => {
    let retired = false
    queueMicrotask(() => { if (!retired) refresh() })
    return () => {
      retired = true
      active.current?.abort()
      active.current = null
    }
  }, [refresh])

  useEffect(() => {
    if (!enabled) return
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      setSettled(previous => {
        if (!previous || previous.scope !== scope || !previous.timing || previous.load.kind !== 'ready') return previous
        return { ...previous, load: { kind: 'ready', exams: closeElapsed(previous.load.exams, previous.timing) } }
      })
      refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [enabled, refresh, scope])

  useEffect(() => {
    const timing = settled?.scope === scope ? settled.timing : undefined
    if (!timing) return
    const boundary = nextBoundary(timing)
    if (!Number.isFinite(boundary)) return
    let timer: number
    function schedule() {
      const delay = boundary - performance.now()
      if (delay > 0) {
        timer = window.setTimeout(schedule, Math.min(Math.ceil(delay), MAX_TIMER_MS))
        return
      }
      // Close known windows while the authoritative refresh is in flight.
      // Opening always requires a fresh affirmative server response.
      setSettled(previous => {
        if (!previous?.timing || previous.timing !== timing || previous.load.kind !== 'ready') return previous
        return { ...previous, load: { kind: 'ready', exams: closeElapsed(previous.load.exams, previous.timing) } }
      })
      refresh()
    }
    // A slow response sampled just before close must not start an immediate refetch loop.
    timer = window.setTimeout(schedule, Math.max(100, Math.min(Math.ceil(boundary - performance.now()), MAX_TIMER_MS)))
    return () => window.clearTimeout(timer)
  }, [settled?.timing, scope, refresh])

  const retry = useCallback(() => {
    active.current?.abort()
    active.current = null
    refresh()
  }, [refresh])

  const load: StudentExamsLoad = !enabled ? { kind: 'idle' }
    : settled?.scope === scope ? settled.load : { kind: 'loading' }
  return { load, retry }
}
