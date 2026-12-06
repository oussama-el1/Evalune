import { HttpStatus, Injectable } from '@nestjs/common'
import type {
  CreateQuestionRequest, MembershipRole, QuestionBankResponse, QuestionInput, QuestionResponse,
  QuestionTagDiscoveryResponse,
} from '@evalune/contracts'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { AppError } from '../../common/errors/app-error'
import { toFieldErrors } from '../../common/validation/validation-exception.factory'
import { Prisma } from '../../generated/prisma/client'
import { isForeignKeyViolation } from '../../prisma/prisma-errors'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { FilesService } from '../files/files.service'
import { OrganizationsService } from '../organizations/organizations.service'
import type { QuestionBankQueryDto } from './dto/question-bank-query.dto'
import type { QuestionTagQueryDto } from './dto/question-tag-query.dto'
import type { UpdateQuestionDto } from './dto/question.dto'
import { CreateQuestionDto } from './dto/question.dto'
import { QuestionTagCursor } from './question-tag-cursor'
import {
  assertValidQuestionInput, mergeQuestionPatch, toCreateQuestionInput, validateAnswerKeyCorrection,
  type AnswerKeyCorrection, type QuestionFieldErrors,
} from './question-validation'
import {
  questionBankSelect,
  questionResponseSelect,
  toQuestionBankSummary,
  toQuestionInput,
  toQuestionResponse,
} from './questions.mapper'

const QUESTION_WRITER_ROLES: readonly MembershipRole[] = ['owner', 'member']
// Stay within a signed 32-bit Prisma offset even though the public page can be larger.
const MAX_QUESTION_BANK_SKIP = 2_147_483_647n
const QUESTION_PATCH_FIELDS = [
  'type',
  'text',
  'options',
  'correctOptionIds',
  'partialCredit',
  'referenceAnswer',
  'gradingNotes',
  'points',
  'tags',
  'difficulty',
  'imageFileId',
] as const satisfies readonly (keyof UpdateQuestionDto)[]

const QUESTION_REFERENCE_CONSTRAINTS = new Set([
  'exam_questions_question_id_fkey',
  'answers_question_id_fkey',
  'answer_grades_question_id_fkey',
  'similarity_pairs_question_id_fkey',
])

class QuestionReferenceDeleteBlocked extends Error {}

export type ImportDraftValidationResult =
  | { input: QuestionInput; fieldErrors?: never }
  | { input?: never; fieldErrors: QuestionFieldErrors }

/** Exam-owned association data derived from a locked, validated Question row. */
export interface PublishableQuestionSnapshot {
  questionId: string
  frozen: Prisma.InputJsonObject
  imageFileId: string | null
}

@Injectable()
export class QuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    private readonly tagCursor?: QuestionTagCursor,
  ) {}

  async listOwned(
    organizationId: string,
    ownerId: string,
    query: QuestionBankQueryDto,
  ): Promise<QuestionBankResponse> {
    if (!(await this.organizations.getMembership(organizationId, ownerId))) throw organizationNotFound()

    const { q, type, difficulty, tags, sortBy, sortDir, page, pageSize } = query
    const where: Prisma.QuestionWhereInput = { organizationId, ownerId, archivedAt: null }
    if (type) where.type = type
    if (difficulty) where.difficulty = difficulty
    if (q?.includes('\0') || tags?.some((tag) => tag.includes('\0'))) {
      // PostgreSQL text cannot contain NUL, so a literal filter containing one matches no rows.
      where.id = { in: [] }
    } else {
      // PostgreSQL treats these characters as pattern syntax in ILIKE.
      if (q) where.text = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }
      if (tags?.length) where.tags = { hasEvery: tags }
    }

    const skip = (BigInt(page) - 1n) * BigInt(pageSize)
    const orderBy: Prisma.QuestionOrderByWithRelationInput[] = [{ [sortBy]: sortDir }, { id: sortDir }]
    const [total, rows] = await Promise.all([
      this.prisma.question.count({ where }),
      skip > MAX_QUESTION_BANK_SKIP
        ? Promise.resolve([])
        : this.prisma.question.findMany({ where, orderBy, skip: Number(skip), take: pageSize, select: questionBankSelect }),
    ])

    return {
      items: rows.map(toQuestionBankSummary),
      meta: { page, pageSize, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) },
    }
  }

  async listOwnedTags(
    organizationId: string,
    ownerId: string,
    query: QuestionTagQueryDto,
  ): Promise<QuestionTagDiscoveryResponse> {
    if (!(await this.organizations.getMembership(organizationId, ownerId))) throw organizationNotFound()
    // The module wires the provider; direct consumers of the existing CRUD methods can omit it.
    if (!this.tagCursor) throw new Error('Question tag cursor provider is unavailable.')
    const { limit, cursor, q = '' } = query
    const scope = { organizationId: organizationId.toLowerCase(), ownerId, q, limit }
    const lastTag = cursor === undefined ? undefined : await this.tagCursor.read(cursor, scope)
    if (q.includes('\0')) return { items: [], nextCursor: null }

    const rows = await this.prisma.$queryRaw<{ tag: string }[]>`
      SELECT DISTINCT expanded.tag COLLATE "C" AS tag
      FROM questions AS question
      CROSS JOIN LATERAL unnest(question.tags) AS expanded(tag)
      WHERE question.organization_id = ${organizationId}::uuid
        AND question.owner_id = ${ownerId}::uuid
        AND question.archived_at IS NULL
        ${q ? Prisma.sql`AND strpos(lower(expanded.tag), lower(${q}::text)) > 0` : Prisma.empty}
        ${lastTag === undefined ? Prisma.empty : Prisma.sql`AND expanded.tag COLLATE "C" > ${lastTag}::text COLLATE "C"`}
      ORDER BY tag ASC
      LIMIT ${limit + 1}
    `
    const items = rows.slice(0, limit).map(({ tag }) => tag)
    const nextCursor = rows.length > limit ? await this.tagCursor.issue(scope, items[items.length - 1]) : null
    return { items, nextCursor }
  }

  /** Validate an import preview row with the manual POST rules, without persistence. */
  async validateImportDraft(input: unknown): Promise<ImportDraftValidationResult> {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      return { fieldErrors: { draft: ['Question draft must be an object.'] } }
    }
    const dto = plainToInstance(CreateQuestionDto, input)
    const errors = toFieldErrors(await validate(dto, { whitelist: true, forbidNonWhitelisted: true, stopAtFirstError: true }))
    if (dto.imageFileId !== null && dto.imageFileId !== undefined) {
      errors.imageFileId = ['Imported questions cannot include images.']
    }
    if (Object.keys(errors).length) return { fieldErrors: errors }
    try {
      return { input: toCreateQuestionInput(dto) }
    } catch (error) {
      if (!(error instanceof AppError) || error.getStatus() !== HttpStatus.UNPROCESSABLE_ENTITY) throw error
      return { fieldErrors: (error.getResponse() as { fieldErrors: QuestionFieldErrors }).fieldErrors }
    }
  }

  /** Import Save owns the transaction. Every row is checked before the first write. */
  async bulkCreate(tx: Prisma.TransactionClient, organizationId: string, ownerId: string, drafts: readonly CreateQuestionRequest[]): Promise<string[]> {
    const membership = await this.organizations.getMembership(organizationId, ownerId, tx)
    if (!membership) throw organizationNotFound()
    if (!QUESTION_WRITER_ROLES.includes(membership.role)) throw forbidden()
    await this.organizations.requireWritable(organizationId, tx)

    const inputs: QuestionInput[] = []
    const fieldErrors: QuestionFieldErrors = {}
    for (const [index, draft] of drafts.entries()) {
      const result = await this.validateImportDraft(draft)
      if (result.fieldErrors) {
        for (const [field, messages] of Object.entries(result.fieldErrors)) fieldErrors[`rows.${index}.${field}`] = messages
      } else inputs.push(result.input)
    }
    if (Object.keys(fieldErrors).length) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', { fieldErrors })
    }

    const ids: string[] = []
    for (const input of inputs) {
      const question = await tx.question.create({
        data: {
          organizationId, ownerId, type: input.type, text: input.text,
          options: input.options.map(({ id, text }) => ({ id, text })),
          correctOptionIds: input.correctOptionIds, partialCredit: input.partialCredit,
          referenceAnswer: input.referenceAnswer, gradingNotes: input.gradingNotes,
          points: input.points, tags: input.tags, difficulty: input.difficulty, imageFileId: null,
        },
        select: { id: true },
      })
      await this.audit.record(tx, {
        actorId: ownerId, action: 'question.created', targetType: 'question', targetId: question.id,
        organizationId, details: { type: input.type },
      })
      ids.push(question.id)
    }
    return ids
  }

  /** Load an owner-facing question while hiding missing and inaccessible resources alike. */
  async getOwned(questionId: string, ownerId: string): Promise<QuestionResponse> {
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, ownerId },
      select: questionResponseSelect,
    })
    if (!question) throw questionNotFound()

    const membership = await this.organizations.getMembership(question.organizationId, ownerId)
    if (!membership) throw questionNotFound()

    return toQuestionResponse(question)
  }

  /** Verify that a draft exam may select every requested question without exposing question content. */
  async assertSelectableForExam(
    tx: Prisma.TransactionClient,
    input: {
      questionIds: readonly string[]
      organizationId: string
      ownerId: string
    },
  ): Promise<void> {
    if (input.questionIds.length === 0) return

    const questionIds = [...new Set(input.questionIds)]
    const questions = await tx.question.findMany({
      where: {
        id: { in: questionIds },
        organizationId: input.organizationId,
        ownerId: input.ownerId,
      },
      select: { id: true, archivedAt: true },
    })

    if (questions.length !== questionIds.length) throw questionNotFound()
    if (questions.some((question) => question.archivedAt !== null)) throw archivedQuestionSelectionConflict()
  }

  /** Hold shared row locks until the caller commits its publication transaction. */
  async snapshotsForPublication(
    tx: Prisma.TransactionClient,
    input: { questionIds: readonly string[]; organizationId: string; ownerId: string },
  ): Promise<PublishableQuestionSnapshot[]> {
    const questionIds = [...new Set(input.questionIds)]
    if (questionIds.length !== input.questionIds.length) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
        fieldErrors: { questionIds: ['Selected questions must be unique.'] },
      })
    }
    if (questionIds.length === 0) return []

    // Stable lock order prevents competing publications from taking these row locks in opposite orders.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM questions
      WHERE id IN (${Prisma.join(questionIds.map((id) => Prisma.sql`${id}::uuid`))})
        AND organization_id = ${input.organizationId}::uuid
        AND owner_id = ${input.ownerId}::uuid
      ORDER BY id FOR SHARE
    `
    if (locked.length !== questionIds.length) throw questionNotFound()

    const rows = await tx.question.findMany({
      where: { id: { in: questionIds }, organizationId: input.organizationId, ownerId: input.ownerId },
      select: questionResponseSelect,
    })
    if (rows.length !== questionIds.length) throw questionNotFound()
    if (rows.some((row) => row.archivedAt !== null)) throw archivedQuestionSelectionConflict()

    const byId = new Map(rows.map((row) => [row.id, row]))
    return questionIds.map((questionId) => {
      const row = byId.get(questionId)!
      const input = {
        type: row.type, text: row.text, options: row.options,
        correctOptionIds: row.correctOptionIds, partialCredit: row.partialCredit,
        referenceAnswer: row.referenceAnswer, gradingNotes: row.gradingNotes,
        points: row.points.toNumber(), tags: row.tags, difficulty: row.difficulty,
        imageFileId: row.imageFileId,
      }
      try {
        assertValidQuestionInput(input)
      } catch (error) {
        if (!(error instanceof AppError) || error.getStatus() !== HttpStatus.UNPROCESSABLE_ENTITY) throw error
        throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
          fieldErrors: { questionIds: ['A selected question has invalid content.'] },
        })
      }
      return {
        questionId,
        frozen: {
          type: input.type,
          text: input.text,
          options: input.options.map(({ id, text }) => ({ id, text })),
          correctOptionIds: [...input.correctOptionIds],
          partialCredit: input.partialCredit,
          referenceAnswer: input.referenceAnswer,
          gradingNotes: input.gradingNotes,
          points: input.points,
        },
        imageFileId: input.imageFileId,
      }
    })
  }

  /** G4. The caller holds the parent Exam lock. Archived bank rows retain their grading history. */
  async updateAnswerKey(
    tx: Prisma.TransactionClient, questionId: string, key: AnswerKeyCorrection, reason: string, actorId: string,
  ): Promise<void> {
    const question = await tx.question.findFirst({ where: { id: questionId, ownerId: actorId }, select: questionResponseSelect })
    if (!question) throw questionNotFound()
    await this.organizations.assertPublicationAccess(tx, question.organizationId, actorId)
    const trimmedReason = typeof reason === 'string' ? reason.trim() : ''
    if (trimmedReason.length < 3 || trimmedReason.length > 1000 || trimmedReason.includes('\0')) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
        fieldErrors: { reason: ['Enter a correction reason between 3 and 1000 characters without NUL.'] },
      })
    }

    const correction = validateAnswerKeyCorrection(toQuestionInput(question), key)
    const { count } = await tx.question.updateMany({
      where: { id: questionId, ownerId: actorId, updatedAt: question.updatedAt },
      data: { ...correction, updatedAt: nextUpdatedAt(question.updatedAt) },
    })
    if (count !== 1) throw questionChangedConflict()
    await this.audit.record(tx, {
      actorId, action: 'question.updated', targetType: 'question', targetId: questionId,
      organizationId: question.organizationId,
      details: { changedFields: Object.keys(correction), reason: trimmedReason },
    })
  }

  /** Edit an owned, active question using a compare-and-set on its last observed update time. */
  async updateOwned(
    questionId: string,
    ownerId: string,
    patch: UpdateQuestionDto,
  ): Promise<QuestionResponse> {
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, ownerId },
      select: questionResponseSelect,
    })
    if (!question) throw questionNotFound()

    const membership = await this.organizations.getMembership(question.organizationId, ownerId)
    if (!membership) throw questionNotFound()

    await this.organizations.requireWritable(question.organizationId)
    if (question.archivedAt !== null) throw archivedQuestionConflict()

    const current = toQuestionInput(question)
    const updated = mergeQuestionPatch(current, patch)
    const changedFields = changedQuestionFields(current, updated, patch)
    if (changedFields.length === 0) return toQuestionResponse(question)

    if (updated.imageFileId !== current.imageFileId && updated.imageFileId !== null) {
      await this.files.assertUsable(updated.imageFileId, ownerId, 'question_image')
    }

    const updatedAt = nextUpdatedAt(question.updatedAt)
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.question.updateMany({
        where: {
          id: questionId,
          ownerId,
          updatedAt: question.updatedAt,
          archivedAt: null,
        },
        data: questionUpdateData(updated, updatedAt),
      })
      if (result.count === 0) throw questionChangedConflict()

      const saved = await tx.question.findFirst({
        where: { id: questionId, ownerId },
        select: questionResponseSelect,
      })
      if (!saved) throw questionChangedConflict()

      await this.audit.record(tx, {
        actorId: ownerId,
        action: 'question.updated',
        targetType: 'question',
        targetId: questionId,
        organizationId: question.organizationId,
        details: { changedFields },
      })

      return toQuestionResponse(saved)
    })
  }

  /** Hard-delete an unused owned question, or archive it when protected history references it. */
  async removeOwned(questionId: string, ownerId: string): Promise<void> {
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, ownerId },
      select: { organizationId: true, archivedAt: true, updatedAt: true },
    })
    if (!question) throw questionNotFound()

    const membership = await this.organizations.getMembership(question.organizationId, ownerId)
    if (!membership) throw questionNotFound()

    await this.organizations.requireWritable(question.organizationId)
    if (question.archivedAt !== null) return

    try {
      await this.prisma.$transaction(async (tx) => {
        let result: Prisma.BatchPayload
        try {
          result = await tx.question.deleteMany({
            where: {
              id: questionId,
              ownerId,
              updatedAt: question.updatedAt,
              archivedAt: null,
            },
          })
        } catch (error) {
          // This catch deliberately surrounds only the Question deletion. A failed audit must not
          // be mistaken for a historical reference and retried as an archive.
          if (isQuestionReferenceDeleteViolation(error)) throw new QuestionReferenceDeleteBlocked()
          throw error
        }
        if (result.count === 0) throw questionChangedConflict()

        await this.audit.record(tx, {
          actorId: ownerId,
          action: 'question.deleted',
          targetType: 'question',
          targetId: questionId,
          organizationId: question.organizationId,
        })
      })
      return
    } catch (error) {
      if (!(error instanceof QuestionReferenceDeleteBlocked)) throw error
    }

    const archivedAt = nextUpdatedAt(question.updatedAt)
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.question.updateMany({
        where: {
          id: questionId,
          ownerId,
          updatedAt: question.updatedAt,
          archivedAt: null,
        },
        data: { archivedAt, updatedAt: archivedAt },
      })
      if (result.count === 0) throw questionChangedConflict()

      await this.audit.record(tx, {
        actorId: ownerId,
        action: 'question.archived',
        targetType: 'question',
        targetId: questionId,
        organizationId: question.organizationId,
      })
    })
  }

  /** Persist a validated manual question owned by the authenticated organization member. */
  async create(organizationId: string, ownerId: string, input: QuestionInput): Promise<QuestionResponse> {
    const membership = await this.organizations.getMembership(organizationId, ownerId)
    if (!membership) throw organizationNotFound()
    if (!QUESTION_WRITER_ROLES.includes(membership.role)) throw forbidden()

    await this.organizations.requireWritable(organizationId)

    if (input.imageFileId !== null) {
      await this.files.assertUsable(input.imageFileId, ownerId, 'question_image')
    }

    return this.prisma.$transaction(async (tx) => {
      const question = await tx.question.create({
        data: {
          organizationId,
          ownerId,
          type: input.type,
          text: input.text,
          options: input.options.map(({ id, text }) => ({ id, text })),
          correctOptionIds: input.correctOptionIds,
          partialCredit: input.partialCredit,
          referenceAnswer: input.referenceAnswer,
          gradingNotes: input.gradingNotes,
          points: input.points,
          tags: input.tags,
          difficulty: input.difficulty,
          imageFileId: input.imageFileId,
        },
        select: questionResponseSelect,
      })

      await this.audit.record(tx, {
        actorId: ownerId,
        action: 'question.created',
        targetType: 'question',
        targetId: question.id,
        organizationId,
        details: { type: input.type },
      })

      return toQuestionResponse(question)
    })
  }
}

function organizationNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Organization not found.')
}

function questionNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Question not found.')
}

function archivedQuestionConflict(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Archived questions cannot be changed.')
}

function archivedQuestionSelectionConflict(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Archived questions cannot be selected.')
}

function questionChangedConflict(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This question changed. Reload it and try again.')
}

function forbidden(): AppError {
  return new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', "You don't have permission to access this resource.")
}

function questionUpdateData(input: QuestionInput, updatedAt: Date): Prisma.QuestionUncheckedUpdateManyInput {
  return {
    type: input.type,
    text: input.text,
    options: input.options.map(({ id, text }) => ({ id, text })),
    correctOptionIds: input.correctOptionIds,
    partialCredit: input.partialCredit,
    referenceAnswer: input.referenceAnswer,
    gradingNotes: input.gradingNotes,
    points: input.points,
    tags: input.tags,
    difficulty: input.difficulty,
    imageFileId: input.imageFileId,
    updatedAt,
  }
}

function nextUpdatedAt(current: Date): Date {
  return new Date(Math.max(Date.now(), current.getTime() + 1))
}

/**
 * PostgreSQL's adapter exposes a named constraint when it can. Prisma may instead provide only
 * generic P2003 metadata, so this classifier is intentionally valid only inside Question.deleteMany.
 */
function isQuestionReferenceDeleteViolation(error: unknown): boolean {
  if (!isForeignKeyViolation(error)) return false

  const meta = (error as { meta?: Record<string, unknown> }).meta
  const namedConstraints = constraintMetadata(meta).filter((value) => value.includes('_fkey'))
  return namedConstraints.length === 0
    || namedConstraints.some((constraint) => QUESTION_REFERENCE_CONSTRAINTS.has(constraint))
}

function constraintMetadata(meta: Record<string, unknown> | undefined): string[] {
  if (!meta) return []
  const values = [meta.constraint, meta.field_name, meta.constraint_name, meta.target]
  return values.flatMap((value) => {
    if (typeof value === 'string') return [value]
    if (typeof value !== 'object' || value === null) return []
    const constraint = value as Record<string, unknown>
    return [constraint.index, constraint.name].filter((entry): entry is string => typeof entry === 'string')
  })
}

function changedQuestionFields(
  current: QuestionInput,
  updated: QuestionInput,
  patch: UpdateQuestionDto,
): string[] {
  const currentFields = current as unknown as Record<string, unknown>
  const updatedFields = updated as unknown as Record<string, unknown>
  return QUESTION_PATCH_FIELDS.filter((field) => (
    patch[field] !== undefined && !questionValuesEqual(currentFields[field], updatedFields[field])
  ))
}

function questionValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => questionValuesEqual(value, right[index]))
  }
  if (typeof left === 'object' && left !== null && typeof right === 'object' && right !== null) {
    const leftFields = left as Record<string, unknown>
    const rightFields = right as Record<string, unknown>
    const keys = Object.keys(leftFields)
    return keys.length === Object.keys(rightFields).length
      && keys.every((key) => Object.hasOwn(rightFields, key) && questionValuesEqual(leftFields[key], rightFields[key]))
  }
  return false
}
