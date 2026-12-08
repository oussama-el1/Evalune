import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ACTIVE_LOCATION_RECHECK_INTERVAL_MS, type ExamType, type LocationRecheckRequest } from '@evalune/contracts'
import { getCurrentLocation, getStudentLocationRule, recheckLocation } from '@/features/location/api'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'

const RETRY_DELAY_MS = 30_000
const POSITION_WAIT_MS = 12_000
const HTTP_TIMEOUT_MS = 15_000

type Options = {
  examId: string
  attemptId: string
  examType?: ExamType
  enabled: boolean
  dueAt?: number
  canObserve: () => boolean
  getCredential: () => string | undefined
  reconcile: () => void
}

type Observation = { body: LocationRecheckRequest; notice?: string }

const BLOCKED = 'Location access is blocked. Allow location in your browser settings or ask your teacher.'
const NOT_ALLOWED = 'Location access is no longer allowed for this site. Allow it in your browser settings or ask your teacher.'

// A permission prompt makes the browser leave fullscreen, so the exam reads the position only when already allowed.
async function readPositionIfAllowed(signal: AbortSignal): Promise<Observation> {
  const state = await geolocationPermission()
  if (state === 'granted' || state === 'unknown') return readPosition(signal)
  return { body: {}, notice: state === 'denied' ? BLOCKED : NOT_ALLOWED }
}

async function geolocationPermission(): Promise<PermissionState | 'unknown'> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state
  } catch {
    return 'unknown'
  }
}

function readPosition(signal: AbortSignal): Promise<Observation> {
  return new Promise(resolve => {
    if (signal.aborted) { resolve({ body: {} }); return }
    const finish = (observation: Observation) => {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      resolve(observation)
    }
    const abort = () => finish({ body: {} })
    const unavailable = 'Your browser could not verify your location. Check your device settings or ask your teacher.'
    const timer = window.setTimeout(() => finish({ body: {}, notice: unavailable }), POSITION_WAIT_MS)
    signal.addEventListener('abort', abort, { once: true })
    void getCurrentLocation().then(({ coords: { latitude, longitude, accuracy } }) => {
      finish({ body: { lat: latitude, lng: longitude, accuracyM: accuracy } })
    }, error => {
      finish({
        body: {},
        notice: error?.code === 1 ? BLOCKED : unavailable,
      })
    })
  })
}

// This optional per-tab hint only throttles retries. Protected Recovery supplies the due time.
function storedRetryDelay(key: string): number {
  try {
    const remaining = Number(window.sessionStorage.getItem(key)) - Date.now()
    return remaining > 0 && remaining <= RETRY_DELAY_MS ? remaining : 0
  } catch {
    return 0
  }
}

function rememberRetry(key: string) {
  try {
    window.sessionStorage.setItem(key, String(Date.now() + RETRY_DELAY_MS))
  } catch {
    // The in-memory retry delay still applies when browser storage is unavailable.
  }
}

export function useActiveLocationMonitoring(options: Options): string | undefined {
  const { examId, attemptId, examType, enabled } = options
  const scheduled = options.dueAt !== undefined
  const authentication = getAuthenticationGeneration()
  const latest = useRef(options)
  useLayoutEffect(() => { latest.current = options })

  const scope = useMemo(() => ({
    authentication, examId, attemptId, recordedUntil: 0, retryAt: 0,
    methods: undefined as { map: boolean; network: boolean } | undefined, stopped: false,
  }), [authentication, examId, attemptId])
  const [feedback, setFeedback] = useState<{ scope: typeof scope; message?: string }>()
  const inFlight = useRef<Promise<void> | undefined>(undefined)
  const reschedule = useRef<(() => void) | null>(null)
  useLayoutEffect(() => { reschedule.current?.() }, [options.dueAt])

  useLayoutEffect(() => {
    if (examType !== 'on_site' || !enabled || authentication.ended || !scheduled) return
    const lifetime = new AbortController()
    const active = () => !lifetime.signal.aborted && !authentication.ended
      && authentication === getAuthenticationGeneration()
    const tell = (message?: string) => setFeedback({ scope, message })
    let timer: number | undefined
    let checking = false
    const retryKey = `evalune:location-retry:${attemptId}`
    scope.retryAt = Math.max(scope.retryAt, performance.now() + storedRetryDelay(retryKey))

    function schedule() {
      window.clearTimeout(timer)
      const serverDueAt = latest.current.dueAt
      if (!active() || checking || scope.stopped || serverDueAt === undefined) return
      const nextAt = Math.max(serverDueAt, scope.recordedUntil, scope.retryAt)
      timer = window.setTimeout(tick, Math.max(0, Math.ceil(nextAt - performance.now())))
    }

    function deferRetry(persist: boolean) {
      scope.retryAt = performance.now() + RETRY_DELAY_MS
      if (persist) rememberRetry(retryKey)
    }

    async function check(credential: string) {
      const current = () => active() && latest.current.canObserve()
        && latest.current.getCredential() === credential
      const httpSignal = () => AbortSignal.any([lifetime.signal, AbortSignal.timeout(HTTP_TIMEOUT_MS)])
      let posted = false
      try {
        if (!scope.methods) {
          const rule = await getStudentLocationRule(examId, httpSignal())
          if (!current()) return
          if (!rule || typeof rule.mapEnabled !== 'boolean' || typeof rule.networkEnabled !== 'boolean'
            || typeof rule.roomCodeEnabled !== 'boolean' || !(rule.mapEnabled || rule.networkEnabled || rule.roomCodeEnabled)) {
            throw new Error('The active Location rule is unavailable.')
          }
          scope.methods = { map: rule.mapEnabled, network: rule.networkEnabled }
          if (!scope.methods.map && !scope.methods.network) {
            scope.stopped = true
            return
          }
        }
        const observation = scope.methods.map ? await readPositionIfAllowed(lifetime.signal) : { body: {} }
        if (!current()) return
        posted = true
        deferRetry(true)
        const result = await recheckLocation(attemptId, observation.body, credential, httpSignal())
        if (!current()) return
        if (!result.checks.length) throw new Error('The server did not confirm a Location check.')
        scope.recordedUntil = performance.now() + ACTIVE_LOCATION_RECHECK_INTERVAL_MS
        tell(observation.notice ?? (result.passed ? undefined : 'Your location could not be verified. Ask your teacher if you need help.'))
        // A failed map check with a measured position may have locked the Attempt.
        if (result.checks.some(check => check.method === 'map_area' && !check.passed && check.distanceM !== null)) {
          latest.current.reconcile()
        }
      } catch (error) {
        if (!current()) return
        if (error instanceof ApiError && error.status === 429) {
          scope.stopped = true
          tell('The location reporting limit was reached. Ask your teacher for help.')
          return
        }
        if (!posted) deferRetry(true)
        tell('The location check could not be completed. It will retry when the exam connection is ready.')
        if (posted || error instanceof ApiError && [401, 403, 404, 409].includes(error.status)) {
          latest.current.reconcile()
        }
      }
    }

    async function tick() {
      checking = true
      let operation: Promise<void> | undefined
      try {
        // A replacement scope waits for an aborted HTTP operation to settle before it sends.
        await inFlight.current
        if (!active()) return
        const serverDueAt = latest.current.dueAt
        if (serverDueAt === undefined) return
        if (performance.now() < Math.max(serverDueAt, scope.recordedUntil, scope.retryAt)) return
        const credential = latest.current.getCredential()
        if (!credential || !latest.current.canObserve()) {
          deferRetry(false)
          return
        }
        operation = check(credential)
        inFlight.current = operation
        await operation
      } finally {
        if (operation && inFlight.current === operation) inFlight.current = undefined
        checking = false
        schedule()
      }
    }

    reschedule.current = schedule
    schedule()
    return () => {
      if (reschedule.current === schedule) reschedule.current = null
      lifetime.abort()
      window.clearTimeout(timer)
    }
  }, [authentication, enabled, examType, scope, examId, attemptId, scheduled])

  return feedback?.scope === scope ? feedback.message : undefined
}
