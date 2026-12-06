import { HttpStatus, Injectable } from '@nestjs/common'
import type { ExamQuestionSelectionResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { QuestionsService } from '../questions/questions.service'

const examSelectionSelect = {
  organizationId: true,
  status: true,
  archivedAt: true,
  updatedAt: true,
} as const

@Injectable()
export class ExamQuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly questions: QuestionsService,
    private readonly audit: AuditService,
  ) {}

  async getOwned(examId: string, ownerId: string): Promise<ExamQuestionSelectionResponse> {
    const { organizationId, selection } = await this.prisma.$transaction(async (tx) => {
      const exam = await tx.exam.findFirst({
        where: { id: examId, ownerId, status: 'draft', archivedAt: null },
        select: { organizationId: true, updatedAt: true },
      })
      if (!exam) throw examNotFound()

      const associations = await tx.examQuestion.findMany({
        where: { examId },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { questionId: true },
      })
      return {
        organizationId: exam.organizationId,
        selection: selectionResponse(examId, associations.map(({ questionId }) => questionId), exam.updatedAt),
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })

    // Membership uses its own client. Check it after releasing the snapshot connection.
    if (!(await this.organizations.getMembership(organizationId, ownerId))) throw examNotFound()
    return selection
  }

  /** Replace an owned active draft's complete ordered question selection. */
  async replaceOwned(
    examId: string,
    ownerId: string,
    questionIds: readonly string[],
  ): Promise<ExamQuestionSelectionResponse> {
    const observed = await this.prisma.exam.findFirst({
      where: { id: examId, ownerId },
      select: examSelectionSelect,
    })
    if (!observed) throw examNotFound()

    const membership = await this.organizations.getMembership(observed.organizationId, ownerId)
    if (!membership) throw examNotFound()

    await this.organizations.requireWritable(observed.organizationId)
    assertEditableDraft(observed)

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.exam.findFirst({
        where: { id: examId, ownerId },
        select: examSelectionSelect,
      })
      if (!current || current.organizationId !== observed.organizationId) throw examNotFound()
      assertEditableDraft(current)
      if (current.updatedAt.getTime() !== observed.updatedAt.getTime()) throw examChangedConflict()

      // This shares the replacement transaction but is an ordinary read; it does not lock Question rows.
      await this.questions.assertSelectableForExam(tx, {
        questionIds,
        organizationId: current.organizationId,
        ownerId,
      })

      const existing = await tx.examQuestion.findMany({
        where: { examId },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { questionId: true },
      })
      const existingQuestionIds = existing.map(({ questionId }) => questionId)
      if (sameOrderedIds(existingQuestionIds, questionIds)) {
        // Intentionally read-only: under READ COMMITTED this is a point-in-time check, not an Exam lock.
        return selectionResponse(examId, existingQuestionIds, current.updatedAt)
      }

      const updatedAt = nextUpdatedAt(current.updatedAt)
      const claimed = await tx.exam.updateMany({
        where: {
          id: examId,
          ownerId,
          organizationId: current.organizationId,
          status: 'draft',
          archivedAt: null,
          updatedAt: current.updatedAt,
        },
        data: { updatedAt },
      })
      if (claimed.count === 0) throw examChangedConflict()

      await tx.examQuestion.deleteMany({ where: { examId } })
      if (questionIds.length > 0) {
        await tx.examQuestion.createMany({
          data: questionIds.map((questionId, position) => ({ examId, questionId, position })),
        })
      }

      await this.audit.record(tx, {
        actorId: ownerId,
        action: 'exam.questions_replaced',
        targetType: 'exam',
        targetId: examId,
        organizationId: current.organizationId,
        details: {
          previousQuestionCount: existingQuestionIds.length,
          newQuestionCount: questionIds.length,
        },
      })

      return selectionResponse(examId, questionIds, updatedAt)
    })
  }
}

function assertEditableDraft(exam: { status: string; archivedAt: Date | null }): void {
  if (exam.status !== 'draft' || exam.archivedAt !== null) {
    throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Only an active draft exam can change questions.')
  }
}

function examNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
}

function examChangedConflict(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This exam changed. Reload it and try again.')
}

function nextUpdatedAt(current: Date): Date {
  return new Date(Math.max(Date.now(), current.getTime() + 1))
}

function sameOrderedIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

function selectionResponse(
  examId: string,
  questionIds: readonly string[],
  updatedAt: Date,
): ExamQuestionSelectionResponse {
  return { examId, questionIds: [...questionIds], updatedAt: updatedAt.toISOString() }
}
