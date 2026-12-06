// Owner: Member 1
import { Injectable } from '@nestjs/common'
import type { ExamJoinLink, UpdateExamJoinLinkRequest } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import type { ExamAccessInfo } from '../exams/exams.service'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { examClosed } from './invitation-errors'
import { canChangeInvitations, examPath, PLACE_HOLDING_STATUSES } from './invitation-rules'

const DEFAULT_SETTINGS: UpdateExamJoinLinkRequest = { enabled: false, requiresApproval: false, capacity: null }

@Injectable()
export class JoinLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly links: AppLinksService,
  ) {}

  async get(exam: ExamAccessInfo): Promise<ExamJoinLink> {
    const saved = await this.prisma.examJoinLink.findUnique({ where: { examId: exam.id } })
    return this.present(exam, saved ?? DEFAULT_SETTINGS)
  }

  async update(exam: ExamAccessInfo, request: UpdateExamJoinLinkRequest): Promise<ExamJoinLink> {
    await this.organizations.requireWritable(exam.organizationId)
    if (!canChangeInvitations(exam, new Date())) throw examClosed()

    const { enabled, requiresApproval, capacity } = request
    const settings = { enabled, requiresApproval, capacity }
    const saved = await this.prisma.examJoinLink.upsert({
      where: { examId: exam.id },
      create: { examId: exam.id, ...settings },
      update: settings,
    })
    return this.present(exam, saved)
  }

  private async present(exam: ExamAccessInfo, settings: UpdateExamJoinLinkRequest): Promise<ExamJoinLink> {
    const code = exam.status === 'draft' ? null : exam.code
    const joinedCount = await this.prisma.examInvitation.count({
      where: { examId: exam.id, source: 'link', status: { in: [...PLACE_HOLDING_STATUSES] } },
    })

    return {
      url: code ? this.links.url(examPath(code)) : null,
      code,
      enabled: settings.enabled,
      requiresApproval: settings.requiresApproval,
      capacity: settings.capacity,
      joinedCount,
    }
  }
}
