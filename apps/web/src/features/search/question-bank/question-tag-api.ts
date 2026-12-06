import type { QuestionTagDiscoveryQuery, QuestionTagDiscoveryResponse } from '@evalune/contracts'
import { api } from '@/lib/api'
import { normalizeQuestionBankQuery } from './question-bank-query'

export const DEFAULT_QUESTION_TAG_LIMIT = 50
const maxCursorLength = 93
const maxPageSize = 100

export class QuestionTagResponseError extends Error {
  constructor() {
    super('The server returned an invalid saved-tag page.')
    this.name = 'QuestionTagResponseError'
  }
}

export function normalizeQuestionTagSearch(search: string): string {
  // Both DTOs use the same trimmed, 100-character search limit.
  return normalizeQuestionBankQuery({ q: search }).q ?? ''
}

function validateTagPage(value: unknown, limit: number): QuestionTagDiscoveryResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    Object.keys(value).length !== 2 || !('items' in value) || !('nextCursor' in value)) {
    throw new QuestionTagResponseError()
  }

  const { items, nextCursor } = value
  if (!Array.isArray(items) || items.length > Math.min(limit, maxPageSize) ||
    !items.every((tag: unknown) => typeof tag === 'string') || new Set(items).size !== items.length ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !nextCursor.trim() || nextCursor.length > maxCursorLength))) {
    throw new QuestionTagResponseError()
  }
  return { items, nextCursor }
}

export async function getQuestionTags(
  organizationId: string,
  query: QuestionTagDiscoveryQuery = {},
  signal?: AbortSignal,
): Promise<QuestionTagDiscoveryResponse> {
  const params = new URLSearchParams()
  const search = normalizeQuestionTagSearch(query.q ?? '')
  const limit = query.limit ?? DEFAULT_QUESTION_TAG_LIMIT
  if (search) params.set('q', search)
  if (limit !== DEFAULT_QUESTION_TAG_LIMIT) params.set('limit', String(limit))
  if (query.cursor !== undefined) params.set('cursor', query.cursor)
  const path = `/organizations/${encodeURIComponent(organizationId)}/questions/tags`
  const queryString = params.toString()
  return validateTagPage(await api<unknown>(queryString ? `${path}?${queryString}` : path, { signal }), limit)
}
