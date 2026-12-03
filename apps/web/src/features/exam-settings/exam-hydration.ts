import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PatchDraftExamResponse, PublishedExamOverviewResponse } from '@evalune/contracts'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { DraftExamResponseError, getDraftExamSelection, getOwnedExam } from './draft-exam-api'

export type ExamDraftSnapshot = Readonly<{
  examId: string
  exam: Readonly<PatchDraftExamResponse>
  questionIds: readonly string[]
  updatedAt: string
}>

export type ExamHydrationFailure =
  | { kind: 'unavailable' | 'access'; error: ApiError }
  | { kind: 'api'; error: unknown }
  | { kind: 'identity' | 'malformed'; error: DraftExamResponseError }
  | { kind: 'mismatch'; examUpdatedAt: string; selectionUpdatedAt: string }

type SettledHydration =
  | { status: 'ready'; snapshot: ExamDraftSnapshot }
  | { status: 'published'; exam: PublishedExamOverviewResponse }
  | { status: 'error'; examId: string; failure: ExamHydrationFailure }

export type ExamHydrationResult = SettledHydration | { status: 'stale'; examId: string }
export type ExamHydrationState = SettledHydration | { status: 'loading' | 'invalidated'; examId: string }

export type PersistedExamEditor = Pick<ReturnType<typeof useExamHydration>, 'state' | 'retry' | 'readKey'> & {
  write: <T>(request: () => Promise<T>) => Promise<T>
}

function readFailure(error: unknown): ExamHydrationFailure {
  if (error instanceof DraftExamResponseError) return { kind: error.kind, error }
  if (error instanceof ApiError) {
    if (error.status === 404) return { kind: 'unavailable', error }
    if (error.status === 401 || error.status === 403) return { kind: 'access', error }
  }
  return { kind: 'api', error }
}

export async function hydrateExamDraft(examId: string, signal?: AbortSignal): Promise<ExamHydrationResult> {
  const stale = { status: 'stale', examId } as const
  const authentication = getAuthenticationGeneration()
  const isObsolete = () => signal?.aborted || getAuthenticationGeneration().id !== authentication.id
  async function readPair() {
    const examRead = getOwnedExam(examId, signal)
    // A published Exam has no editable pair. Selection failure cannot hide its confirmed lifecycle.
    const selectionRead = getDraftExamSelection(examId, signal).then(
      (selection) => ({ selection }),
      (error: unknown) => ({ error }),
    )
    const exam = await examRead
    if (exam.status !== 'draft') return { status: 'published', exam } as const
    const result = await selectionRead
    if ('error' in result) throw result.error
    return { status: 'draft', exam, selection: result.selection } as const
  }

  try {
    if (isObsolete()) return stale
    const first = await readPair()
    if (isObsolete()) return stale
    if (first.status === 'published') return first
    const snapshot = first.exam.updatedAt === first.selection.updatedAt ? first : await readPair()
    if (isObsolete()) return stale
    if (snapshot.status === 'published') return snapshot
    const { exam, selection } = snapshot
    if (exam.updatedAt !== selection.updatedAt) {
      return {
        status: 'error', examId,
        failure: { kind: 'mismatch', examUpdatedAt: exam.updatedAt, selectionUpdatedAt: selection.updatedAt },
      }
    }
    return {
      status: 'ready',
      snapshot: { examId, exam, questionIds: [...selection.questionIds], updatedAt: exam.updatedAt },
    }
  } catch (error) {
    return isObsolete() ? stale : { status: 'error', examId, failure: readFailure(error) }
  }
}

/** Owns read status for one mounted wizard. The consumer owns any editable fields. */
export function useExamHydration(examId: string, userId?: string) {
  const [readKey, setReadKey] = useState(() => Symbol())
  const authentication = getAuthenticationGeneration()
  const request = useMemo(() => ({ examId, readKey, userId, authentication }), [examId, readKey, userId, authentication])
  const [invalidated, setInvalidated] = useState<typeof request | null>(null)
  const pairInvalidated = invalidated === request
  const active = useRef<AbortController | null>(null)
  const [settled, setSettled] = useState<{ request: typeof request; result: SettledHydration } | null>(null)

  const retry = useCallback(() => {
    active.current?.abort()
    const key = Symbol()
    setReadKey(key)
    return key
  }, [])

  const invalidate = useCallback(() => {
    active.current?.abort()
    setSettled(null)
    setInvalidated(request)
  }, [request])

  useEffect(() => {
    if (pairInvalidated) return
    const controller = new AbortController()
    active.current = controller
    const isCurrent = () => !controller.signal.aborted && request.authentication === getAuthenticationGeneration()
    // Let React's development-only effect replay cancel the first setup before it starts a GET.
    queueMicrotask(() => {
      if (!isCurrent()) return
      void hydrateExamDraft(request.examId, controller.signal).then((result) => {
        if (isCurrent() && result.status !== 'stale') setSettled({ request, result })
      })
    })
    return () => {
      controller.abort()
      if (active.current === controller) active.current = null
    }
  }, [pairInvalidated, request])

  const state: ExamHydrationState = pairInvalidated ? { status: 'invalidated', examId }
    : settled?.request === request ? settled.result : { status: 'loading', examId }
  return { state, retry, invalidate, readKey }
}
