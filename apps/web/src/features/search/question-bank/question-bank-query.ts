import {
  Difficulty, QuestionType, type QuestionBankSortDirection, type QuestionBankSortField,
} from '@evalune/contracts'

const sortFields = ['createdAt', 'updatedAt', 'text', 'points'] as const satisfies readonly QuestionBankSortField[]
const sortDirections = ['asc', 'desc'] as const satisfies readonly QuestionBankSortDirection[]

export const QUESTION_BANK_MAX_PAGE_SIZE = 100
const DEFAULT_PAGE_SIZE = 25
const MAX_SEARCH_LENGTH = 100
const MAX_TAGS = 20

export type QuestionBankQueryState = Readonly<{
  q?: string
  type?: QuestionType
  difficulty?: Difficulty
  tags: readonly string[]
  sortBy: QuestionBankSortField
  sortDir: QuestionBankSortDirection
  page: number
  pageSize: number
}>

type QueryInput = Partial<Omit<QuestionBankQueryState, 'type' | 'difficulty' | 'sortBy' | 'sortDir' | 'page' | 'pageSize'>> & {
  type?: string
  difficulty?: string
  sortBy?: string
  sortDir?: string
  page?: number | string
  pageSize?: number | string
}

export function isQuestionBankType(value: unknown): value is QuestionType {
  return typeof value === 'string' && Object.hasOwn(QuestionType, value)
}

export function isQuestionBankDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && Object.hasOwn(Difficulty, value)
}

function positiveInteger(value: number | string | undefined, max: number, fallback: number): number {
  const number = typeof value === 'string' && /^[1-9][0-9]*$/.test(value) ? Number(value) : value
  return typeof number === 'number' && Number.isSafeInteger(number) && number >= 1 && number <= max
    ? number
    : fallback
}

export function normalizeQuestionBankQuery(input: QueryInput = {}): QuestionBankQueryState {
  // Match the DTO's length check, which counts a code point with a presentation selector as one.
  const searchUnits = input.q?.trim().match(/[^\uFE0E\uFE0F][\uFE0E\uFE0F]?|[\uFE0E\uFE0F]/gu) ?? []
  const q = searchUnits.slice(0, MAX_SEARCH_LENGTH).join('').trimEnd()
  const tags = [...new Set(input.tags?.map((tag) => tag.trim()).filter(Boolean))].sort().slice(0, MAX_TAGS)
  return {
    q: q || undefined,
    type: isQuestionBankType(input.type) ? input.type : undefined,
    difficulty: isQuestionBankDifficulty(input.difficulty) ? input.difficulty : undefined,
    tags,
    sortBy: sortFields.find((field) => field === input.sortBy) ?? 'createdAt',
    sortDir: sortDirections.find((direction) => direction === input.sortDir) ?? 'desc',
    page: positiveInteger(input.page, Number.MAX_SAFE_INTEGER, 1),
    pageSize: positiveInteger(input.pageSize, QUESTION_BANK_MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE),
  }
}

export function parseQuestionBankQuery(params: URLSearchParams): QuestionBankQueryState {
  return normalizeQuestionBankQuery({
    q: params.get('q') ?? undefined,
    type: params.get('type') ?? undefined,
    difficulty: params.get('difficulty') ?? undefined,
    tags: params.getAll('tags'),
    sortBy: params.get('sortBy') ?? undefined,
    sortDir: params.get('sortDir') ?? undefined,
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
  })
}

export function serializeQuestionBankQuery(input: QuestionBankQueryState): URLSearchParams {
  const query = normalizeQuestionBankQuery(input)
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  if (query.type) params.set('type', query.type)
  if (query.difficulty) params.set('difficulty', query.difficulty)
  for (const tag of query.tags) params.append('tags', tag)
  if (query.sortBy !== 'createdAt') params.set('sortBy', query.sortBy)
  if (query.sortDir !== 'desc') params.set('sortDir', query.sortDir)
  if (query.page !== 1) params.set('page', String(query.page))
  if (query.pageSize !== DEFAULT_PAGE_SIZE) params.set('pageSize', String(query.pageSize))
  return params
}

/** Apply search or sorting changes without keeping a page from a different result set. */
export function updateQuestionBankQuery(
  current: QuestionBankQueryState,
  changes: Partial<Omit<QuestionBankQueryState, 'page'>>,
): QuestionBankQueryState {
  const next = normalizeQuestionBankQuery({ ...current, ...changes, page: current.page })
  return serializeQuestionBankQuery(next).toString() === serializeQuestionBankQuery(current).toString()
    ? next
    : { ...next, page: 1 }
}
