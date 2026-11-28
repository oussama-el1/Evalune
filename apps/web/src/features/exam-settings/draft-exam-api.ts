import type { CreateDraftExamRequest, CreateDraftExamResponse, PatchDraftExamResponse } from '@evalune/contracts'
import { api } from '@/lib/api'
import type { BasicsPatch } from './exam-draft'

const examPath = (id: string) => `/exams/${encodeURIComponent(id)}`
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

// The shared client decodes JSON, but its result type does not validate the response at runtime.
function confirmBasics<T extends CreateDraftExamResponse>(response: T, identity: { id?: string; organizationId?: string }): T {
  if (!response || typeof response.id !== 'string' || !uuid.test(response.id) ||
    (identity.id && response.id.toLowerCase() !== identity.id.toLowerCase()) ||
    typeof response.organizationId !== 'string' || !uuid.test(response.organizationId) ||
    (identity.organizationId && response.organizationId !== identity.organizationId) ||
    response.status !== 'draft' || typeof response.title !== 'string' || !response.title.trim() ||
    (response.description !== null && typeof response.description !== 'string') ||
    (response.group !== null && typeof response.group !== 'string') ||
    (response.type !== 'remote' && response.type !== 'on_site') ||
    typeof response.updatedAt !== 'string' || !Number.isFinite(Date.parse(response.updatedAt))) {
    throw new Error('The server did not return a usable draft exam.')
  }
  return response
}

export async function createDraftExam(organizationId: string, body: CreateDraftExamRequest): Promise<CreateDraftExamResponse> {
  const response = await api<CreateDraftExamResponse>(`/organizations/${encodeURIComponent(organizationId)}/exams`, { method: 'POST', body })
  return confirmBasics(response, { organizationId })
}

export async function getDraftExam(id: string): Promise<PatchDraftExamResponse> {
  return confirmBasics(await api<PatchDraftExamResponse>(examPath(id)), { id })
}

export async function updateDraftBasics(draft: CreateDraftExamResponse, body: BasicsPatch): Promise<PatchDraftExamResponse> {
  const response = await api<PatchDraftExamResponse>(examPath(draft.id), { method: 'PATCH', body })
  return confirmBasics(response, { id: draft.id, organizationId: draft.organizationId })
}
