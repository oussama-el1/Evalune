import type { CreateDraftExamRequest, CreateDraftExamResponse, ExamQuestionSelectionResponse, PatchDraftExamRequest, PatchDraftExamResponse, PublishedExamOverviewResponse, PublishedExamQuestionSummary, PublishExamResponse, ReplaceExamQuestionsRequest, ResultsVisibility } from '@evalune/contracts'
import { api, ApiError } from '@/lib/api'
import type { BasicsPatch } from './exam-draft'
import type { SchedulePatch } from './schedule-draft'
import { MAX_DRAW_COUNT, type DeliveryPatch } from './delivery-draft'

const examPath = (id: string) => `/exams/${encodeURIComponent(id)}`
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

const draftExamResponseKeys = {
  id: true,
  organizationId: true,
  title: true,
  description: true,
  group: true,
  type: true,
  status: true,
  updatedAt: true,
  windowStartsAt: true,
  windowEndsAt: true,
  durationMinutes: true,
  lateJoinMinutes: true,
  shuffleQuestions: true,
  shuffleOptions: true,
  drawCount: true,
  resultsVisibility: true,
} satisfies Record<keyof PatchDraftExamResponse, true>

const selectionResponseKeys = {
  examId: true,
  questionIds: true,
  updatedAt: true,
} satisfies Record<keyof ExamQuestionSelectionResponse, true>

const publicationKeys = {
  examId: true, status: true, code: true, url: true, publishedAt: true, updatedAt: true,
} satisfies Record<keyof PublishExamResponse, true>

const publicationStatuses = new Set(['published', 'open', 'closed', 'in_review', 'results_published'])

export class DraftExamResponseError extends Error {
  constructor(readonly kind: 'identity' | 'malformed', readonly resource: 'exam' | 'selection') {
    super(resource === 'exam' ? 'The server did not return a usable draft exam.' : 'The server did not return a usable question selection.')
    this.name = 'DraftExamResponseError'
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuid.test(value)
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const time = Date.parse(value)
  // Both GET mappers serialize dates with toISOString().
  return Number.isFinite(time) && new Date(time).toISOString() === value
}

// The shared client decodes JSON, but its result type does not validate the response at runtime.
function confirmBasics<T extends Omit<CreateDraftExamResponse, 'status'>>(response: T, identity: { id?: string; organizationId?: string }, draftOnly = true): T {
  if (!response || !isUuid(response.id) || !isUuid(response.organizationId) ||
    (draftOnly && (!('status' in response) || response.status !== 'draft')) ||
    typeof response.title !== 'string' || !response.title.trim() ||
    (response.description !== null && typeof response.description !== 'string') ||
    (response.group !== null && typeof response.group !== 'string') ||
    (response.type !== 'remote' && response.type !== 'on_site') ||
    typeof response.updatedAt !== 'string' || !Number.isFinite(Date.parse(response.updatedAt))) {
    throw new DraftExamResponseError('malformed', 'exam')
  }
  if ((identity.id !== undefined && response.id.toLowerCase() !== identity.id.toLowerCase()) ||
    (identity.organizationId !== undefined && response.organizationId !== identity.organizationId)) {
    throw new DraftExamResponseError('identity', 'exam')
  }
  return response
}

export async function createDraftExam(organizationId: string, body: CreateDraftExamRequest): Promise<CreateDraftExamResponse> {
  const response = await api<CreateDraftExamResponse>(`/organizations/${encodeURIComponent(organizationId)}/exams`, { method: 'POST', body })
  return confirmBasics(response, { organizationId })
}

function confirmDraftSettings<T extends Omit<PatchDraftExamResponse, 'status'>>(exam: T, allowedKeys: object = draftExamResponseKeys): T {
  if (Object.keys(exam).some((key) => !Object.hasOwn(allowedKeys, key)) || !isIsoTimestamp(exam.updatedAt) ||
    (exam.windowStartsAt !== null && !isIsoTimestamp(exam.windowStartsAt)) ||
    (exam.windowEndsAt !== null && !isIsoTimestamp(exam.windowEndsAt)) ||
    (exam.durationMinutes !== null && !Number.isInteger(exam.durationMinutes)) ||
    (exam.lateJoinMinutes !== null && !Number.isInteger(exam.lateJoinMinutes)) ||
    (exam.drawCount !== null && (!Number.isInteger(exam.drawCount) || exam.drawCount < 1 || exam.drawCount > MAX_DRAW_COUNT)) ||
    typeof exam.shuffleQuestions !== 'boolean' || typeof exam.shuffleOptions !== 'boolean' ||
    (exam.resultsVisibility !== 'score_only' && exam.resultsVisibility !== 'score_and_corrections')) {
    throw new DraftExamResponseError('malformed', 'exam')
  }
  return exam
}

export async function getDraftExam(id: string, signal?: AbortSignal): Promise<PatchDraftExamResponse> {
  const exam = confirmBasics(await api<PatchDraftExamResponse>(examPath(id), { signal }), { id })
  return confirmDraftSettings(exam)
}

function isStudentLink(code: unknown, value: unknown): boolean {
  if (typeof code !== 'string' || !code.trim() || typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') &&
      !url.username && !url.password && !url.search && !url.hash &&
      url.pathname === `/exam/${encodeURIComponent(code)}`
  } catch {
    return false
  }
}

const overviewResponseKeys = {
  ...draftExamResponseKeys, code: true, url: true, publishedAt: true, questionCount: true,
  questions: true, totalPoints: true, invitedCount: true, submittedCount: true,
} satisfies Record<keyof PublishedExamOverviewResponse, true>

const questionTypes = new Set<unknown>(['qcm_single', 'qcm_multiple', 'short'])

function isCount(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isPoints(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isQuestionSummary(value: PublishedExamQuestionSummary): boolean {
  return Boolean(value) && isCount(value.position) && questionTypes.has(value.type) &&
    typeof value.text === 'string' && isPoints(value.points)
}

function hasValidQuestions(overview: PublishedExamOverviewResponse): boolean {
  const { questions } = overview
  return Array.isArray(questions) && questions.length === overview.questionCount && questions.every(isQuestionSummary)
}

function hasValidTotals(overview: PublishedExamOverviewResponse): boolean {
  return isPoints(overview.totalPoints) && isCount(overview.invitedCount) && isCount(overview.submittedCount)
}

export async function getOwnedExam(id: string, signal?: AbortSignal): Promise<PatchDraftExamResponse | PublishedExamOverviewResponse> {
  const exam = await api<PatchDraftExamResponse | PublishedExamOverviewResponse>(examPath(id), { signal })
  if (exam?.status === 'draft') return confirmDraftSettings(confirmBasics(exam, { id }))
  const overview = confirmDraftSettings(confirmBasics(exam, { id }, false), overviewResponseKeys)
  if ((overview.status !== 'cancelled' && !publicationStatuses.has(overview.status)) ||
    !isStudentLink(overview.code, overview.url) || !isIsoTimestamp(overview.publishedAt) ||
    !Number.isInteger(overview.questionCount) || overview.questionCount < 1 ||
    !hasValidQuestions(overview) || !hasValidTotals(overview)) {
    throw new DraftExamResponseError('malformed', 'exam')
  }
  return overview
}

export async function publishExam(id: string, signal: AbortSignal): Promise<PublishExamResponse> {
  const result = await api<PublishExamResponse>(`${examPath(id)}/publish`, { method: 'POST', signal })
  if (!result || Object.keys(result).some((key) => !Object.hasOwn(publicationKeys, key)) ||
    !isUuid(result.examId) || result.examId.toLowerCase() !== id.toLowerCase() ||
    !publicationStatuses.has(result.status) || !isStudentLink(result.code, result.url) ||
    !isIsoTimestamp(result.publishedAt) || !isIsoTimestamp(result.updatedAt)) {
    throw new DraftExamResponseError('malformed', 'exam')
  }
  return result
}

export async function getDraftExamSelection(id: string, signal?: AbortSignal): Promise<ExamQuestionSelectionResponse> {
  return confirmSelection(await api<ExamQuestionSelectionResponse>(`${examPath(id)}/questions`, { signal }), id)
}

function confirmSelection(selection: ExamQuestionSelectionResponse, id: string): ExamQuestionSelectionResponse {
  if (!selection || Object.keys(selection).some((key) => !Object.hasOwn(selectionResponseKeys, key)) ||
    !isUuid(selection.examId) || !Array.isArray(selection.questionIds) ||
    !selection.questionIds.every(isUuid) || !isIsoTimestamp(selection.updatedAt)) {
    throw new DraftExamResponseError('malformed', 'selection')
  }
  if (selection.examId.toLowerCase() !== id.toLowerCase()) {
    throw new DraftExamResponseError('identity', 'selection')
  }
  return selection
}

export async function replaceDraftExamSelection(id: string, questionIds: readonly string[], preflightVersion: string) {
  const body: ReplaceExamQuestionsRequest = { questionIds: [...questionIds] }
  const response = confirmSelection(await api<ExamQuestionSelectionResponse>(`${examPath(id)}/questions`, { method: 'PUT', body }), id)
  if (Date.parse(response.updatedAt) <= Date.parse(preflightVersion) || response.questionIds.length !== questionIds.length ||
    new Set(response.questionIds.map((questionId) => questionId.toLowerCase())).size !== questionIds.length ||
    !response.questionIds.every((questionId, index) => questionId.toLowerCase() === questionIds[index]?.toLowerCase())) {
    throw new DraftExamResponseError('malformed', 'selection')
  }
  return response
}

export async function updateDraftBasics(draft: CreateDraftExamResponse, body: BasicsPatch): Promise<PatchDraftExamResponse> {
  return patchDraft(draft, body)
}

export async function updateDraftSchedule(draft: CreateDraftExamResponse, body: SchedulePatch): Promise<PatchDraftExamResponse> {
  return confirmDraftSettings(await patchDraft(draft, body))
}

export async function updateDraftDelivery(draft: CreateDraftExamResponse, body: DeliveryPatch): Promise<PatchDraftExamResponse> {
  return confirmDraftSettings(await patchDraft(draft, body))
}

export async function updateDraftResults(draft: CreateDraftExamResponse, resultsVisibility: ResultsVisibility): Promise<PatchDraftExamResponse> {
  return confirmDraftSettings(await patchDraft(draft, { resultsVisibility }))
}

async function patchDraft(draft: CreateDraftExamResponse, body: PatchDraftExamRequest): Promise<PatchDraftExamResponse> {
  const response = await api<PatchDraftExamResponse>(examPath(draft.id), { method: 'PATCH', body })
  return confirmBasics(response, { id: draft.id, organizationId: draft.organizationId })
}

export type DraftSaveFailure<Draft> = {
  kind: 'rejected' | 'uncertain' | 'conflict' | 'locked'
  message: string
  fieldErrors: Record<string, string[]>
  submitted: Draft
}

export function classifyDraftSaveFailure<Draft>(error: unknown, submitted: Draft): DraftSaveFailure<Draft> {
  if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500 || error.status === 408) {
    return { kind: 'uncertain', message: '', fieldErrors: {}, submitted }
  }
  if (error.code === 'ORGANIZATION_SUSPENDED' || error.status === 403 || error.status === 404) {
    return { kind: 'locked', message: error.message, fieldErrors: {}, submitted }
  }
  return {
    kind: error.status === 409 ? 'conflict' : 'rejected',
    message: error.message,
    fieldErrors: error.status === 422 ? error.fieldErrors : {},
    submitted,
  }
}
