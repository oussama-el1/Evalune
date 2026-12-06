import { EXAM_CONNECTION_HEADER, type IntegrityEventRequest, type IntegrityEventResponse } from '@evalune/contracts'
import { api } from '@/lib/api'
export { getIntegrityPolicy } from '@/features/exam-settings/api'

export function submitIntegrityEvents(
  attemptId: string, batch: IntegrityEventRequest, credential: string, signal: AbortSignal,
) {
  return api<IntegrityEventResponse>(`/attempts/${encodeURIComponent(attemptId)}/integrity-events`, {
    method: 'POST', body: batch, headers: { [EXAM_CONNECTION_HEADER]: credential }, signal,
  })
}
