import { HttpStatus, Injectable } from '@nestjs/common'
import type { MembershipRole, QuestionInput, QuestionResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { FilesService } from '../files/files.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { questionResponseSelect, toQuestionResponse } from './questions.mapper'

const QUESTION_WRITER_ROLES: readonly MembershipRole[] = ['owner', 'member']

@Injectable()
export class QuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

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

function forbidden(): AppError {
  return new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', "You don't have permission to access this resource.")
}
