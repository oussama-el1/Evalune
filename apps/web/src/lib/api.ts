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

const SESSION_ENDED_CODES: ApiErrorCode[] = ['UNAUTHENTICATED', 'SESSION_EXPIRED', 'SESSION_REVOKED']
let sessionEndedListener: ((code: ApiErrorCode) => void) | null = null

export function onSessionEnded(listener: (code: ApiErrorCode) => void): () => void {
  sessionEndedListener = listener
  return () => {
    if (sessionEndedListener === listener) sessionEndedListener = null
  }
}

export async function api<T = void>(path: string, { method = 'GET', body }: { method?: Method; body?: unknown } = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw networkError()
  }

  const data = parseJson(await response.text())
  if (!response.ok) throw errorFromAnswer(path, response.status, data, response.headers.get('Retry-After'))
  return data as T
}

export function networkError(): ApiError {
  return new ApiError(0, 'NETWORK_ERROR', "Can't reach Evalune. Check your connection.")
}

export function errorFromAnswer(path: string, status: number, data: unknown, retryAfter: string | null): ApiError {
  const error = (data ?? {}) as Partial<ApiErrorBody>
  const code = error.code ?? 'INTERNAL_ERROR'
  if (status === 401 && SESSION_ENDED_CODES.includes(code) && path !== '/auth/session' && path !== '/auth/logout') {
    sessionEndedListener?.(code)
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
