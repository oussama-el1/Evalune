import { Injectable } from '@nestjs/common'
import type { CreateDraftExamRequest, CreateDraftExamResponse } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { organizationNotFound } from '../organizations/organization-errors'
import { OrganizationsService } from '../organizations/organizations.service'
import { ExamsService } from './exams.service'

@Injectable()
export class DraftExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly exams: ExamsService,
    private readonly audit: AuditService,
  ) {}

  async create(
    organizationId: string,
    ownerId: string,
    input: CreateDraftExamRequest,
  ): Promise<CreateDraftExamResponse> {
    if (!(await this.organizations.getMembership(organizationId, ownerId))) throw organizationNotFound()
    await this.organizations.requireWritable(organizationId)

    return this.prisma.$transaction(async (tx) => {
      const exam = await this.exams.createDraft(tx, organizationId, ownerId, input)
      await this.audit.record(tx, {
        actorId: ownerId,
        action: 'exam.created',
        targetType: 'exam',
        targetId: exam.id,
        organizationId,
      })
      return exam
    })
  }
}
