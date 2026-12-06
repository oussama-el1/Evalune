import { ExamStatus, type AttemptStatus, type LiveAttemptEvents, type LiveMonitorPage, type LiveSessionResponse } from '@evalune/contracts'
import { api } from '@/lib/api'

const statuses = new Set<unknown>(Object.values(ExamStatus))
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

const summaryFields = {
  examId: true, title: true, status: true, windowStartsAt: true, windowEndsAt: true,
  serverTime: true, canMonitor: true, canInitialize: true,
} satisfies Record<keyof LiveSessionResponse, true>

export class LiveSessionResponseError extends Error {
  constructor() {
    super('Evalune returned an invalid live-session summary.')
  }
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
}

function validateLiveSession(value: unknown, examId: string): LiveSessionResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LiveSessionResponseError()
  const summary = value as Record<string, unknown>
  if (Object.keys(summary).some((key) => !Object.hasOwn(summaryFields, key)) ||
    typeof summary.examId !== 'string' || !uuid.test(summary.examId) || summary.examId.toLowerCase() !== examId.toLowerCase() ||
    typeof summary.title !== 'string' || !summary.title.trim() || !statuses.has(summary.status) ||
    !isTimestamp(summary.serverTime) ||
    (summary.windowStartsAt !== null && !isTimestamp(summary.windowStartsAt)) ||
    (summary.windowEndsAt !== null && !isTimestamp(summary.windowEndsAt)) ||
    typeof summary.canMonitor !== 'boolean' || typeof summary.canInitialize !== 'boolean') throw new LiveSessionResponseError()
  return summary as unknown as LiveSessionResponse
}

function sessionPath(examId: string) {
  return `/exams/${encodeURIComponent(examId)}/live-session`
}

export function isMonitorableStatus(status: LiveSessionResponse['status']) {
  return status === 'published' || status === 'open'
}

export async function readLiveAttempts(examId: string, query: {
  page: number; status?: AttemptStatus; alerts?: boolean; search: string
}, signal: AbortSignal) {
  const params = new URLSearchParams({ page: String(query.page) })
  if (query.search.trim()) params.set('search', query.search.trim())
  if (query.status) params.set('status', query.status)
  if (query.alerts) params.set('alerts', 'true')
  const data = await api<LiveMonitorPage>(`${sessionPath(examId)}/attempts?${params}`, { signal })
  return { ...data, session: validateLiveSession(data?.session, examId), receivedAt: performance.now() }
}

export function readAttemptEvents(examId: string, attemptId: string, signal: AbortSignal) {
  return api<LiveAttemptEvents>(`${sessionPath(examId)}/attempts/${encodeURIComponent(attemptId)}/events`, { signal })
}

export async function endLiveSession(examId: string, signal: AbortSignal) {
  const result = await api<unknown>(`${sessionPath(examId)}/end`, { method: 'POST', body: { confirm: true }, signal })
  return validateLiveSession(result, examId)
}

export async function initializeLiveSession(examId: string, signal: AbortSignal) {
  return validateLiveSession(await api<unknown>(sessionPath(examId), { method: 'POST', signal }), examId)
}
