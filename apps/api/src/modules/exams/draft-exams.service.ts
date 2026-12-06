import { HttpStatus, Injectable } from '@nestjs/common'
import type {
  CreateDraftExamRequest,
  CreateDraftExamResponse,
  PatchDraftExamRequest,
  PatchDraftExamResponse,
  PublishedExamOverviewResponse,
  PublishedExamQuestionSummary,
  QuestionType,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { InvitationsService } from '../invitations/invitations.service'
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
    private readonly invitations: InvitationsService,
    private readonly sessions: ExamSessionsService,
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
        details: { title: exam.title, type: exam.type , targetName : exam.title },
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
    const counts = await this.countParticipants(examId)
    return toPublishedOverview(exam, counts, this.links)
  }

  private async countParticipants(examId: string): Promise<ParticipantCounts> {
    const invited = await this.invitations.countEligible([examId])
    const submitted = await this.sessions.countSubmitted([examId])
    return { invited: invited.get(examId) ?? 0, submitted: submitted.get(examId) ?? 0 }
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
        details: { changedFields , targetName : current.title },
      })
      return response
    })
  }
}

type PublishedOverviewRow = NonNullable<Awaited<ReturnType<ExamsService['findOwnedOverview']>>>

interface ParticipantCounts {
  invited: number
  submitted: number
}

const QUESTION_TYPES: readonly QuestionType[] = ['qcm_single', 'qcm_multiple', 'short']

function toPublishedOverview(
  exam: PublishedOverviewRow,
  counts: ParticipantCounts,
  links: AppLinksService,
): PublishedExamOverviewResponse {
  if (exam.status === 'draft' || !exam.code || !exam.publishedAt) throw incompletePublication()
  const questions = exam.examQuestions.map(toQuestionSummary)
  return {
    id: exam.id,
    organizationId: exam.organizationId,
    title: exam.title,
    description: exam.description,
    group: exam.group,
    type: exam.type,
    status: exam.status,
    updatedAt: exam.updatedAt.toISOString(),
    windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
    windowEndsAt: exam.windowEndsAt?.toISOString() ?? null,
    durationMinutes: exam.durationMinutes,
    lateJoinMinutes: exam.lateJoinMinutes,
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    drawCount: exam.drawCount,
    resultsVisibility: exam.resultsVisibility,
    code: exam.code,
    url: links.url(`/exam/${encodeURIComponent(exam.code)}`),
    publishedAt: exam.publishedAt.toISOString(),
    questionCount: questions.length,
    questions,
    totalPoints: sumPoints(questions),
    invitedCount: counts.invited,
    submittedCount: counts.submitted,
  }
}

/** Only the type, text and points of the frozen copy: options and answers stay on the server. */
function toQuestionSummary(row: { position: number; frozen: Prisma.JsonValue }): PublishedExamQuestionSummary {
  const frozen = row.frozen
  if (!isJsonObject(frozen)) throw incompletePublication()
  const { type, text, points } = frozen
  if (!isQuestionType(type)) throw incompletePublication()
  if (typeof text !== 'string' || typeof points !== 'number') throw incompletePublication()
  return { position: row.position, type, text, points }
}

function isQuestionType(value: Prisma.JsonValue | undefined): value is QuestionType {
  return QUESTION_TYPES.some((type) => type === value)
}

function isJsonObject(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Points have two decimals (Decimal(6,2)): round away the floating-point noise of the sum.
function sumPoints(questions: readonly PublishedExamQuestionSummary[]): number {
  const total = questions.reduce((sum, question) => sum + question.points, 0)
  return Math.round(total * 100) / 100
}

function incompletePublication(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Published exam data is incomplete.')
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
