import type { ApiError as ApiErrorBody, ErrorCode } from '@evalune/contracts'

export type ApiErrorCode = ErrorCode | 'NETWORK_ERROR'

export class ApiError extends Error {
  constructor(
    readonly status: number, // 0 for network error, 4xx/5xx for server error
    readonly code: ApiErrorCode,
    message: string,
    readonly fieldErrors: Record<string, string[]> = {},
    readonly retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
type RequestOptions = { method?: Method; body?: unknown; signal?: AbortSignal; headers?: Record<string, string> }
type AuthenticationGeneration = Readonly<{ id: number; ended: boolean }>

const SESSION_ENDED_CODES: ApiErrorCode[] = ['UNAUTHENTICATED', 'SESSION_EXPIRED', 'SESSION_REVOKED']
let sessionEndedListener: ((code: ApiErrorCode) => void) | null = null
let authentication: AuthenticationGeneration = { id: 0, ended: false }
let nextAuthenticationOperation = 0
let lastCompletedAuthenticationOperation = 0

export function getAuthenticationGeneration(): AuthenticationGeneration {
  return authentication
}

/** A successful sign-in, verified restoration, or completed logout creates a new request boundary. */
export function advanceAuthenticationGeneration(state: 'active' | 'ended' = 'active'): void {
  authentication = { id: authentication.id + 1, ended: state === 'ended' }
}

/** Order session-changing operations by start time, but let only confirmed changes supersede earlier work. */
export function beginAuthenticationOperation() {
  const id = ++nextAuthenticationOperation
  return {
    isSuperseded: () => id < lastCompletedAuthenticationOperation,
    complete(state: 'active' | 'ended') {
      if (id <= lastCompletedAuthenticationOperation) return null
      lastCompletedAuthenticationOperation = id
      advanceAuthenticationGeneration(state)
      const completedGeneration = authentication
      return () => authentication === completedGeneration
    },
  }
}

/** Ending the current generation invalidates its pending refreshes and records expiry only once. */
export function endAuthenticationGeneration(): void {
  if (!authentication.ended) authentication = { ...authentication, ended: true }
}

export function onSessionEnded(listener: (code: ApiErrorCode) => void): () => void {
  sessionEndedListener = listener
  return () => {
    if (sessionEndedListener === listener) sessionEndedListener = null
  }
}

export async function api<T = void>(path: string, { method = 'GET', body, signal, headers }: RequestOptions = {}): Promise<T> {
  signal?.throwIfAborted()
  const requestAuthentication = getAuthenticationGeneration()
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? headers : { ...headers, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      ...(signal && { signal }),
    })
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw networkError()
  }

  let bodyText: string
  try {
    bodyText = await response.text()
  } catch (error) {
    signal?.throwIfAborted()
    throw error
  }
  const data = parseJson(bodyText)
  if (!response.ok) {
    // A decoded 401 can still be authoritative for the current session after the caller cancels.
    const error = errorFromAnswer(path, response.status, data, response.headers.get('Retry-After'), requestAuthentication)
    signal?.throwIfAborted()
    throw error
  }
  signal?.throwIfAborted()
  return data as T
}

export function networkError(): ApiError {
  return new ApiError(0, 'NETWORK_ERROR', "Can't reach Evalune. Check your connection.")
}

export function errorFromAnswer(path: string, status: number, data: unknown, retryAfter: string | null, requestAuthentication = authentication): ApiError {
  const error = (data ?? {}) as Partial<ApiErrorBody>
  const code = error.code ?? 'INTERNAL_ERROR'
  if (status === 401 && SESSION_ENDED_CODES.includes(code) && path !== '/auth/session' && path !== '/auth/logout' &&
    requestAuthentication === authentication && !authentication.ended && sessionEndedListener) {
    endAuthenticationGeneration()
    sessionEndedListener(code)
  }
  return new ApiError(
    status,
    code,
    error.message ?? 'Something went wrong on our side. Try again in a moment.',
    error.fieldErrors,
    Number(retryAfter) || undefined,
  )
}

export function parseJson(text: string): unknown {
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
