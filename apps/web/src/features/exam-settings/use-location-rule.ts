import { useEffect, useMemo, useRef, useState } from 'react'
import type { GetLocationRuleResponse } from '@evalune/contracts'
import { getAuthenticationGeneration } from '@/lib/api'
import { getLocationRule } from './api'

export type LocationRuleRead = { status: 'ready'; rule: GetLocationRuleResponse } | { status: 'error'; error: unknown }

export function useLocationRule(examId: string | undefined) {
  const authentication = getAuthenticationGeneration()
  const [attempt, setAttempt] = useState(0)
  const active = useRef<AbortController | null>(null)
  const request = useMemo(() => ({ examId, authentication, attempt }), [examId, authentication, attempt])
  const [settled, setSettled] = useState<{ request: typeof request; read: LocationRuleRead } | null>(null)

  useEffect(() => {
    if (!request.examId || request.authentication.ended) return
    const id = request.examId
    const controller = new AbortController()
    active.current = controller
    const isCurrent = () => !controller.signal.aborted && request.authentication === getAuthenticationGeneration()
    queueMicrotask(() => {
      if (!isCurrent()) return
      void getLocationRule(id, controller.signal).then(
        (rule) => { if (isCurrent()) setSettled({ request, read: { status: 'ready', rule } }) },
        (error) => { if (isCurrent()) setSettled({ request, read: { status: 'error', error } }) },
      )
    })
    return () => {
      controller.abort()
      if (active.current === controller) active.current = null
    }
  }, [request])

  const read = settled?.request === request ? settled.read : { status: 'loading' } as const
  return { read, retry() { active.current?.abort(); setAttempt((value) => value + 1) } }
}
