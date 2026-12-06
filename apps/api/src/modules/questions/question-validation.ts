import { HttpStatus } from '@nestjs/common'
import { isUUID } from 'class-validator'
import {
  Difficulty,
  QuestionType,
  type QuestionInput,
  type QuestionOption,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { CreateQuestionDto, UpdateQuestionDto } from './dto/question.dto'

const MIN_OPTIONS = 2
const MAX_OPTIONS = 6
const MAX_POINTS = 9_999.99

type QuestionState = {
  type: unknown
  text: unknown
  options: unknown
  correctOptionIds: unknown
  partialCredit: unknown
  referenceAnswer: unknown
  gradingNotes: unknown
  points: unknown
  tags: unknown
  difficulty: unknown
  imageFileId: unknown
}

export type QuestionFieldErrors = Record<string, string[]>

/** Apply Prisma defaults and canonical empty fields, then validate a POST body as one question. */
export function toCreateQuestionInput(dto: CreateQuestionDto): QuestionInput {
  const qcm = dto.type !== QuestionType.short
  const createErrors: QuestionFieldErrors = {}
  if (dto.type === QuestionType.short) {
    if (dto.options !== undefined) addError(createErrors, 'options', 'Short-answer creation does not accept options.')
    if (dto.correctOptionIds !== undefined) {
      addError(createErrors, 'correctOptionIds', 'Short-answer creation does not accept correct option ids.')
    }
    if (dto.partialCredit !== undefined) {
      addError(createErrors, 'partialCredit', 'Short-answer creation does not accept partial credit.')
    }
  } else {
    if (dto.referenceAnswer !== undefined) {
      addError(createErrors, 'referenceAnswer', 'QCM creation does not accept a reference answer.')
    }
    if (dto.gradingNotes !== undefined) {
      addError(createErrors, 'gradingNotes', 'QCM creation does not accept grading notes.')
    }
  }
  throwIfInvalid(createErrors)

  const state: QuestionState = {
    type: dto.type,
    text: dto.text,
    options: qcm ? toPlainOptions(dto.options) : [],
    correctOptionIds: qcm ? dto.correctOptionIds : [],
    partialCredit: dto.type === QuestionType.qcm_multiple ? (dto.partialCredit ?? false) : false,
    referenceAnswer: dto.type === QuestionType.short ? dto.referenceAnswer : null,
    gradingNotes: dto.type === QuestionType.short ? (dto.gradingNotes ?? null) : null,
    points: dto.points,
    tags: dto.tags,
    difficulty: dto.difficulty,
    imageFileId: dto.imageFileId,
  }
  assertValidQuestionInput(state)
  return state as QuestionInput
}

/** Merge a PATCH without treating `undefined` as a value, then validate the complete result. */
export function mergeQuestionPatch(current: QuestionInput, patch: UpdateQuestionDto): QuestionInput {
  const definedPatch: Record<string, unknown> = Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  )
  if (Array.isArray(definedPatch.options)) definedPatch.options = toPlainOptions(definedPatch.options)
  const state: QuestionState = { ...current, ...definedPatch }
  assertValidQuestionInput(state)
  return state as QuestionInput
}

export function assertValidQuestionInput(state: QuestionState): asserts state is QuestionInput {
  throwIfInvalid(validateQuestionInput(state))
}

function throwIfInvalid(fieldErrors: QuestionFieldErrors): void {
  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'VALIDATION_FAILED',
      'Some fields are invalid.',
      { fieldErrors },
    )
  }
}

/** Whole-object rules that property decorators cannot decide, especially after a PATCH merge. */
export function validateQuestionInput(state: QuestionState): QuestionFieldErrors {
  const errors = validateQuestionContent(state)
  validateMetadata(state, errors)
  return errors
}

type QuestionContent = Omit<QuestionState, 'tags' | 'difficulty' | 'imageFileId'>

export type AnswerKeyCorrection = {
  correctOptionIds?: string[]
  referenceAnswer?: string
}

/** Validate against the bank row or the frozen copy independently. */
export function validateAnswerKeyCorrection(current: QuestionContent, key: AnswerKeyCorrection): AnswerKeyCorrection {
  const field = current.type === QuestionType.short ? 'referenceAnswer' : 'correctOptionIds'
  const fields = key && typeof key === 'object' && !Array.isArray(key) ? Object.keys(key) : []
  const defined = fields.filter((name) => key[name as keyof AnswerKeyCorrection] !== undefined)
  if (defined.length !== 1 || defined[0] !== field || fields.some(
    (name) => name !== 'correctOptionIds' && name !== 'referenceAnswer',
  )) {
    const invalidField = defined.length === 1 && defined[0] === 'correctOptionIds' ? 'correctOptionIds' : field
    throwIfInvalid({ [invalidField]: ['Provide only the answer key field supported by this question type.'] })
  }
  const referenceAnswer = typeof key.referenceAnswer === 'string' ? key.referenceAnswer.trim() : key.referenceAnswer
  const correction = field === 'referenceAnswer'
    ? { referenceAnswer }
    : { correctOptionIds: key.correctOptionIds }
  const errors = validateQuestionContent({ ...current, ...correction })
  if (typeof correction.referenceAnswer === 'string' && correction.referenceAnswer.includes('\0')) {
    addError(errors, 'referenceAnswer', 'The reference answer cannot contain NUL characters.')
  }
  throwIfInvalid(errors)
  return correction
}

export function validateQuestionContent(state: QuestionContent): QuestionFieldErrors {
  const errors: QuestionFieldErrors = {}
  const add = (field: string, message: string) => addError(errors, field, message)

  if (!Object.values(QuestionType).includes(state.type as QuestionType)) {
    add('type', 'Choose a valid question type.')
  }
  if (typeof state.text !== 'string' || state.text.trim().length === 0) {
    add('text', 'Enter the question text.')
  }

  const options = Array.isArray(state.options) ? state.options : null
  const correctOptionIds = Array.isArray(state.correctOptionIds) ? state.correctOptionIds : null
  if (!options) add('options', 'Options must be an array.')
  if (!correctOptionIds) add('correctOptionIds', 'Correct option ids must be an array.')

  if (options) validateOptions(options, errors)
  if (correctOptionIds) validateCorrectOptionIds(correctOptionIds, errors)

  if (state.type === QuestionType.qcm_single || state.type === QuestionType.qcm_multiple) {
    if (options && (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS)) {
      add('options', `Use between ${MIN_OPTIONS} and ${MAX_OPTIONS} options.`)
    }
    if (correctOptionIds && state.type === QuestionType.qcm_single && correctOptionIds.length !== 1) {
      add('correctOptionIds', 'Choose exactly one correct option.')
    }
    if (correctOptionIds && state.type === QuestionType.qcm_multiple && correctOptionIds.length < 1) {
      add('correctOptionIds', 'Choose at least one correct option.')
    }
    if (options && correctOptionIds) {
      const optionIds = new Set(options.flatMap((option) => isQuestionOption(option) ? [option.id] : []))
      if (correctOptionIds.some((id) => typeof id !== 'string' || !optionIds.has(id))) {
        add('correctOptionIds', 'Every correct option id must identify one of the options.')
      }
    }
    if (state.type === QuestionType.qcm_single && state.partialCredit !== false) {
      add('partialCredit', 'Partial credit is only available for multiple-choice questions.')
    }
    if (typeof state.partialCredit !== 'boolean') add('partialCredit', 'Partial credit must be true or false.')
    if (state.referenceAnswer !== null) add('referenceAnswer', 'QCM questions cannot have a reference answer.')
    if (state.gradingNotes !== null) add('gradingNotes', 'QCM questions cannot have grading notes.')
  }

  if (state.type === QuestionType.short) {
    if (options && options.length !== 0) add('options', 'Short-answer questions cannot have options.')
    if (correctOptionIds && correctOptionIds.length !== 0) {
      add('correctOptionIds', 'Short-answer questions cannot have correct option ids.')
    }
    if (state.partialCredit !== false) add('partialCredit', 'Short-answer questions cannot use partial credit.')
    if (typeof state.referenceAnswer !== 'string' || state.referenceAnswer.trim().length === 0) {
      add('referenceAnswer', 'Enter a reference answer.')
    }
    if (state.gradingNotes !== null && typeof state.gradingNotes !== 'string') {
      add('gradingNotes', 'Grading notes must be text or null.')
    }
  }

  if (!isValidPoints(state.points)) {
    add('points', `Points must be between 0.01 and ${MAX_POINTS}, with at most 2 decimal places.`)
  }
  return errors
}

function validateOptions(options: unknown[], errors: QuestionFieldErrors): void {
  const seenIds = new Set<string>()
  options.forEach((option, index) => {
    if (!isQuestionOption(option)) {
      addError(errors, `options.${index}`, 'Every option must have a text id and text value.')
      return
    }
    if (option.id.trim().length === 0) addError(errors, `options.${index}.id`, 'Option ids cannot be blank.')
    if (option.text.trim().length === 0) addError(errors, `options.${index}.text`, 'Option text cannot be blank.')
    if (seenIds.has(option.id)) addError(errors, `options.${index}.id`, 'Option ids must be unique.')
    seenIds.add(option.id)
  })
}

function validateCorrectOptionIds(ids: unknown[], errors: QuestionFieldErrors): void {
  if (ids.some((id) => typeof id !== 'string' || id.trim().length === 0)) {
    addError(errors, 'correctOptionIds', 'Correct option ids must be nonblank text.')
  }
  if (new Set(ids).size !== ids.length) addError(errors, 'correctOptionIds', 'Correct option ids must be unique.')
}

function validateMetadata(state: QuestionState, errors: QuestionFieldErrors): void {
  if (!Array.isArray(state.tags)) {
    addError(errors, 'tags', 'Tags must be an array.')
  } else {
    if (state.tags.some((tag) => typeof tag !== 'string' || tag.trim().length === 0)) {
      addError(errors, 'tags', 'Tags must be nonblank text.')
    }
    if (new Set(state.tags).size !== state.tags.length) addError(errors, 'tags', 'Tags must be unique.')
  }
  if (!Object.values(Difficulty).includes(state.difficulty as Difficulty)) {
    addError(errors, 'difficulty', 'Choose easy, medium or hard.')
  }
  if (state.imageFileId !== null && (typeof state.imageFileId !== 'string' || !isUUID(state.imageFileId))) {
    addError(errors, 'imageFileId', 'Image file id must be a UUID or null.')
  }
}

function isQuestionOption(value: unknown): value is QuestionOption {
  return (
    typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'text' in value
    && typeof value.id === 'string'
    && typeof value.text === 'string'
  )
}

function toPlainOptions(value: unknown): unknown {
  return Array.isArray(value) && value.every(isQuestionOption)
    ? value.map(({ id, text }) => ({ id, text }))
    : value
}

function isValidPoints(value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0.01 || value > MAX_POINTS) return false
  return Math.abs(value * 100 - Math.round(value * 100)) < Number.EPSILON * 100 * Math.abs(value)
}

function addError(errors: QuestionFieldErrors, field: string, message: string): void {
  const messages = errors[field] ?? []
  messages.push(message)
  errors[field] = messages
}
