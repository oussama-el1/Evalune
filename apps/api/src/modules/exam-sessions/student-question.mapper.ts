import { HttpStatus } from '@nestjs/common'
import type { AssignedQuestionResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'

interface FrozenQuestionRow {
  id: string
  questionId: string
  frozen: Prisma.JsonValue | null
  frozenAt: Date | null
  imageFileId: string | null
}

interface AssignmentRow {
  examQuestionId: string
  position: number
  optionOrder: string[]
}

/** Explicit projection: the frozen snapshot also contains answer keys and grading notes. */
export function toStudentQuestion(
  assignment: AssignmentRow,
  row: FrozenQuestionRow,
  imageUrl: (fileId: string) => string,
): AssignedQuestionResponse {
  const frozen = row.frozen
  if (row.id !== assignment.examQuestionId || row.frozenAt === null || !isRecord(frozen)) throw incomplete()
  if (typeof row.questionId !== 'string' || !row.questionId
    || (row.imageFileId !== null && typeof row.imageFileId !== 'string')
    || !Number.isInteger(assignment.position) || assignment.position < 0
    || assignment.optionOrder.some((id) => typeof id !== 'string')) throw incomplete()
  if (frozen.type !== 'qcm_single' && frozen.type !== 'qcm_multiple' && frozen.type !== 'short') throw incomplete()
  if (typeof frozen.text !== 'string' || !frozen.text.trim()) throw incomplete()
  if (typeof frozen.points !== 'number' || !Number.isFinite(frozen.points) || frozen.points <= 0) throw incomplete()
  if (!Array.isArray(frozen.options)) throw incomplete()

  const options = frozen.options.map((option) => {
    if (!isRecord(option) || typeof option.id !== 'string' || !option.id
      || typeof option.text !== 'string' || !option.text.trim()) throw incomplete()
    return { id: option.id, text: option.text }
  })
  const optionIds = options.map(({ id }) => id)
  if (new Set(optionIds).size !== optionIds.length
    || optionIds.length !== assignment.optionOrder.length
    || new Set(assignment.optionOrder).size !== assignment.optionOrder.length
    || assignment.optionOrder.some((id) => !optionIds.includes(id))
    || (frozen.type === 'short' && optionIds.length !== 0)
    || (frozen.type !== 'short' && optionIds.length < 2)) throw incomplete()

  const byId = new Map(options.map((option) => [option.id, option]))
  return {
    examQuestionId: row.id,
    questionId: row.questionId,
    position: assignment.position,
    optionOrder: [...assignment.optionOrder],
    type: frozen.type,
    text: frozen.text,
    options: assignment.optionOrder.map((id) => byId.get(id)!),
    points: frozen.points,
    imageUrl: row.imageFileId === null ? null : imageUrl(row.imageFileId),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function incomplete(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Published Exam content is incomplete.')
}
