import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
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

/** My exams, scoped to the current student and request generation. */
export function useStudentExams(): { load: StudentExamsLoad; retry: () => void } {
  const { state } = useSession()
  const authentication = getAuthenticationGeneration()
  const studentId = state.status === 'signed-in' && state.session.user.role === 'student'
    ? state.session.user.id : null
  const [retryKey, setRetryKey] = useState(() => Symbol())
  const request = useMemo(() => ({ studentId, authentication, retryKey }), [studentId, authentication, retryKey])
  const [settled, setSettled] = useState<{ request: typeof request; load: SettledLoad } | null>(null)
  const active = useRef<AbortController | null>(null)
  const enabled = Boolean(request.studentId && !request.authentication.ended)

  const retry = useCallback(() => {
    active.current?.abort()
    setRetryKey(Symbol())
  }, [])

  useLayoutEffect(() => {
    setSettled((previous) => previous?.request === request ? previous : null)
    if (!enabled) return

    const controller = new AbortController()
    active.current = controller
    const isCurrent = () => active.current === controller && !controller.signal.aborted &&
      request.authentication === getAuthenticationGeneration()
    // Let Strict Mode retire its first setup before starting transport.
    queueMicrotask(async () => {
      if (!isCurrent()) return
      try {
        const { exams } = await studentExamsApi.list(controller.signal)
        if (isCurrent()) setSettled({ request, load: { kind: 'ready', exams } })
      } catch {
        if (isCurrent()) setSettled({ request, load: { kind: 'error' } })
      }
    })
    return () => {
      controller.abort()
      if (active.current === controller) active.current = null
    }
  }, [enabled, request])

  const load: StudentExamsLoad = !enabled ? { kind: 'idle' }
    : settled?.request === request ? settled.load : { kind: 'loading' }
  return { load, retry }
}
