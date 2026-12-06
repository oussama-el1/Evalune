import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { ApiError, getAuthenticationGeneration, networkError } from '@/lib/api'
import { useSession } from '@/lib/session'

export function useLiveTeacherScope() {
  const { state } = useSession()
  const organization = useCurrentOrganization()
  const authentication = getAuthenticationGeneration()
  if (state.status !== 'signed-in' || state.session.user.role !== 'teacher' || authentication.ended) return null
  return {
    organization,
    user: state.session.user,
    key: JSON.stringify([authentication.id, state.session.user.id, organization?.id]),
  }
}

type ReadState<T> = { data: T | null; refreshing: boolean; error: unknown }
const timeoutMs = 12_000

function temporaryFailure(error: unknown) {
  return error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500)
}

/** Mount the consumer under its route, organization and authentication key. */
export function useLiveRead<T>(load: (signal: AbortSignal) => Promise<T>, refreshEvery?: number) {
  const [state, setState] = useState<ReadState<T>>({ data: null, refreshing: true, error: null })
  const [online, setOnline] = useState(() => navigator.onLine)
  const [revision, setRevision] = useState(0)
  const active = useRef<AbortController | null>(null)
  const queued = useRef(false)
  const accessLost = useRef(false)
  const refresh = useCallback(() => {
    if (!navigator.onLine) return
    if (active.current) queued.current = true
    else setRevision((value) => value + 1)
  }, [])
  const invalidate = useCallback(() => {
    if (!accessLost.current) refresh()
  }, [refresh])

  useEffect(() => {
    function restored() {
      setOnline(true)
      refresh()
    }
    function lost() {
      setOnline(false)
      active.current?.abort()
      active.current = null
      queued.current = false
      setState((previous) => ({ ...previous, refreshing: false, error: networkError() }))
    }
    function whenVisible() {
      if (document.visibilityState === 'visible' && refreshEvery && !active.current) invalidate()
    }
    window.addEventListener('online', restored)
    window.addEventListener('offline', lost)
    window.addEventListener('focus', whenVisible)
    document.addEventListener('visibilitychange', whenVisible)
    const timer = refreshEvery ? window.setInterval(whenVisible, refreshEvery) : undefined
    return () => {
      window.removeEventListener('online', restored)
      window.removeEventListener('offline', lost)
      window.removeEventListener('focus', whenVisible)
      document.removeEventListener('visibilitychange', whenVisible)
      window.clearInterval(timer)
    }
  }, [invalidate, refresh, refreshEvery])

  useLayoutEffect(() => {
    if (!navigator.onLine) return
    const controller = new AbortController()
    const authentication = getAuthenticationGeneration()
    active.current = controller
    const current = () => active.current === controller && !controller.signal.aborted &&
      authentication === getAuthenticationGeneration()
    setState((previous) => ({ ...previous, refreshing: true }))
    const release = () => {
      if (active.current !== controller) return
      active.current = null
      const followUp = queued.current
      queued.current = false
      if (followUp && authentication === getAuthenticationGeneration()) invalidate()
    }
    const timeout = window.setTimeout(() => {
      if (!current()) return
      controller.abort()
      release()
      setState((previous) => ({ ...previous, refreshing: false, error: new ApiError(0, 'NETWORK_ERROR', 'The request timed out.') }))
    }, timeoutMs)
    controller.signal.addEventListener('abort', () => window.clearTimeout(timeout), { once: true })

    queueMicrotask(() => {
      if (!current()) return
      void load(controller.signal).then((data) => {
        if (!current()) return
        accessLost.current = false
        setState({ data, refreshing: false, error: null })
      }).catch((error: unknown) => {
        if (!current()) return
        accessLost.current = error instanceof ApiError && [401, 403, 404].includes(error.status)
        setState((previous) => ({ data: temporaryFailure(error) ? previous.data : null, refreshing: false, error }))
      }).finally(() => {
        window.clearTimeout(timeout)
        release()
      })
    })
    return () => {
      controller.abort()
      if (active.current === controller) {
        active.current = null
        queued.current = false
      }
    }
  }, [invalidate, load, revision])

  return { ...state, online, refresh, invalidate }
}
