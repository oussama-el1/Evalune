// Owner: Member 2
import { HttpStatus, Injectable } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { escapeLike } from '../../common/search/escape-like'
import { PrismaService } from '../../prisma/prisma.service'
import type { CreateDraftExamRequest, CreateDraftExamResponse, ExamStatus, ExamType } from '@evalune/contracts'
import { Prisma } from '../../generated/prisma/client'
import { AuthContext } from '../access-control/auth-context'
import { AuditService } from '../access-control/audit.service'
import { validateAnswerKeyCorrection, validateQuestionContent, type AnswerKeyCorrection } from '../questions/question-validation'
import type { DraftSettings } from './draft-exam-settings'
import {
  EXAM_REPORT_SELECT,
  examReportOrder,
  examReportWhere,
  type ExamReportFilter,
  type ExamReportInfo,
  type TimeRange,
} from './exam-reports'

export const GRADABLE_EXAM_STATUSES: readonly ExamStatus[] = ['open', 'closed', 'in_review']

export function assertGradableExam(status: ExamStatus): void {
  if (!GRADABLE_EXAM_STATUSES.includes(status)) {
    throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Scores can change only while the exam is Open, Closed or In review.')
  }
}


const draftSettingsSelect = {
  id: true,
  organizationId: true,
  status: true,
  archivedAt: true,
  updatedAt: true,
  title: true,
  description: true,
  group: true,
  type: true,
  windowStartsAt: true,
  windowEndsAt: true,
  durationMinutes: true,
  lateJoinMinutes: true,
  shuffleQuestions: true,
  shuffleOptions: true,
  drawCount: true,
  resultsVisibility: true,
} satisfies Prisma.ExamSelect

type DraftSettingsRow = Prisma.ExamGetPayload<{ select: typeof draftSettingsSelect }>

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
  organizationId: string
  title: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: Date | null
  windowEndsAt: Date | null
}

const EXAM_SUMMARY_SELECT = {
  id: true,
  organizationId: true,
  title: true,
  status: true,
  type: true,
  code: true,
  windowStartsAt: true,
  windowEndsAt: true,
} as const

/** Admin query inputs are validated by AccessControl's HTTP DTO before reaching this service. */
export interface AdminExamListQuery {
  page: number
  pageSize: number
  q?: string
  /** User ids whose names match q, supplied by the Users module. Required when q is present. */
  matchingOwnerIds?: readonly string[]
  status?: ExamStatus
  type?: ExamType
}

export interface ExamJoinInfo extends ExamAccessInfo {
  title: string
}

export interface SessionExamInfo extends ExamJoinInfo {
  archivedAt: Date | null
  shuffleQuestions: boolean
  shuffleOptions: boolean
  drawCount: number | null
}

const sessionExamSelect = {
  id: true, organizationId: true, ownerId: true, title: true, status: true, type: true,
  code: true, windowStartsAt: true, windowEndsAt: true, durationMinutes: true,
  lateJoinMinutes: true, archivedAt: true, shuffleQuestions: true, shuffleOptions: true, drawCount: true,
} satisfies Prisma.ExamSelect

/** Exam visibility for owner-only integrity review, including historical exams. */
export function ownedIntegrityExamWhere(teacherId: string): Prisma.ExamWhereInput {
  return {
    ownerId: teacherId,
    organization: { deletedAt: null, memberships: { some: { userId: teacherId } } },
  }
}

/** SQL scope for integrity summaries ordered by a derived alert count. */
export function ownedIntegrityExamIdsSql(teacherId: string) {
  return Prisma.sql`
    SELECT exam.id FROM exams exam
    JOIN organizations org ON org.id = exam.organization_id
    JOIN memberships member ON member.organization_id = org.id AND member.user_id = ${teacherId}::uuid
    WHERE exam.owner_id = ${teacherId}::uuid AND org.deleted_at IS NULL
  `
}

/** A published exam as a student's dashboard shows it (US-21). */
export interface StudentExamRow {
  id: string
  organizationId: string
  ownerId: string
  title: string
  type: ExamType
  archivedAt: Date | null
  status: Exclude<ExamStatus, 'draft'>
  windowStartsAt: Date
  windowEndsAt: Date
  durationMinutes: number
  questionCount: number
  cancelReason: string | null
}

const studentExamSelect = {
  id: true,
  organizationId: true,
  ownerId: true,
  title: true,
  type: true,
  status: true,
  archivedAt: true,
  windowStartsAt: true,
  windowEndsAt: true,
  durationMinutes: true,
  drawCount: true,
  cancelReason: true,
  _count: { select: { examQuestions: true } },
} satisfies Prisma.ExamSelect

type StudentExamSelected = Prisma.ExamGetPayload<{ select: typeof studentExamSelect }>

/**
 * Started by Member 1 with the one method the organizations module needs (decisions O3, O4), using
 * the signature agreed in docs/architecture.md. Member 2 owns this service and extends it.
 */
@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  countAdminOpen(): Promise<number> {
    return this.prisma.exam.count({ where: { status: 'open' } })
  }

  /** Stable admin page; AccessControl resolves owner names through UsersService. */
  async listAdminExams(query: AdminExamListQuery) {
    const skip = (query.page - 1) * query.pageSize
    if (!Number.isSafeInteger(skip) || skip > 2147483647 || !Number.isInteger(query.page) || query.page < 1
      || !Number.isInteger(query.pageSize) || query.pageSize < 1 || query.pageSize > 100) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid Exam page.')
    }
    const search = query.q?.trim()
    if (search && query.matchingOwnerIds === undefined) {
      throw new Error('Admin Exam search requires owner-name matches from UsersService.')
    }
    const where: Prisma.ExamWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.type && { type: query.type }),
      ...(search && { OR: [
        { title: { contains: escapeLike(search), mode: 'insensitive' } },
        { ownerId: { in: [...(query.matchingOwnerIds ?? [])] } },
      ] }),
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.exam.findMany({
        where, skip, take: query.pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, title: true, ownerId: true, type: true, status: true, createdAt: true,
        },
      }),
      this.prisma.exam.count({ where }),
    ], { isolationLevel: 'RepeatableRead' })
    return {
      items: rows.map((row) => ({ id: row.id, title: row.title, ownerId: row.ownerId,
        type: row.type, status: row.status, createdAt: row.createdAt.toISOString() })),
      meta: { page: query.page, pageSize: query.pageSize, total,
        pageCount: Math.max(1, Math.ceil(total / query.pageSize)) },
    }
  }

  /** M2-owned exam-to-organization mapping for the grouped live Attempt count. */
  async organizationIdsForExams(examIds: readonly string[]): Promise<Map<string, string>> {
    if (examIds.length === 0) return new Map()
    const rows = await this.prisma.exam.findMany({
      where: { id: { in: [...examIds] } }, select: { id: true, organizationId: true },
    })
    return new Map(rows.map(({ id, organizationId }) => [id, organizationId]))
  }

  /** Exam labels for an already-scoped administrative page. */
  async adminExamLabels(examIds: readonly string[]) {
    if (examIds.length === 0) return new Map<string, { title: string; organizationId: string }>()
    const rows = await this.prisma.exam.findMany({
      where: { id: { in: [...examIds] } }, select: { id: true, title: true, organizationId: true },
    })
    return new Map(rows.map(({ id, title, organizationId }) => [id, { title, organizationId }]))
  }

  /** Resolve the organization of a parent Exam within the caller's transaction. */
  async sessionOrganizationId(tx: Prisma.TransactionClient, examId: string): Promise<string | null> {
    const row = await tx.exam.findUnique({ where: { id: examId }, select: { organizationId: true } })
    return row?.organizationId ?? null
  }

  /** Lock the Exam row in the caller's transaction; returns its organization, or null when it is missing. */
  async lockForAttempt(tx: Prisma.TransactionClient, examId: string): Promise<string | null> {
    const [exam] = await tx.$queryRaw<{ organization_id: string }[]>`
      SELECT organization_id FROM exams WHERE id = ${examId}::uuid FOR UPDATE
    `
    return exam?.organization_id ?? null
  }

  /** L2: caller holds the Exam lock and has checked grading readiness. */
  async markInReview(tx: Prisma.TransactionClient, examId: string): Promise<void> {
    const [exam] = await tx.exam.updateManyAndReturn({
      where: { id: examId, status: 'closed', archivedAt: null },
      data: { status: 'in_review' },
      select: { organizationId: true },
    })
    if (exam) await this.audit.record(tx, {
      action: 'exam.in_review', targetType: 'exam', targetId: examId, organizationId: exam.organizationId,
    })
  }

  /** L2, US-38: In review → Results published, inside Grading's publishing transaction. */
  async markResultsPublished(tx: Prisma.TransactionClient, examId: string): Promise<void> {
    const { count } = await tx.exam.updateMany({
      where: { id: examId, status: 'in_review' },
      data: { status: 'results_published', resultsPublishedAt: new Date() },
    })
    if (count === 0) throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Only an exam in review can publish its results.')
  }

  /** Parent Exam lock precedes invitation and Attempt locks in the session protocol. */
  async lockForSession(tx: Prisma.TransactionClient, examId: string): Promise<SessionExamInfo | null> {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM exams WHERE id = ${examId}::uuid FOR UPDATE
    `
    if (!locked) return null
    return tx.exam.findUnique({ where: { id: examId }, select: sessionExamSelect })
  }

  /** Caller holds the parent Exam lock and has finished any active Attempts. */
  async closeSession(tx: Prisma.TransactionClient, examId: string, now: Date, actorId: string | null) {
    const exam = await tx.exam.update({
      where: { id: examId, status: 'open' },
      data: { status: 'closed', closedAt: now }, select: sessionExamSelect,
    })
    await this.audit.record(tx, {
      action: 'exam.closed', actorId, targetType: 'exam', targetId: examId, organizationId: exam.organizationId,
    })
    return exam
  }

  findOwnedSession(examId: string, ownerId: string): Promise<SessionExamInfo | null> {
    return this.prisma.exam.findFirst({ where: { id: examId, ownerId }, select: sessionExamSelect })
  }

  readIntegrityExamHeaders(tx: Prisma.TransactionClient, teacherId: string, examIds: string[]) {
    return tx.exam.findMany({
      where: { ...ownedIntegrityExamWhere(teacherId), id: { in: examIds } },
      select: {
        id: true, title: true, organizationId: true, status: true, type: true,
        code: true, windowStartsAt: true, windowEndsAt: true,
      },
    })
  }

  /** Frozen Exam-owned selection; the caller must never serialize `frozen` to students. */
  frozenSelection(tx: Prisma.TransactionClient, examId: string) {
    return tx.examQuestion.findMany({
      where: { examId }, orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { id: true, questionId: true, position: true, frozen: true, frozenAt: true, imageFileId: true },
    })
  }

  /** Check the association before the caller validates or changes the bank Question. */
  async assertQuestionAssociation(tx: Prisma.TransactionClient, examId: string, questionId: string): Promise<void> {
    const row = await tx.examQuestion.findUnique({
      where: { examId_questionId: { examId, questionId } }, select: { id: true },
    })
    if (!row) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Question not found in this exam.')
  }

  /** G4. Callers take the parent Exam lock first, before organization and Question writes. */
  async updateFrozenAnswerKey(
    tx: Prisma.TransactionClient, examId: string, questionId: string, key: AnswerKeyCorrection,
  ): Promise<void> {
    const exam = await tx.exam.findUnique({ where: { id: examId }, select: { status: true } })
    if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
    assertGradableExam(exam.status)

    const where = { examId_questionId: { examId, questionId } }
    const row = await tx.examQuestion.findUnique({ where, select: { frozen: true, frozenAt: true } })
    if (!row) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Question not found in this exam.')
    const frozen = row.frozen
    if (!row.frozenAt || !frozen || typeof frozen !== 'object' || Array.isArray(frozen)) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam question has no valid frozen snapshot.')
    }
    const { type, text, options, correctOptionIds, partialCredit, points, referenceAnswer, gradingNotes } = frozen
    const content = { type, text, options, correctOptionIds, partialCredit, points, referenceAnswer, gradingNotes }
    if (Object.keys(validateQuestionContent(content)).length > 0) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam question has no valid frozen snapshot.')
    }
    const correction = validateAnswerKeyCorrection(content, key)
    const currentIds = Array.isArray(correctOptionIds) ? correctOptionIds : []
    const correctedIds = correction.correctOptionIds
    const unchanged = correctedIds
      ? correctedIds.length === currentIds.length && currentIds.every(
        (id) => typeof id === 'string' && correctedIds.includes(id),
      )
      : correction.referenceAnswer === referenceAnswer
    if (unchanged) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
        fieldErrors: { [correction.correctOptionIds ? 'correctOptionIds' : 'referenceAnswer']: ['This is already the answer key.'] },
      })
    }
    await tx.examQuestion.update({ where, data: { frozen: { ...frozen, ...correction } } })
  }

  /** The caller verifies organization access and supplies Question IDs validated for this owner and organization. */
  async appendQuestions(tx: Prisma.TransactionClient, examId: string, ownerId: string, questionIds: readonly string[]): Promise<void> {
    const exam = await tx.exam.findFirst({
      where: { id: examId, ownerId },
      select: { ownerId: true, organizationId: true, status: true, archivedAt: true, updatedAt: true },
    })
    if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
    if (exam.status !== 'draft' || exam.archivedAt !== null) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Only an active draft exam can change questions.')
    }
    if (questionIds.length === 0) return
    if (new Set(questionIds).size !== questionIds.length) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Questions must be unique in an exam.')
    }

    const claim = await tx.exam.updateMany({
      where: {
        id: examId, ownerId, organizationId: exam.organizationId,
        status: 'draft', archivedAt: null, updatedAt: exam.updatedAt,
      },
      data: { updatedAt: new Date(Math.max(Date.now(), exam.updatedAt.getTime() + 1)) },
    })
    if (claim.count !== 1) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This exam changed. Reload it and try again.')
    }

    const existing = await tx.examQuestion.findMany({
      where: { examId }, select: { questionId: true, position: true },
    })
    const used = new Set(existing.map(({ questionId }) => questionId))
    if (questionIds.some((id) => used.has(id))) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Questions must be unique in an exam.')
    }
    const start = existing.reduce((max, row) => Math.max(max, row.position), -1) + 1
    await tx.examQuestion.createMany({
      data: questionIds.map((questionId, index) => ({ examId, questionId, position: start + index })),
    })
    await this.audit.record(tx, {
      actorId: ownerId, action: 'exam.questions_appended', targetType: 'exam', targetId: examId,
      organizationId: exam.organizationId, details: { addedQuestionCount: questionIds.length },
    })
  }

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

  findOwnedDraftSettings(examId: string, ownerId: string, tx?: Prisma.TransactionClient): Promise<DraftSettingsRow | null> {
    return (tx ?? this.prisma).exam.findFirst({
      where: { id: examId, ownerId },
      select: draftSettingsSelect,
    })
  }

  /** Owner-only overview projection; the association count does not expose answer content. */
  findOwnedOverview(examId: string, ownerId: string) {
    return this.prisma.exam.findFirst({
      where: { id: examId, ownerId, archivedAt: null },
      select: {
        ...draftSettingsSelect,
        code: true,
        publishedAt: true,
        examQuestions: { orderBy: { position: 'asc' }, select: { position: true, frozen: true } },
      },
    })
  }

  async updateDraftSettings(
    tx: Prisma.TransactionClient,
    observed: Pick<DraftSettingsRow, 'id' | 'organizationId' | 'updatedAt'>,
    ownerId: string,
    changes: Partial<DraftSettings>,
  ): Promise<DraftSettingsRow | null> {
    const { count } = await tx.exam.updateMany({
      where: {
        id: observed.id,
        ownerId,
        organizationId: observed.organizationId,
        status: 'draft',
        archivedAt: null,
        updatedAt: observed.updatedAt,
      },
      data: { ...changes, updatedAt: new Date(Math.max(Date.now(), observed.updatedAt.getTime() + 1)) },
    })
    return count === 1 ? this.findOwnedDraftSettings(observed.id, ownerId, tx) : null
  }

  /** Serialize an eligible Location edit with other writers of the parent Exam. */
  async claimOnSiteDraftLocationUpdate(
    tx: Prisma.TransactionClient,
    examId: string,
    ownerId: string,
    organizationId: string,
  ): Promise<void> {
    const scope = { id: examId, ownerId, organizationId }
    const exam = await tx.exam.findFirst({
      where: scope,
      select: { status: true, archivedAt: true, type: true, updatedAt: true },
    })
    if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
    if (exam.status !== 'draft' || exam.type !== 'on_site' || exam.archivedAt !== null) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Only an active on-site draft can change location settings.')
    }

    const { count } = await tx.exam.updateMany({
      where: { ...scope, status: 'draft', type: 'on_site', archivedAt: null, updatedAt: exam.updatedAt },
      data: { updatedAt: new Date(Math.max(Date.now(), exam.updatedAt.getTime() + 1)) },
    })
    if (count !== 1) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This exam changed. Reload it and try again.')
    }
  }

  /** Number of exams that are Published, Open, Closed or In review: they block removing their owner or deleting the organization. */
  async countActive(filter: { organizationId: string; ownerId?: string }, tx?: Prisma.TransactionClient): Promise<number> {
    return (tx ?? this.prisma).exam.count({
      where: {
        organizationId: filter.organizationId,
        ...(filter.ownerId && { ownerId: filter.ownerId }),
        status: { in: ['published', 'open', 'closed', 'in_review'] },
      },
    })
  }




  async getAccessInfo(examId: string, tx?: Prisma.TransactionClient): Promise<ExamAccessInfo | null> {
    return (tx ?? this.prisma).exam.findUnique({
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
    return this.prisma.exam.findUnique({ where: { id: examId }, select: EXAM_SUMMARY_SELECT })
  }

  /** How many exams this teacher owns in each of these organizations (admin user detail). */
  async countOwnedByOrganization(ownerId: string, organizationIds: readonly string[]): Promise<Map<string, number>> {
    if (organizationIds.length === 0) return new Map()
    const rows = await this.prisma.exam.groupBy({
      by: ['organizationId'],
      where: { ownerId, organizationId: { in: [...organizationIds] } },
      _count: { _all: true },
    })
    return new Map(rows.map((row) => [row.organizationId, row._count._all]))
  }

  /** Report header of one exam (results, statistics, student results); null when it does not exist. */
  async getReportInfo(examId: string, tx?: Prisma.TransactionClient): Promise<ExamReportInfo | null> {
    return (tx ?? this.prisma).exam.findUnique({ where: { id: examId }, select: EXAM_REPORT_SELECT })
  }

  async getReportInfos(examIds: readonly string[]): Promise<Map<string, ExamReportInfo>> {
    if (examIds.length === 0) return new Map()
    const rows = await this.prisma.exam.findMany({ where: { id: { in: [...examIds] } }, select: EXAM_REPORT_SELECT })
    return new Map(rows.map((row) => [row.id, row]))
  }

  /** An owner's exams for statistics: the analytics index and the trend line. */
  async listForReports(filter: ExamReportFilter): Promise<ExamReportInfo[]> {
    if (filter.statuses.length === 0 || filter.organizationIds?.length === 0) return []
    return this.prisma.exam.findMany({
      where: examReportWhere(filter),
      orderBy: examReportOrder(filter.order),
      select: EXAM_REPORT_SELECT,
    })
  }

  /** Platform statistics: exams created in the range, with their status and creation time. */
  async listCreatedBetween(range: TimeRange): Promise<{ id: string; status: ExamStatus; createdAt: Date }[]> {
    return this.prisma.exam.findMany({
      where: { createdAt: { gte: range.from, lt: range.until } },
      select: { id: true, status: true, createdAt: true },
    })
  }

  /** The owner's unarchived exams in these statuses and organizations, latest window first (grading index). */
  async listOwnedSummaries(
    ownerId: string,
    organizationIds: readonly string[],
    statuses: readonly ExamStatus[],
  ): Promise<ExamSummary[]> {
    if (organizationIds.length === 0 || statuses.length === 0) return []
    return this.prisma.exam.findMany({
      where: { ownerId, archivedAt: null, organizationId: { in: [...organizationIds] }, status: { in: [...statuses] } },
      orderBy: [{ windowStartsAt: 'desc' }, { createdAt: 'desc' }],
      select: EXAM_SUMMARY_SELECT,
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

  /** The published exams among these ids (never drafts), earliest window first. */
  async listForStudent(examIds: string[]): Promise<StudentExamRow[]> {
    if (examIds.length === 0) return []

    const rows = await this.prisma.exam.findMany({
      where: { id: { in: examIds }, status: { not: 'draft' } },
      select: studentExamSelect,
      orderBy: { windowStartsAt: 'asc' },
    })
    return rows.flatMap((row) => {
      const exam = toStudentExamRow(row)
      return exam ? [exam] : []
    })
  }

  async findExamforPolicy(examId : string , auth : AuthContext)
  {
     const data  =  await this.prisma.exam.findUnique({
				where : { id : examId},
				select : {
					id : true ,
					title : true,
					type : true,
					integrityPolicy : true ,
					ownerId : true ,
					attempts : {
						where : { studentId : auth.userId},
						select : { id: true, status: true }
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

/** Null for a row missing what publishing requires (a window and a duration). */
function toStudentExamRow(row: StudentExamSelected): StudentExamRow | null {
  const { windowStartsAt, windowEndsAt, durationMinutes, status } = row
  if (status === 'draft' || !windowStartsAt || !windowEndsAt || durationMinutes === null) return null

  const selected = row._count.examQuestions
  return {
    id: row.id,
    organizationId: row.organizationId,
    ownerId: row.ownerId,
    title: row.title,
    type: row.type,
    status,
    archivedAt: row.archivedAt,
    windowStartsAt,
    windowEndsAt,
    durationMinutes,
    questionCount: row.drawCount === null ? selected : Math.min(row.drawCount, selected),
    cancelReason: row.cancelReason,
  }
}
