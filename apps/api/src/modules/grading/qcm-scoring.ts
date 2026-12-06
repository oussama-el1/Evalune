// Owner: Member 3
// Automatic QCM scoring (US-34). Pure functions: no database, so every rule is unit-tested.
import type { Prisma } from '../../generated/prisma/client'

export type ChoiceQuestionType = 'qcm_single' | 'qcm_multiple'

/** The part of ExamQuestion.frozen (E1) that grading reads. */
export interface FrozenQuestion {
  type: ChoiceQuestionType | 'short'
  text: string
  options: { id: string; text: string }[]
  correctOptionIds: string[]
  partialCredit: boolean
  points: number
  /** Short answers (US-35): what the AI compares the student's answer with. */
  referenceAnswer: string | null
  gradingNotes: string | null
}

export interface FrozenChoiceQuestion extends FrozenQuestion {
  type: ChoiceQuestionType
}

export function isChoiceQuestion(question: FrozenQuestion): question is FrozenChoiceQuestion {
  return question.type === 'qcm_single' || question.type === 'qcm_multiple'
}

/** Reads the frozen copy taken at publish; null when it is missing or not in the expected shape. */
export function parseFrozenQuestion(json: Prisma.JsonValue | null): FrozenQuestion | null {
  if (json === null || typeof json !== 'object' || Array.isArray(json)) return null
  const { type, text, options, correctOptionIds, partialCredit, points, referenceAnswer, gradingNotes } =
    json as Record<string, unknown>
  if (type !== 'qcm_single' && type !== 'qcm_multiple' && type !== 'short') return null
  if (typeof text !== 'string' || typeof points !== 'number' || !Number.isFinite(points)) return null
  if (!Array.isArray(options) || !Array.isArray(correctOptionIds)) return null
  const parsedOptions = options.flatMap((option) =>
    option && typeof option === 'object' && typeof option.id === 'string' && typeof option.text === 'string'
      ? [{ id: option.id, text: option.text }]
      : [],
  )
  return {
    type,
    text,
    options: parsedOptions,
    correctOptionIds: correctOptionIds.filter((id): id is string => typeof id === 'string'),
    partialCredit: partialCredit === true,
    points,
    referenceAnswer: typeof referenceAnswer === 'string' && referenceAnswer.trim() !== '' ? referenceAnswer : null,
    gradingNotes: typeof gradingNotes === 'string' && gradingNotes.trim() !== '' ? gradingNotes : null,
  }
}

/**
 * The score of one answer against the frozen key (features.md, decision G8):
 * - qcm_single: full points for exactly the key option, else 0;
 * - qcm_multiple: full points only for every key option and no other;
 * - qcm_multiple with partial credit: points × max(0, (right − wrong) / key size).
 * An empty answer scores 0. Rounded to 2 decimals (Decimal(6,2), C6).
 */
export function scoreChoice(question: FrozenChoiceQuestion, selectedOptionIds: readonly string[]): number {
  const key = new Set(question.correctOptionIds)
  const selected = new Set(selectedOptionIds)
  if (key.size === 0 || selected.size === 0) return 0

  let right = 0
  for (const id of selected) if (key.has(id)) right++
  const wrong = selected.size - right

  if (question.type === 'qcm_single') return selected.size === 1 && right === 1 ? question.points : 0
  if (right === key.size && wrong === 0) return question.points
  if (!question.partialCredit) return 0
  return roundScore(question.points * Math.max(0, (right - wrong) / key.size))
}

export function roundScore(value: number): number {
  return Math.round(value * 100) / 100
}
