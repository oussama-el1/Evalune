import type { CreateQuestionRequest, FileInfo, QuestionResponse, UpdateQuestionRequest } from '@evalune/contracts'
import { api } from '@/lib/api'

const questionPath = (id: string) => `/questions/${encodeURIComponent(id)}`

export function createQuestion(organizationId: string, body: CreateQuestionRequest): Promise<QuestionResponse> {
  return api(`/organizations/${encodeURIComponent(organizationId)}/questions`, { method: 'POST', body })
}

export function getQuestion(id: string, signal?: AbortSignal): Promise<QuestionResponse> {
  return signal ? api(questionPath(id), { signal }) : api(questionPath(id))
}

export function updateQuestion(id: string, body: UpdateQuestionRequest): Promise<QuestionResponse> {
  return api(questionPath(id), { method: 'PATCH', body })
}

export function removeQuestion(id: string, signal?: AbortSignal): Promise<void> {
  return api(questionPath(id), { method: 'DELETE', signal })
}

export function getQuestionImage(id: string): Promise<FileInfo> {
  return api(`/files/${encodeURIComponent(id)}`)
}
