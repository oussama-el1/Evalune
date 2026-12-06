import { useLayoutEffect, useState } from 'react'
import type { PrepareAttemptResponse } from '@evalune/contracts'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { attemptApi } from './attempt-api'

export type AttemptLoad = { kind: 'loading' } | { kind: 'ready'; value: PrepareAttemptResponse } |
  { kind: 'error'; title: string; message: string }

/** A route-scoped authoritative preparation read, shared by Waiting and Secure Exam. */
export function usePreparedAttempt(examId: string) {
  const [load, setLoad] = useState<AttemptLoad>({ kind: 'loading' })
  const [retryKey, setRetryKey] = useState(0)

  useLayoutEffect(() => {
    const controller = new AbortController()
    const authentication = getAuthenticationGeneration()
    setLoad({ kind: 'loading' })
    queueMicrotask(async () => {
      if (controller.signal.aborted || authentication.ended || authentication !== getAuthenticationGeneration()) return
      try {
        const value = await attemptApi.prepare(examId, controller.signal)
        if (!controller.signal.aborted && authentication === getAuthenticationGeneration()) setLoad({ kind: 'ready', value })
      } catch (cause) {
        if (!controller.signal.aborted && authentication === getAuthenticationGeneration()) {
          const title = cause instanceof ApiError && [403, 404].includes(cause.status) ? 'Attempt unavailable'
            : cause instanceof ApiError && cause.status === 409 ? 'Waiting room unavailable'
              : 'Could not verify your attempt'
          setLoad({ kind: 'error', title, message: cause instanceof Error ? cause.message : 'Could not verify this attempt.' })
        }
      }
    })
    return () => controller.abort()
  }, [examId, retryKey])

  const retry = () => setRetryKey((value) => value + 1)
  return { load, setLoad, retry }
}
