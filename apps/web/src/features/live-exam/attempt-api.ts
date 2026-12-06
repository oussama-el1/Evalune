import type { AcceptExamRulesResponse, PrepareAttemptResponse, RecoverAttemptHttpResponse, SaveAttemptAnswerRequest, SaveAttemptAnswerResponse, StartAttemptResponse, SubmitAttemptResponse } from '@evalune/contracts'
import { EXAM_CONNECTION_HEADER } from '@evalune/contracts'
import { ApiError, api } from '@/lib/api'

export const attemptApi = {
  prepare: (examId: string, signal?: AbortSignal) =>
    api<PrepareAttemptResponse>(`/exams/${encodeURIComponent(examId)}/attempts/prepare`, { method: 'POST', signal }),
  acceptRules: (attemptId: string, signal?: AbortSignal) =>
    api<AcceptExamRulesResponse>(`/attempts/${encodeURIComponent(attemptId)}/rules/accept`, { method: 'POST', signal }),
  start: (attemptId: string, signal?: AbortSignal) =>
    api<StartAttemptResponse>(`/attempts/${encodeURIComponent(attemptId)}/start`, { method: 'POST', signal }),
  discover: (attemptId: string, signal: AbortSignal) =>
    api<RecoverAttemptHttpResponse>(`/attempts/${encodeURIComponent(attemptId)}`, { signal }),
  recover: (attemptId: string, signal: AbortSignal, token: string) =>
    api<RecoverAttemptHttpResponse>(`/attempts/${encodeURIComponent(attemptId)}`, { signal, headers: connectionHeaders(token) }),
  submit: (attemptId: string, signal: AbortSignal, token: string) =>
    api<SubmitAttemptResponse>(`/attempts/${encodeURIComponent(attemptId)}/submit`,
      { method: 'POST', signal, headers: connectionHeaders(token) }),
  saveAnswer: (attemptId: string, questionId: string, body: SaveAttemptAnswerRequest, signal: AbortSignal, token: string) =>
    api<SaveAttemptAnswerResponse>(`/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(questionId)}`,
      { method: 'PUT', body, signal, headers: connectionHeaders(token) }),
}

function connectionHeaders(token?: string) {
  return token ? { [EXAM_CONNECTION_HEADER]: token } : undefined
}

/** Status and code must both identify a rejection from the integrated API. */
export function isAttemptRejection(cause: unknown): cause is ApiError {
  if (!(cause instanceof ApiError)) return false
  switch (cause.status) {
    case 401: return ['UNAUTHENTICATED', 'SESSION_EXPIRED', 'SESSION_REVOKED'].includes(cause.code)
    case 403: return cause.code === 'FORBIDDEN'
    case 404: return cause.code === 'NOT_FOUND'
    case 409: return cause.code === 'CONFLICT' || cause.code === 'ORGANIZATION_SUSPENDED'
    case 422: return cause.code === 'VALIDATION_FAILED'
    default: return false
  }
}
