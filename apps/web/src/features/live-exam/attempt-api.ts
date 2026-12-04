import type { AcceptExamRulesResponse, PrepareAttemptResponse, StartAttemptResponse } from '@evalune/contracts'
import { api } from '@/lib/api'

/** These are the operational student Attempt routes. Question content is not delivered by them. */
export const attemptApi = {
  prepare: (examId: string, signal?: AbortSignal) =>
    api<PrepareAttemptResponse>(`/exams/${encodeURIComponent(examId)}/attempts/prepare`, { method: 'POST', signal }),
  acceptRules: (attemptId: string, signal?: AbortSignal) =>
    api<AcceptExamRulesResponse>(`/attempts/${encodeURIComponent(attemptId)}/rules/accept`, { method: 'POST', signal }),
  start: (attemptId: string, signal?: AbortSignal) =>
    api<StartAttemptResponse>(`/attempts/${encodeURIComponent(attemptId)}/start`, { method: 'POST', signal }),
}
