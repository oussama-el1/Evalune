import { Difficulty, QuestionType, type CreateQuestionRequest } from '@evalune/contracts'
import { validateDraft, type QuestionDraft } from '@/features/question-editor/question-draft'

/** One question as a file gives it, before it becomes an editor draft. Empty strings mean "not given". */
export type RawQuestion = {
  type: string
  text: string
  options: string[]
  correct: string[]
  referenceAnswer: string
  points: string
  tags: string[]
  difficulty: string
  /** Things the reader could not understand. Each one makes the row an Error. */
  problems: string[]
  /** Things the reader filled in or guessed. They make the row a Check. */
  notes: string[]
}

/** A preview row. The draft is the same object the question editor uses. */
export type ImportRow = {
  id: string
  draft: QuestionDraft
  problems: string[]
  notes: string[]
}

export type ImportRowStatus = 'OK' | 'Check' | 'Error'

const TYPES = Object.values(QuestionType) as string[]
const DIFFICULTIES = Object.values(Difficulty) as string[]

export const letter = (index: number) => String.fromCharCode(65 + index)

export function emptyRawQuestion(): RawQuestion {
  return {
    type: '', text: '', options: [], correct: [], referenceAnswer: '',
    points: '', tags: [], difficulty: '', problems: [], notes: [],
  }
}

export function toImportRow(raw: RawQuestion): ImportRow {
  const problems = [...raw.problems]
  const notes = [...raw.notes]
  const type = readType(raw, problems)
  const fields = {
    text: raw.text.trim(),
    pointsText: raw.points.trim() || '1',
    tagsText: raw.tags.map(escapeTag).join(', '),
    difficulty: readDifficulty(raw.difficulty, problems),
    imageFileId: null,
  }

  if (type === QuestionType.short) {
    if (raw.options.length > 0 || raw.correct.length > 0) problems.push('A short answer question cannot have options or an answer letter.')
    return newRow({ ...fields, type, referenceAnswer: raw.referenceAnswer.trim(), gradingNotes: '' }, problems, notes)
  }

  if (raw.referenceAnswer.trim()) notes.push('The reference answer was left out: choice questions use the answer letters.')
  const options = raw.options.map((text) => ({ id: crypto.randomUUID(), text: text.trim() }))
  const correctOptionIds = readCorrect(raw.correct, options.map(({ id }) => id), problems)
  if (hasDuplicateTexts(options.map(({ text }) => text))) notes.push('Two options have the same text.')
  const draft: QuestionDraft = type === QuestionType.qcm_single
    ? { ...fields, type, options, correctOptionIds }
    : { ...fields, type, options, correctOptionIds, partialCredit: false }
  return newRow(draft, problems, notes)
}

export function newRow(draft: QuestionDraft, problems: string[] = [], notes: string[] = []): ImportRow {
  return { id: crypto.randomUUID(), draft, problems, notes }
}

/** The editor's own rules decide whether a row can be saved, so import and manual creation never disagree. */
export function rowStatus(row: ImportRow, duplicateOf?: number): ImportRowStatus {
  if (row.problems.length > 0 || !validateDraft(row.draft).ok) return 'Error'
  if (row.notes.length > 0 || duplicateOf !== undefined) return 'Check'
  return 'OK'
}

export function rowIssues(row: ImportRow, duplicateOf?: number): string[] {
  const validation = validateDraft(row.draft)
  const ruleErrors = validation.ok ? [] : Object.entries(validation.errors).map(([field, messages]) => describeField(field, messages))
  const duplicate = duplicateOf === undefined ? [] : [`Same question text as question ${duplicateOf + 1}.`]
  return [...row.problems, ...ruleErrors, ...row.notes, ...duplicate]
}

export function rowRequest(row: ImportRow): CreateQuestionRequest | null {
  const validation = validateDraft(row.draft)
  return validation.ok ? validation.request : null
}

/** For each row, the index of an earlier row with the same question text. */
export function findDuplicateTexts(rows: readonly ImportRow[]): Map<string, number> {
  const firstIndex = new Map<string, number>()
  const duplicates = new Map<string, number>()
  rows.forEach((row, index) => {
    const key = row.draft.text.trim().toLowerCase()
    if (!key) return
    const earlier = firstIndex.get(key)
    if (earlier === undefined) firstIndex.set(key, index)
    else duplicates.set(row.id, earlier)
  })
  return duplicates
}

function readType(raw: RawQuestion, problems: string[]): QuestionType {
  const given = raw.type.trim().toLowerCase()
  if (TYPES.includes(given)) return given as QuestionType
  if (given) problems.push(`Unknown type "${raw.type.trim()}". Use qcm_single, qcm_multiple or short.`)
  if (raw.options.length === 0 && raw.referenceAnswer.trim()) return QuestionType.short
  if (raw.options.length === 0 && !given) problems.push('No options and no reference answer: the question type is unclear.')
  return raw.correct.length > 1 ? QuestionType.qcm_multiple : QuestionType.qcm_single
}

function readDifficulty(value: string, problems: string[]): Difficulty {
  const given = value.trim().toLowerCase()
  if (!given) return Difficulty.medium
  if (DIFFICULTIES.includes(given)) return given as Difficulty
  problems.push(`Unknown difficulty "${value.trim()}". Use easy, medium or hard.`)
  return Difficulty.medium
}

function readCorrect(letters: readonly string[], optionIds: readonly string[], problems: string[]): string[] {
  const ids: string[] = []
  for (const given of letters) {
    const index = given.trim().toUpperCase().charCodeAt(0) - 65
    const id = given.trim().length === 1 ? optionIds[index] : undefined
    if (!id) problems.push(`Answer "${given.trim()}" is not one of the options.`)
    else if (!ids.includes(id)) ids.push(id)
  }
  return ids
}

function hasDuplicateTexts(texts: readonly string[]): boolean {
  const filled = texts.map((text) => text.toLowerCase()).filter(Boolean)
  return new Set(filled).size !== filled.length
}

/** The editor's tags box splits on commas and reads "\," as a comma inside a tag. */
function escapeTag(tag: string): string {
  return tag.trim().replace(/[\\,]/g, '\\$&')
}

function describeField(field: string, messages: readonly string[]): string {
  const option = /^options\.(\d+)\./.exec(field)
  const text = messages.join(' ')
  return option ? `Option ${letter(Number(option[1]))}: ${text}` : text
}
