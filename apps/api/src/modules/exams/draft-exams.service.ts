import { HttpStatus, Injectable } from '@nestjs/common'
import type { CreateDraftExamRequest, CreateDraftExamResponse, PatchDraftExamRequest, PatchDraftExamResponse, PublishedExamOverviewResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { organizationNotFound } from '../organizations/organization-errors'
import { OrganizationsService } from '../organizations/organizations.service'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { buildDraftSettingsUpdate, toPatchDraftExamResponse } from './draft-exam-settings'
import { ExamsService } from './exams.service'

@Injectable()
export class DraftExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly exams: ExamsService,
    private readonly audit: AuditService,
    private readonly links: AppLinksService,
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

  async getOwned(examId: string, ownerId: string): Promise<PatchDraftExamResponse | PublishedExamOverviewResponse> {
    const current = await this.exams.findOwnedDraftSettings(examId, ownerId)
    if (!current || current.archivedAt !== null) throw examNotFound()
    if (!(await this.organizations.getMembership(current.organizationId, ownerId))) throw examNotFound()
    if (current.status === 'draft') return toPatchDraftExamResponse(current)

    const exam = await this.exams.findOwnedOverview(examId, ownerId)
    if (!exam) throw examNotFound()
    if (!exam.code || !exam.publishedAt) throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Published exam data is incomplete.')
    return {
      id: exam.id, organizationId: exam.organizationId, title: exam.title,
      description: exam.description, group: exam.group, type: exam.type, status: exam.status,
      updatedAt: exam.updatedAt.toISOString(), windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
      windowEndsAt: exam.windowEndsAt?.toISOString() ?? null, durationMinutes: exam.durationMinutes,
      lateJoinMinutes: exam.lateJoinMinutes, shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions, drawCount: exam.drawCount,
      resultsVisibility: exam.resultsVisibility, code: exam.code,
      url: this.links.url(`/exam/${encodeURIComponent(exam.code)}`),
      publishedAt: exam.publishedAt.toISOString(), questionCount: exam._count.examQuestions,
    }
  }

  async patchOwned(
    examId: string,
    ownerId: string,
    patch: PatchDraftExamRequest,
  ): Promise<PatchDraftExamResponse> {
    const observed = await this.exams.findOwnedDraftSettings(examId, ownerId)
    if (!observed) throw examNotFound()
    if (!(await this.organizations.getMembership(observed.organizationId, ownerId))) throw examNotFound()
    await this.organizations.requireWritable(observed.organizationId)
    assertEditableDraft(observed)

    return this.prisma.$transaction(async (tx) => {
      const current = await this.exams.findOwnedDraftSettings(examId, ownerId, tx)
      if (!current || current.organizationId !== observed.organizationId) throw examNotFound()
      assertEditableDraft(current)
      if (current.updatedAt.getTime() !== observed.updatedAt.getTime()) throw examChanged()

      const { changes, changedFields } = buildDraftSettingsUpdate(current, patch)
      if (changedFields.length === 0) return toPatchDraftExamResponse(current)

      const saved = await this.exams.updateDraftSettings(tx, current, ownerId, changes)
      if (!saved) throw examChanged()
      const response = toPatchDraftExamResponse(saved)
      await this.audit.record(tx, {
        actorId: ownerId,
        action: 'exam.updated',
        targetType: 'exam',
        targetId: examId,
        organizationId: current.organizationId,
        details: { changedFields },
      })
      return response
    })
  }
}

function examNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
}

function examChanged(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This exam changed. Reload it and try again.')
}

function assertEditableDraft(exam: { status: string; archivedAt: Date | null }): void {
  if (exam.status !== 'draft' || exam.archivedAt !== null) {
    throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Only an active draft exam can be edited.')
  }
}
