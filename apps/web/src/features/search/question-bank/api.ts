import type { PageMeta, QuestionBankResponse, QuestionBankSummary } from '@evalune/contracts'
import { api } from '@/lib/api'
import {
  isQuestionBankDifficulty, isQuestionBankType, normalizeQuestionBankQuery, QUESTION_BANK_MAX_PAGE_SIZE,
  serializeQuestionBankQuery, type QuestionBankQueryState,
} from './question-bank-query'

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

const summaryKeys = {
  id: true,
  organizationId: true,
  type: true,
  text: true,
  points: true,
  tags: true,
  difficulty: true,
  imageFileId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Record<keyof QuestionBankSummary, true>
const summaryFields = Object.keys(summaryKeys)

export class QuestionBankResponseError extends Error {
  constructor() {
    super('The server did not return a usable Question Bank response.')
    this.name = 'QuestionBankResponseError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuid.test(value)
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString() === value
}

function isPoints(value: unknown): value is number {
  // The listing mapper serializes the stored Decimal(6,2) directly.
  return typeof value === 'number' && Math.abs(value) <= 9_999.99 &&
    Math.round(value * 100) / 100 === value
}

function isSummary(value: unknown, organizationId: string): value is QuestionBankSummary {
  return isRecord(value) && Object.keys(value).length === summaryFields.length &&
    summaryFields.every((field) => Object.hasOwn(value, field)) &&
    isUuid(value.id) && isUuid(value.organizationId) && value.organizationId.toLowerCase() === organizationId &&
    isQuestionBankType(value.type) && typeof value.text === 'string' && isPoints(value.points) &&
    Array.isArray(value.tags) && value.tags.every((tag: unknown) => typeof tag === 'string') &&
    isQuestionBankDifficulty(value.difficulty) && (value.imageFileId === null || isUuid(value.imageFileId)) &&
    isTimestamp(value.createdAt) && isTimestamp(value.updatedAt)
}

function isPageMeta(value: unknown, query: QuestionBankQueryState): value is PageMeta {
  if (!isRecord(value)) return false
  const { page, pageSize, total, pageCount } = value
  return typeof page === 'number' && Number.isSafeInteger(page) && page >= 1 && page === query.page &&
    typeof pageSize === 'number' && Number.isSafeInteger(pageSize) && pageSize >= 1 &&
    pageSize <= QUESTION_BANK_MAX_PAGE_SIZE && pageSize === query.pageSize &&
    typeof total === 'number' && Number.isSafeInteger(total) && total >= 0 &&
    pageCount === Math.max(1, Math.ceil(total / pageSize))
}

function validateResponse(value: unknown, organizationId: string, query: QuestionBankQueryState): QuestionBankResponse {
  if (!isRecord(value) || Object.keys(value).length !== 2 || !Object.hasOwn(value, 'items') ||
    !Object.hasOwn(value, 'meta') || !Array.isArray(value.items) || !isPageMeta(value.meta, query) ||
    value.items.length > value.meta.pageSize) {
    throw new QuestionBankResponseError()
  }

  const ids = new Set<string>()
  const items: QuestionBankSummary[] = []
  for (const item of value.items) {
    if (!isSummary(item, organizationId)) throw new QuestionBankResponseError()
    const id = item.id.toLowerCase()
    if (ids.has(id)) throw new QuestionBankResponseError()
    ids.add(id)
    items.push(item)
  }
  // The backend counts and reads independently, so total and rows can briefly differ.
  return { items, meta: value.meta }
}

export async function getQuestionBank(
  organizationId: string,
  input: QuestionBankQueryState,
  signal?: AbortSignal,
): Promise<QuestionBankResponse> {
  const query = normalizeQuestionBankQuery(input)
  const search = serializeQuestionBankQuery(query).toString()
  const path = `/organizations/${encodeURIComponent(organizationId)}/questions`
  const response = await api<unknown>(search ? `${path}?${search}` : path, { signal })
  return validateResponse(response, organizationId.toLowerCase(), query)
}
