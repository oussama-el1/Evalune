import {
  ExamStatus,
  ExamType,
  TeacherExamSort,
  type ExamStatus as ExamStatusValue,
  type ExamType as ExamTypeValue,
  type TeacherExamListItem,
  type TeacherExamListResponse,
} from '@evalune/contracts'
import { api } from '@/lib/api'

export const EXAM_INDEX_PAGE_SIZE = 25
const MAX_PAGE = 1_000_000
export const MAX_EXAM_INDEX_SEARCH_LENGTH = 100
const STATUSES = Object.values(ExamStatus)
const TYPES = Object.values(ExamType)
const SORTS = Object.values(TeacherExamSort)
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

export class TeacherExamListResponseError extends Error {
  constructor() {
    super('The server returned an invalid exam list.')
    this.name = 'TeacherExamListResponseError'
  }
}

export interface ExamIndexSearch {
  q: string
  status?: ExamStatusValue
  type?: ExamTypeValue
  sort: TeacherExamSort
  page: number
}

export function normalizeExamIndexSearchText(value: string): string {
  return Array.from(value.replaceAll('\0', '').trim()).slice(0, MAX_EXAM_INDEX_SEARCH_LENGTH).join('').trimEnd()
}

export function parseExamIndexSearch(params: URLSearchParams): ExamIndexSearch {
  const rawPage = params.get('page')
  const parsedPage = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : 1
  return {
    q: normalizeExamIndexSearchText(params.get('q') ?? ''),
    status: enumValue(params.get('status'), STATUSES),
    type: enumValue(params.get('type'), TYPES),
    sort: enumValue(params.get('sort'), SORTS) ?? TeacherExamSort.newest,
    page: Number.isSafeInteger(parsedPage) && parsedPage >= 1 && parsedPage <= MAX_PAGE ? parsedPage : 1,
  }
}

export function normalizeExamIndexSearchParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params)
  const search = parseExamIndexSearch(params)
  setOrDelete(next, 'q', search.q)
  setOrDelete(next, 'status', search.status)
  setOrDelete(next, 'type', search.type)
  setOrDelete(next, 'page', search.page > 1 ? String(search.page) : undefined)
  setOrDelete(next, 'sort', search.sort === TeacherExamSort.newest ? undefined : search.sort)
  next.delete('pageSize')
  return next
}

export function buildExamIndexUrl(organizationId: string, query: ExamIndexSearch): string {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  if (query.status) params.set('status', query.status)
  if (query.type) params.set('type', query.type)
  params.set('sort', query.sort)
  params.set('page', String(query.page))
  params.set('pageSize', String(EXAM_INDEX_PAGE_SIZE))
  return `/organizations/${encodeURIComponent(organizationId)}/exams?${params.toString()}`
}

export async function readTeacherExamList(
  organizationId: string,
  userId: string,
  query: ExamIndexSearch,
  signal: AbortSignal,
): Promise<TeacherExamListResponse> {
  const answer = await api<unknown>(buildExamIndexUrl(organizationId, query), { signal })
  return validateTeacherExamListResponse(answer, query, userId)
}

export function validateTeacherExamListResponse(
  value: unknown,
  query: ExamIndexSearch,
  userId: string,
): TeacherExamListResponse {
  if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.meta)) {
    throw new TeacherExamListResponseError()
  }

  const { page, pageSize, pageCount } = value.meta
  const total = integerAtLeast(value.meta.total, 0)
  if (!isIntegerInRange(page, 1, MAX_PAGE) || page !== query.page ||
    !isIntegerInRange(pageSize, 1, 100) || pageSize !== EXAM_INDEX_PAGE_SIZE ||
    total === undefined || !isIntegerInRange(pageCount, 1, Number.MAX_SAFE_INTEGER) ||
    pageCount !== Math.max(1, Math.ceil(total / pageSize))) {
    throw new TeacherExamListResponseError()
  }

  const expectedRowCount = Math.max(0, Math.min(pageSize, total - (page - 1) * pageSize))
  if (value.items.length !== expectedRowCount) {
    throw new TeacherExamListResponseError()
  }

  const items: TeacherExamListItem[] = []
  const ids = new Set<string>()
  for (const candidate of value.items) {
    const item = parseExamListItem(candidate, userId)
    if (!item || (query.status && item.status !== query.status) || (query.type && item.type !== query.type)) {
      throw new TeacherExamListResponseError()
    }
    const id = item.id.toLowerCase()
    if (ids.has(id)) throw new TeacherExamListResponseError()
    ids.add(id)
    items.push(item)
  }

  return {
    items,
    meta: { page, pageSize, total, pageCount },
  }
}

function parseExamListItem(value: unknown, userId: string): TeacherExamListItem | null {
  const status = isRecord(value) ? enumValue(value.status, STATUSES) : undefined
  const type = isRecord(value) ? enumValue(value.type, TYPES) : undefined
  if (!isRecord(value) || !isRecord(value.owner) ||
    typeof value.id !== 'string' || !UUID.test(value.id) ||
    typeof value.title !== 'string' || !value.title.trim() ||
    (value.group !== null && typeof value.group !== 'string') ||
    !status || !type ||
    (value.windowStartsAt !== null && !isIsoTimestamp(value.windowStartsAt)) ||
    typeof value.owner.id !== 'string' || !UUID.test(value.owner.id) || value.owner.id !== userId ||
    typeof value.owner.name !== 'string' || !value.owner.name.trim() ||
    !isIntegerInRange(value.questionCount, 0, Number.MAX_SAFE_INTEGER) ||
    !isIntegerInRange(value.submittedAttemptCount, 0, Number.MAX_SAFE_INTEGER) ||
    !isIntegerInRange(value.eligibleInvitationCount, 0, Number.MAX_SAFE_INTEGER)) {
    return null
  }

  return {
    id: value.id,
    title: value.title,
    group: value.group,
    status,
    type,
    windowStartsAt: value.windowStartsAt,
    owner: { id: value.owner.id, name: value.owner.name },
    questionCount: value.questionCount,
    submittedAttemptCount: value.submittedAttemptCount,
    eligibleInvitationCount: value.eligibleInvitationCount,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function enumValue<const Values extends readonly string[]>(value: unknown, values: Values): Values[number] | undefined {
  return typeof value === 'string' && values.includes(value) ? value : undefined
}

function isIntegerInRange(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum
}

function integerAtLeast(value: unknown, minimum: number): number | undefined {
  return isIntegerInRange(value, minimum, Number.MAX_SAFE_INTEGER) ? value : undefined
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

function setOrDelete(params: URLSearchParams, key: string, value: string | undefined): void {
  if (value) params.set(key, value)
  else params.delete(key)
}
