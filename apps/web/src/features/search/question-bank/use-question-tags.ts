import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import {
  DEFAULT_QUESTION_TAG_LIMIT, getQuestionTags, normalizeQuestionTagSearch, QuestionTagResponseError,
} from './question-tag-api'

type Scope = {
  organizationId: string | undefined
  userId: string | undefined
  authentication: ReturnType<typeof getAuthenticationGeneration>
  search: string
  limit: number
}

type TagPageChain = {
  items: readonly string[]
  nextCursor: string | null
  seenCursors: ReadonlySet<string>
}

type Request = {
  scope: Scope
  prior: TagPageChain | null
  debounce: boolean
}

type Failure = 'invalid-continuation' | 'unavailable' | 'malformed' | 'request'
type Settled = { status: 'ready'; pages: TagPageChain } | { status: 'error'; failure: Failure; items: readonly string[] }

function firstPage(scope: Scope, debounce = false): Request {
  return { scope, prior: null, debounce }
}

function failureKind(error: unknown, cursor: string | null): Failure {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403 || error.status === 404) return 'unavailable'
    if (cursor !== null && error.status === 422 && error.code === 'VALIDATION_FAILED') return 'invalid-continuation'
  }
  return error instanceof QuestionTagResponseError ? 'malformed' : 'request'
}

/** Mount with the discovery surface, or omit the organization ID to disable reads. */
export function useQuestionTags(organizationId: string | undefined, search: string, limit = DEFAULT_QUESTION_TAG_LIMIT) {
  const { state: session } = useSession()
  const userId = session.status === 'signed-in' ? session.session.user.id : undefined
  const authentication = getAuthenticationGeneration()
  const q = normalizeQuestionTagSearch(search)
  const scope = useMemo(() => ({ organizationId, userId, authentication, search: q, limit }),
    [organizationId, userId, authentication, q, limit])
  const [input, setInput] = useState({ text: q, debounce: false })
  if (input.text !== q) setInput({ text: q, debounce: true })
  const initial = useMemo(() => firstPage(scope, input.debounce), [scope, input.debounce])
  const [action, setAction] = useState<Request | null>(null)
  const request = action?.scope === scope ? action : initial
  const current = useRef<Request | null>(null)
  const [completed, setCompleted] = useState<{ request: Request; result: Settled } | null>(null)
  const enabled = Boolean(organizationId && userId && !authentication.ended)

  useLayoutEffect(() => {
    current.current = request
    return () => {
      if (current.current === request) current.current = null
    }
  }, [request])

  useEffect(() => {
    const id = request.scope.organizationId
    if (!enabled || !id) return
    const controller = new AbortController()
    const before = request.prior
    const cursor = before?.nextCursor ?? null
    const isCurrent = () => current.current === request && !controller.signal.aborted &&
      request.scope.authentication === getAuthenticationGeneration()

    function finish(result: Settled) {
      if (isCurrent()) setCompleted({ request, result })
    }

    const read = async () => {
      if (!isCurrent()) return
      try {
        const { items, nextCursor } = await getQuestionTags(id, {
          q: request.scope.search, limit: request.scope.limit, cursor: cursor ?? undefined,
        }, controller.signal)
        if (!isCurrent()) return
        if (nextCursor !== null && before?.seenCursors.has(nextCursor)) {
          finish({ status: 'error', failure: 'invalid-continuation', items: before.items })
          return
        }
        const seenCursors = new Set(before?.seenCursors)
        if (nextCursor !== null) seenCursors.add(nextCursor)
        const merged = before ? [...new Set([...before.items, ...items])] : items
        finish({ status: 'ready', pages: { items: merged, nextCursor, seenCursors } })
      } catch (error) {
        if (!isCurrent()) return
        if (cursor !== null && error instanceof ApiError && error.status === 422 && error.code === 'TAG_CURSOR_EXPIRED') {
          // A first-page failure cannot automatically restart again because it carries no cursor.
          const restart = firstPage(request.scope)
          current.current = restart
          setAction(restart)
          return
        }
        const failure = failureKind(error, cursor)
        finish({ status: 'error', failure, items: failure === 'unavailable' ? [] : before?.items ?? [] })
      }
    }

    // Strict Mode can cancel the first setup before either the microtask or timer sends a GET.
    const timer = request.debounce ? setTimeout(() => void read(), 300) : undefined
    if (timer === undefined) queueMicrotask(() => void read())
    return () => {
      if (timer !== undefined) clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, request])

  const result = enabled && completed?.request === request ? completed.result : null
  const status = !enabled ? 'idle' : result?.status ?? (request.prior ? 'appending' : 'loading')
  const items = !enabled ? [] : result?.status === 'ready' ? result.pages.items
    : result?.status === 'error' ? result.items : request.prior?.items ?? []
  const hasMore = result?.status === 'ready' && result.pages.nextCursor !== null

  function queue(next: Request) {
    if (current.current !== request || request.scope.authentication !== getAuthenticationGeneration()) return
    current.current = next
    setAction(next)
  }

  return {
    status,
    items,
    hasMore,
    failure: result?.status === 'error' ? result.failure : null,
    loadMore: () => {
      if (result?.status === 'ready' && result.pages.nextCursor !== null) {
        queue({ scope, prior: result.pages, debounce: false })
      }
    },
    retry: () => {
      if (result?.status === 'error' && result.failure !== 'invalid-continuation') {
        queue(result.failure === 'unavailable' ? firstPage(scope) : { ...request, debounce: false })
      }
    },
    restart: () => queue(firstPage(scope)),
  }
}
