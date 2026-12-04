import type { AcceptExamRulesResponse, PrepareAttemptResponse, RecoverAttemptResponse, StartAttemptResponse } from '@evalune/contracts'
import { ApiError, api } from '@/lib/api'

export const attemptApi = {
  prepare: (examId: string, signal?: AbortSignal) =>
    api<PrepareAttemptResponse>(`/exams/${encodeURIComponent(examId)}/attempts/prepare`, { method: 'POST', signal }),
  acceptRules: (attemptId: string, signal?: AbortSignal) =>
    api<AcceptExamRulesResponse>(`/attempts/${encodeURIComponent(attemptId)}/rules/accept`, { method: 'POST', signal }),
  start: (attemptId: string, signal?: AbortSignal) =>
    api<StartAttemptResponse>(`/attempts/${encodeURIComponent(attemptId)}/start`, { method: 'POST', signal }),
  recover: (attemptId: string, signal?: AbortSignal) =>
    api<RecoverAttemptResponse>(`/attempts/${encodeURIComponent(attemptId)}`, { signal }),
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
