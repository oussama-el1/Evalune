import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { QuestionBankResponse } from '@evalune/contracts'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { getQuestionBank, QuestionBankResponseError } from './api'
import { parseQuestionBankQuery, serializeQuestionBankQuery, type QuestionBankQueryState } from './question-bank-query'

export type QuestionBankPageKind = 'results' | 'empty-bank' | 'no-matches' | 'out-of-range' | 'inconsistent-empty'

export type QuestionBankFailure =
  | { kind: 'malformed'; error: QuestionBankResponseError }
  | { kind: 'unavailable' | 'access'; error: ApiError }
  | { kind: 'api'; error: unknown }

type SettledState =
  | { status: 'ready'; response: QuestionBankResponse; pageKind: QuestionBankPageKind }
  | { status: 'error'; failure: QuestionBankFailure }

export type QuestionBankState = SettledState | { status: 'idle' } | { status: 'loading' }

function pageKind({ items, meta }: QuestionBankResponse, query: QuestionBankQueryState): QuestionBankPageKind {
  // A concurrent write can move the count behind the returned rows.
  if (items.length) return 'results'
  if (meta.page > meta.pageCount) return 'out-of-range'
  if (meta.total > 0) return 'inconsistent-empty'
  return query.q || query.type || query.difficulty || query.tags.length ? 'no-matches' : 'empty-bank'
}

function readFailure(error: unknown): QuestionBankFailure {
  if (error instanceof QuestionBankResponseError) return { kind: 'malformed', error }
  if (error instanceof ApiError) {
    if (error.status === 404) return { kind: 'unavailable', error }
    if (error.status === 401 || error.status === 403) return { kind: 'access', error }
  }
  return { kind: 'api', error }
}

/** Reads the caller's organization scope, whether selected in the shell or pinned by an Exam. */
export function useQuestionBank(organizationId: string | null | undefined, query: QuestionBankQueryState) {
  const { state: session } = useSession()
  const userId = session.status === 'signed-in' ? session.session.user.id : null
  const authentication = getAuthenticationGeneration()
  const search = serializeQuestionBankQuery(query).toString()
  const [retryKey, setRetryKey] = useState(() => Symbol())
  const request = useMemo(
    () => ({ organizationId, userId, authentication, search, retryKey }),
    [organizationId, userId, authentication, search, retryKey],
  )
  const active = useRef<AbortController | null>(null)
  const [settled, setSettled] = useState<{ request: typeof request; state: SettledState } | null>(null)
  const enabled = Boolean(request.organizationId && request.userId && !request.authentication.ended)

  const retry = useCallback(() => {
    active.current?.abort()
    setRetryKey(Symbol())
  }, [])

  useEffect(() => {
    const id = request.organizationId
    if (!enabled || !id) return
    const controller = new AbortController()
    active.current = controller

    const isCurrent = () => !controller.signal.aborted && request.authentication === getAuthenticationGeneration()
    // React's Strict Mode effect replay can cancel the first setup before the transport starts.
    queueMicrotask(async () => {
      if (!isCurrent()) return
      const requestedQuery = parseQuestionBankQuery(new URLSearchParams(request.search))
      try {
        const response = await getQuestionBank(id, requestedQuery, controller.signal)
        if (isCurrent()) {
          setSettled({ request, state: { status: 'ready', response, pageKind: pageKind(response, requestedQuery) } })
        }
      } catch (error) {
        if (isCurrent()) setSettled({ request, state: { status: 'error', failure: readFailure(error) } })
      }
    })
    return () => {
      controller.abort()
      if (active.current === controller) active.current = null
    }
  }, [enabled, request])

  const state: QuestionBankState = !enabled ? { status: 'idle' }
    : settled?.request === request ? settled.state : { status: 'loading' }
  return { state, retry }
}
