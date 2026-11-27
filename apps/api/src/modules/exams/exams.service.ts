// Owner: Member 2
import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import type { CreateDraftExamRequest, CreateDraftExamResponse, ExamStatus, ExamType } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'
import { AuthContext } from '../access-control/auth-context'

export interface ExamAccessInfo {
  id: string
  organizationId: string
  ownerId: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: Date | null
  windowEndsAt: Date | null
  durationMinutes: number | null
  lateJoinMinutes: number | null
}

export interface ExamSummary {
  id: string
  title: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: Date | null
  windowEndsAt: Date | null
}

export interface ExamJoinInfo extends ExamAccessInfo {
  title: string
}

/**
 * Started by Member 1 with the one method the organizations module needs (decisions O3, O4), using
 * the signature agreed in docs/architecture.md. Member 2 owns this service and extends it.
 */
@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Insert a draft for an authorized teacher using the caller's transaction. */
  async createDraft(
    tx: Prisma.TransactionClient,
    organizationId: string,
    ownerId: string,
    input: CreateDraftExamRequest,
  ): Promise<CreateDraftExamResponse> {
    const exam = await tx.exam.create({
      data: {
        organizationId,
        ownerId,
        title: input.title,
        status: 'draft',
        ...(input.description !== undefined && { description: input.description }),
        ...(input.group !== undefined && { group: input.group }),
        ...(input.type !== undefined && { type: input.type }),
      },
      select: {
        id: true,
        organizationId: true,
        title: true,
        description: true,
        group: true,
        type: true,
        status: true,
        updatedAt: true,
      },
    })
    if (exam.status !== 'draft') throw new Error('Expected a newly created draft exam.')

    return { ...exam, status: exam.status, updatedAt: exam.updatedAt.toISOString() }
  }

  /** Number of exams that are Published, Open, Closed or In review: they block removing their owner or deleting the organization. */
  async countActive(filter: { organizationId: string; ownerId?: string }): Promise<number> {
    return this.prisma.exam.count({
      where: {
        organizationId: filter.organizationId,
        ...(filter.ownerId && { ownerId: filter.ownerId }),
        status: { in: ['published', 'open', 'closed', 'in_review'] },
      },
    })
  }




   // added By Delyassss
  async getAccessInfo(examId: string): Promise<ExamAccessInfo | null> {
    return await this.prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        organizationId: true,
        ownerId: true,
        status: true,
        type: true,
        code: true,
        windowStartsAt: true,
        windowEndsAt: true,
        durationMinutes: true,
        lateJoinMinutes: true,
      },
    })
  }

  async getSummary(examId: string): Promise<ExamSummary | null> {
    return this.prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        title: true,
        status: true,
        type: true,
        code: true,
        windowStartsAt: true,
        windowEndsAt: true,
      },
    })
  }

  async getByCode(code: string): Promise<ExamJoinInfo | null> {
    return this.prisma.exam.findUnique({
      where: { code },
      select: {
        id: true,
        organizationId: true,
        ownerId: true,
        title: true,
        status: true,
        type: true,
        code: true,
        windowStartsAt: true,
        windowEndsAt: true,
        durationMinutes: true,
        lateJoinMinutes: true,
      },
    })
  }

  async findExamforPolicy(examId : string , auth : AuthContext)
  {
     const data  =  await this.prisma.exam.findUnique({
				where : { id : examId},
				select : {
					id : true ,
					title : true,
					integrityPolicy : true ,
					ownerId : true ,
					attempts : {
						where : { studentId : auth.userId}
					},
					invitations : {where : { userId : auth.userId}},
          status : true

				}
			})
      if (!data)
          return null
      return data
  }
}
