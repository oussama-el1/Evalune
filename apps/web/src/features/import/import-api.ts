import type { SaveImportedQuestionsRequest, SaveImportedQuestionsResponse } from '@evalune/contracts'
import { api } from '@/lib/api'

export function saveImportedQuestions(examId: string, body: SaveImportedQuestionsRequest) {
  return api<SaveImportedQuestionsResponse>(`/exams/${encodeURIComponent(examId)}/import-questions`, { method: 'POST', body })
}
