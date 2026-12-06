import { HttpStatus } from '@nestjs/common'
import type { QuestionBankSummary, QuestionInput, QuestionResponse } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../common/errors/app-error'
import { assertValidQuestionInput } from './question-validation'

/** The bank never reads answer content or internal ownership and archival fields. */
export const questionBankSelect = {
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
} as const satisfies Prisma.QuestionSelect

type QuestionBankRow = Prisma.QuestionGetPayload<{ select: typeof questionBankSelect }>

export function toQuestionBankSummary(row: QuestionBankRow): QuestionBankSummary {
  return {
    id: row.id,
    organizationId: row.organizationId,
    type: row.type,
    text: row.text,
    points: row.points.toNumber(),
    tags: row.tags,
    difficulty: row.difficulty,
    imageFileId: row.imageFileId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Fields required to serialize the owner-facing question response. */
export const questionResponseSelect = {
  id: true,
  organizationId: true,
  ownerId: true,
  type: true,
  text: true,
  options: true,
  correctOptionIds: true,
  partialCredit: true,
  referenceAnswer: true,
  gradingNotes: true,
  points: true,
  tags: true,
  difficulty: true,
  imageFileId: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.QuestionSelect

export type QuestionResponseRow = Prisma.QuestionGetPayload<{ select: typeof questionResponseSelect }>

/** Convert and validate the canonical Question-owned fields stored by Prisma. */
export function toQuestionInput(row: QuestionResponseRow): QuestionInput {
  const input = {
    type: row.type,
    text: row.text,
    options: row.options,
    correctOptionIds: row.correctOptionIds,
    partialCredit: row.partialCredit,
    referenceAnswer: row.referenceAnswer,
    gradingNotes: row.gradingNotes,
    points: row.points.toNumber(),
    tags: row.tags,
    difficulty: row.difficulty,
    imageFileId: row.imageFileId,
  }

  assertValidStoredQuestion(input)

  return input
}

export function toQuestionResponse(row: QuestionResponseRow): QuestionResponse {
  const input = toQuestionInput(row)

  return {
    ...input,
    id: row.id,
    organizationId: row.organizationId,
    ownerId: row.ownerId,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Persisted data that violates the Question contract is a server invariant failure, not bad input. */
function assertValidStoredQuestion(
  input: Parameters<typeof assertValidQuestionInput>[0],
): asserts input is QuestionInput {
  try {
    assertValidQuestionInput(input)
  } catch (error) {
    if (error instanceof AppError && error.getStatus() === HttpStatus.UNPROCESSABLE_ENTITY) {
      throw new Error('Stored question data failed validation.')
    }
    throw error
  }
}
