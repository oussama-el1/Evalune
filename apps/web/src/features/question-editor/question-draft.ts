import {
  Difficulty,
  QuestionType,
  type CreateQuestionRequest,
  type QuestionOption,
  type QuestionResponse,
  type UpdateQuestionRequest,
} from '@evalune/contracts'

type DraftFields = {
  text: string
  pointsText: string
  tagsText: string
  difficulty: Difficulty
  imageFileId: string | null
}

type ChoiceFields = {
  options: QuestionOption[]
  correctOptionIds: string[]
}

export type ChoiceDraft = DraftFields & ChoiceFields & (
  | { type: 'qcm_single' }
  | { type: 'qcm_multiple'; partialCredit: boolean }
)

export type QuestionDraft = ChoiceDraft | (DraftFields & {
  type: 'short'
  referenceAnswer: string
  gradingNotes: string
})

export type QuestionErrors = Record<string, string[]>

export type QuestionPreview = Readonly<{ text: string; points: number | null; imageUrl?: string }> & (
  | Readonly<{ type: 'short' }>
  | Readonly<{ type: 'qcm_single' | 'qcm_multiple'; options: readonly Readonly<QuestionOption>[] }>
)

export const MIN_OPTIONS = 2
export const MAX_OPTIONS = 6

export function newOption(): QuestionOption {
  return { id: crypto.randomUUID(), text: '' }
}

export function newQuestionDraft(): QuestionDraft {
  return {
    text: '',
    pointsText: '1',
    tagsText: '',
    difficulty: Difficulty.medium,
    imageFileId: null,
    type: QuestionType.qcm_single,
    options: [newOption(), newOption()],
    correctOptionIds: [],
  }
}

export function draftFromQuestion(question: QuestionResponse): QuestionDraft {
  const fields = {
    text: question.text,
    pointsText: String(question.points),
    tagsText: question.tags.map((tag) => tag.replace(/[\\,]/g, '\\$&')).join(', '),
    difficulty: question.difficulty,
    imageFileId: question.imageFileId,
  }
  if (question.type === QuestionType.short) {
    return {
      ...fields,
      type: question.type,
      referenceAnswer: question.referenceAnswer,
      gradingNotes: question.gradingNotes ?? '',
    }
  }

  const choice = { ...fields, type: question.type, options: question.options, correctOptionIds: question.correctOptionIds }
  return question.type === QuestionType.qcm_single
    ? { ...choice, type: question.type }
    : { ...choice, type: question.type, partialCredit: question.partialCredit }
}

export function changeQuestionType(draft: QuestionDraft, type: QuestionType): QuestionDraft {
  if (type === draft.type) return draft
  const fields = {
    text: draft.text,
    pointsText: draft.pointsText,
    tagsText: draft.tagsText,
    difficulty: draft.difficulty,
    imageFileId: draft.imageFileId,
  }
  if (type === QuestionType.short) return { ...fields, type, referenceAnswer: '', gradingNotes: '' }

  const options = draft.type === QuestionType.short ? [newOption(), newOption()] : draft.options
  const correctOptionIds = draft.type === QuestionType.short ? [] : draft.correctOptionIds
  if (type === QuestionType.qcm_single) {
    return { ...fields, type, options, correctOptionIds: correctOptionIds.length === 1 ? correctOptionIds : [] }
  }
  return { ...fields, type, options, correctOptionIds, partialCredit: false }
}

export function removeOption(draft: ChoiceDraft, id: string): ChoiceDraft {
  if (draft.options.length <= MIN_OPTIONS) return draft
  return {
    ...draft,
    options: draft.options.filter((option) => option.id !== id),
    correctOptionIds: draft.correctOptionIds.filter((correctId) => correctId !== id),
  }
}

export function moveOption(draft: ChoiceDraft, index: number, offset: -1 | 1): ChoiceDraft {
  const destination = index + offset
  if (index < 0 || index >= draft.options.length || destination < 0 || destination >= draft.options.length) return draft
  const options = [...draft.options]
  const [option] = options.splice(index, 1)
  options.splice(destination, 0, option!)
  return { ...draft, options }
}

/** The comma-separated control round-trips existing tags containing commas or backslashes. */
function parseTags(text: string): string[] {
  if (!text.trim()) return []
  const tags: string[] = []
  let tag = ''
  for (const piece of text.split(/(\\[\\,]|,)/)) {
    if (piece === ',') {
      tags.push(tag.trim())
      tag = ''
    } else {
      tag += piece.length === 2 && (piece === '\\\\' || piece === '\\,') ? piece[1] : piece
    }
  }
  return [...tags, tag.trim()]
}

function parsePoints(text: string): number | null {
  const input = text.trim()
  const points = Number(input)
  return /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(input) && points >= 0.01 && points <= 9999.99
    ? points
    : null
}

export function toQuestionPreview(draft: QuestionDraft, imageUrl?: string): QuestionPreview {
  const fields = {
    text: draft.text,
    points: parsePoints(draft.pointsText),
    ...(imageUrl ? { imageUrl } : {}),
  }
  if (draft.type === QuestionType.short) return { ...fields, type: draft.type }

  return {
    ...fields,
    type: draft.type,
    options: draft.options.map(({ id, text }) => ({ id, text })),
  }
}

export function validateDraft(draft: QuestionDraft):
  | { ok: true; request: CreateQuestionRequest }
  | { ok: false; errors: QuestionErrors } {
  const errors: QuestionErrors = {}
  const text = draft.text.trim()
  const points = parsePoints(draft.pointsText)
  const tags = parseTags(draft.tagsText)
  if (!text) errors.text = ['Enter the question text.']
  if (points === null) {
    errors.points = ['Enter points from 0.01 to 9999.99 with up to two decimal places.']
  }
  if (tags.some((tag) => !tag)) errors.tags = ['Tags cannot be blank.']
  else if (new Set(tags).size !== tags.length) errors.tags = ['Tags must be unique.']
  if (!Object.values(Difficulty).includes(draft.difficulty)) errors.difficulty = ['Choose a difficulty.']

  const metadata = {
    text,
    tags,
    difficulty: draft.difficulty,
    ...(draft.imageFileId === null ? {} : { imageFileId: draft.imageFileId }),
  }
  switch (draft.type) {
    case QuestionType.short: {
      const referenceAnswer = draft.referenceAnswer.trim()
      if (!referenceAnswer) errors.referenceAnswer = ['Enter a reference answer.']
      if (points === null || Object.keys(errors).length) return { ok: false, errors }
      return {
        ok: true,
        request: { ...metadata, points, type: draft.type, referenceAnswer, gradingNotes: draft.gradingNotes.trim() || null },
      }
    }
    case QuestionType.qcm_single:
    case QuestionType.qcm_multiple: {
      const options = draft.options.map(({ id, text }) => ({ id: id.trim(), text: text.trim() }))
      const optionIds = new Set<string>()
      if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
        errors.options = ['Use between 2 and 6 options.']
      }
      options.forEach(({ id, text }, index) => {
        if (!id || optionIds.has(id)) errors[`options.${index}.id`] = ['Each option needs a unique ID.']
        if (!text) errors[`options.${index}.text`] = ['Enter the option text.']
        optionIds.add(id)
      })

      const correct = draft.correctOptionIds.map((id) => id.trim())
      const [first, ...rest] = correct
      if (!first || (draft.type === QuestionType.qcm_single && rest.length > 0)) {
        errors.correctOptionIds = [draft.type === QuestionType.qcm_single
          ? 'Choose exactly one correct option.'
          : 'Choose at least one correct option.']
      } else if (new Set(correct).size !== correct.length || correct.some((id) => !id || !optionIds.has(id))) {
        errors.correctOptionIds = ['Choose distinct correct answers from the available options.']
      }

      if (!first || points === null || Object.keys(errors).length) return { ok: false, errors }
      const request: CreateQuestionRequest = draft.type === QuestionType.qcm_single
        ? { ...metadata, points, type: draft.type, options, correctOptionIds: [first] }
        : { ...metadata, points, type: draft.type, options, correctOptionIds: [first, ...rest], partialCredit: draft.partialCredit }
      return { ok: true, request }
    }
    default:
      return { ok: false, errors: { ...errors, type: ['Choose a question type.'] } }
  }
}

export function questionPatch(request: CreateQuestionRequest, current: QuestionResponse): UpdateQuestionRequest {
  const patch: UpdateQuestionRequest = {}
  function includeChanged<K extends keyof UpdateQuestionRequest>(key: K, value: UpdateQuestionRequest[K]) {
    if (!sameValue(value, current[key])) patch[key] = value
  }

  includeChanged('type', request.type)
  includeChanged('text', request.text)
  includeChanged('points', request.points)
  includeChanged('tags', request.tags)
  includeChanged('difficulty', request.difficulty)

  includeChanged('imageFileId', request.imageFileId ?? null)

  // Merge on the server retains omitted values.
  if (request.type === QuestionType.short) {
    includeChanged('options', [])
    includeChanged('correctOptionIds', [])
    includeChanged('partialCredit', false)
    includeChanged('referenceAnswer', request.referenceAnswer)
    includeChanged('gradingNotes', request.gradingNotes ?? (current.gradingNotes === '' ? '' : null))
  } else {
    includeChanged('options', request.options)
    includeChanged('correctOptionIds', request.correctOptionIds)
    includeChanged('partialCredit', request.partialCredit ?? false)
    includeChanged('referenceAnswer', null)
    includeChanged('gradingNotes', null)
  }
  return patch
}

export function sameDraft(left: QuestionDraft, right: QuestionDraft): boolean {
  return sameValue(left, right)
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

export function hasDraftChanges(
  draft: QuestionDraft,
  baseline: QuestionDraft,
  question: QuestionResponse | null,
): boolean {
  if (sameDraft(draft, baseline)) return false
  if (!question) return true

  const validation = validateDraft(draft)
  return !validation.ok || Object.keys(questionPatch(validation.request, question)).length > 0
}

/** Keep errors for unchanged inputs and follow answer options when their positions change. */
export function retainQuestionErrors(
  errors: QuestionErrors,
  submitted: QuestionDraft,
  current: QuestionDraft,
): QuestionErrors {
  const retained: QuestionErrors = {}
  for (const [path, messages] of Object.entries(errors)) {
    const option = /^options\.(\d+)(\.(?:id|text))?$/.exec(path)
    if (option) {
      if (submitted.type !== current.type || submitted.type === 'short' || current.type === 'short') continue
      const before = submitted.options[Number(option[1])]
      if (!before) continue
      const index = current.options.findIndex(({ id }) => id === before.id)
      const after = current.options[index]
      if (after && (option[2] === '.id' || before.text === after.text)) {
        retained[`options.${index}${option[2] ?? ''}`] = messages
      }
    } else if (sameValue(errorFieldValue(submitted, path), errorFieldValue(current, path))) {
      retained[path] = messages
    }
  }
  return retained
}

function errorFieldValue(draft: QuestionDraft, path: string): unknown {
  switch (path) {
    case 'points': return draft.pointsText
    case 'tags': return draft.tagsText
    case 'fileId': return draft.imageFileId
    case 'options':
      return draft.type === 'short' ? null : [draft.type, draft.options.map(({ id }) => id)]
    case 'correctOptionIds':
      return draft.type === 'short' ? null : [
        draft.type, draft.correctOptionIds, draft.options.map(({ id }) => id).sort(),
      ]
    default: {
      const fields: Record<string, unknown> = draft
      return fields[path]
    }
  }
}

/** Replay only edits made after submission over the latest server response. */
export function rebaseQuestionDraft(
  submitted: QuestionDraft,
  current: QuestionDraft,
  saved: QuestionDraft,
): QuestionDraft {
  if (sameDraft(current, submitted)) return saved

  const fields: DraftFields = {
    text: current.text.trim() === submitted.text.trim() ? saved.text : current.text,
    pointsText: parsePoints(current.pointsText) === parsePoints(submitted.pointsText) ? saved.pointsText : current.pointsText,
    tagsText: sameValue(parseTags(current.tagsText), parseTags(submitted.tagsText)) ? saved.tagsText : current.tagsText,
    difficulty: current.difficulty === submitted.difficulty ? saved.difficulty : current.difficulty,
    imageFileId: current.imageFileId === submitted.imageFileId ? saved.imageFileId : current.imageFileId,
  }

  if (current.type !== submitted.type) return { ...current, ...fields }
  if (saved.type !== current.type) {
    // A changed answer belongs to its local type. Metadata-only edits can use the server's type.
    const metadataReverted = {
      ...current,
      text: submitted.text,
      pointsText: submitted.pointsText,
      tagsText: submitted.tagsText,
      difficulty: submitted.difficulty,
      imageFileId: submitted.imageFileId,
    }
    const before = validateDraft(submitted)
    const after = validateDraft(metadataReverted)
    const contentUnchanged = before.ok && after.ok
      ? sameValue(before.request, after.request)
      : sameDraft(metadataReverted, submitted)
    return { ...(contentUnchanged ? saved : current), ...fields }
  }

  if (current.type === 'short' && submitted.type === 'short' && saved.type === 'short') {
    return {
      ...saved,
      ...fields,
      referenceAnswer: current.referenceAnswer.trim() === submitted.referenceAnswer.trim() ? saved.referenceAnswer : current.referenceAnswer,
      gradingNotes: current.gradingNotes.trim() === submitted.gradingNotes.trim() ? saved.gradingNotes : current.gradingNotes,
    }
  }

  if (current.type !== 'short' && submitted.type !== 'short' && saved.type !== 'short') {
    const choice = { ...saved, ...fields, ...rebaseChoiceFields(submitted, current, saved) }
    if (choice.type === 'qcm_multiple' && current.type === 'qcm_multiple' && submitted.type === 'qcm_multiple') {
      choice.partialCredit = current.partialCredit === submitted.partialCredit ? choice.partialCredit : current.partialCredit
    }
    return choice
  }

  return { ...saved, ...fields }
}

function rebaseChoiceFields(submitted: ChoiceFields, current: ChoiceFields, saved: ChoiceFields): ChoiceFields {
  const submittedIds = submitted.options.map(({ id }) => id)
  const currentIds = current.options.map(({ id }) => id)
  const savedById = new Map(saved.options.map((option) => [option.id, option]))
  const submittedById = new Map(submitted.options.map((option) => [option.id, option]))
  const editedById = new Map(current.options
    .filter(({ id, text }) => text.trim() !== submittedById.get(id)?.text.trim())
    .map((option) => [option.id, option]))
  const keyChanged = !sameValue(current.correctOptionIds, submitted.correctOptionIds)
  const optionOrderChanged = !sameValue(currentIds, submittedIds)

  // With no local structural edit, restore only a removed option the teacher edited or selected.
  const neededIds = new Set([...editedById.keys(), ...(keyChanged ? current.correctOptionIds : [])])
  const neededLocalOptions = current.options.filter(({ id }) => neededIds.has(id) && !savedById.has(id))
  const source = optionOrderChanged ? current.options : [...saved.options, ...neededLocalOptions]
  const options = source.map((option) => editedById.get(option.id) ?? savedById.get(option.id) ?? option)
  const retainedIds = new Set(options.map(({ id }) => id))
  const key = keyChanged ? current.correctOptionIds : saved.correctOptionIds
  return { options, correctOptionIds: key.filter((id) => retainedIds.has(id)) }
}
