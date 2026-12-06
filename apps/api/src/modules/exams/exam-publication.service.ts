import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import type { PublishExamResponse } from '@evalune/contracts'
import { randomBytes } from 'node:crypto'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { FilesService } from '../files/files.service'
import { IntegrityService } from '../integrity/integrity.service'
import { InvitationsService } from '../invitations/invitations.service'
import { LocationService } from '../location/location.service'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { QuestionsService } from '../questions/questions.service'
import { assertExamPublicationReady } from './exam-publication-readiness'

const publicationSelect = {
  id: true, organizationId: true, ownerId: true, status: true, archivedAt: true,
  title: true, type: true, windowStartsAt: true, windowEndsAt: true,
  durationMinutes: true, lateJoinMinutes: true, drawCount: true,
  code: true, publishedAt: true, updatedAt: true,
} satisfies Prisma.ExamSelect

type PublicationExam = Prisma.ExamGetPayload<{ select: typeof publicationSelect }>

@Injectable()
export class ExamPublicationService {
  private readonly logger = new Logger(ExamPublicationService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly questions: QuestionsService,
    private readonly location: LocationService,
    private readonly integrity: IntegrityService,
    private readonly files: FilesService,
    private readonly invitations: InvitationsService,
    private readonly audit: AuditService,
    private readonly links: AppLinksService,
  ) {}

  async publishOwned(examId: string, ownerId: string): Promise<PublishExamResponse> {
    const result = await this.prisma.$transaction(async (tx) => {
      // All draft writers either update this row conditionally or take FOR UPDATE first.
      // READ COMMITTED refreshes the row after waiting for an earlier writer to commit.
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM exams WHERE id = ${examId}::uuid AND owner_id = ${ownerId}::uuid FOR UPDATE
      `
      if (!locked) throw examNotFound()
      const exam = await tx.exam.findFirst({ where: { id: examId, ownerId }, select: publicationSelect })
      if (!exam) throw examNotFound()
      try {
        await this.organizations.assertPublicationAccess(tx, exam.organizationId, ownerId)
      } catch (error) {
        if (error instanceof AppError && error.getStatus() === HttpStatus.NOT_FOUND) throw examNotFound()
        throw error
      }
      if (exam.archivedAt !== null) throw examNotFound()
      if (exam.status === 'cancelled') throw lifecycleConflict()
      if (exam.status !== 'draft') return { response: publishedResponse(exam, this.links), transitioned: false }

      const associations = await tx.examQuestion.findMany({
        where: { examId }, orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true, questionId: true, position: true, frozenAt: true, frozen: true },
      })
      assertExamPublicationReady(exam, associations.length)
      assertConsistentSelection(associations)
      await this.integrity.assertReadyForPublication(tx, examId)
      if (exam.type === 'on_site') await this.location.assertReadyForPublication(tx, examId)

      const snapshots = await this.questions.snapshotsForPublication(tx, {
        questionIds: associations.map((row) => row.questionId),
        organizationId: exam.organizationId, ownerId,
      })
      for (const imageFileId of uniqueImageIds(snapshots)) {
        await this.files.assertUsable(imageFileId, ownerId, 'question_image', tx)
      }

      const publishedAt = new Date()
      const updatedAt = new Date(Math.max(publishedAt.getTime(), exam.updatedAt.getTime() + 1))
      const code = randomBytes(18).toString('base64url')
      for (const [index, association] of associations.entries()) {
        const snapshot = snapshots[index]
        const { count } = await tx.examQuestion.updateMany({
          where: { id: association.id, examId, questionId: snapshot.questionId, frozen: { equals: Prisma.DbNull }, frozenAt: null },
          data: { frozen: snapshot.frozen, imageFileId: snapshot.imageFileId, frozenAt: publishedAt },
        })
        if (count !== 1) throw lifecycleConflict()
      }
      const { count } = await tx.exam.updateMany({
        where: { id: examId, ownerId, organizationId: exam.organizationId, status: 'draft', archivedAt: null,
          updatedAt: exam.updatedAt, code: null, publishedAt: null },
        data: { status: 'published', code, publishedAt, updatedAt },
      })
      if (count !== 1) throw lifecycleConflict()
      await this.audit.record(tx, {
        actorId: ownerId, action: 'exam.published', targetType: 'exam', targetId: examId,
        organizationId: exam.organizationId, details: { questionCount: associations.length , targetName : exam.title },
      })
      return { response: publishedResponse({ ...exam, status: 'published', code, publishedAt, updatedAt }, this.links), transitioned: true }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })

    // A committed publication is independent of SMTP. Recovery also scans never-delivered invitations.
    if (result.transitioned) {
      try {
        await this.invitations.sendPendingInvitations(examId)
      } catch (error) {
        this.logger.error(`Invitation dispatch for published exam ${examId} failed; recovery will retry.`, error)
      }
    }
    return result.response
  }
}

function publishedResponse(exam: PublicationExam, links: AppLinksService): PublishExamResponse {
  if (exam.status === 'draft' || exam.status === 'cancelled' || !exam.code || !exam.publishedAt) throw lifecycleConflict()
  return {
    examId: exam.id, status: exam.status, code: exam.code,
    url: links.url(`/exam/${encodeURIComponent(exam.code)}`),
    publishedAt: exam.publishedAt.toISOString(), updatedAt: exam.updatedAt.toISOString(),
  }
}

interface SelectedAssociation {
  questionId: string
  position: number
  frozen: Prisma.JsonValue | null
  frozenAt: Date | null
}

/** Each question once, each position once, and nothing frozen yet. */
function assertConsistentSelection(associations: SelectedAssociation[]): void {
  const questionIds = new Set(associations.map((row) => row.questionId))
  const positions = new Set(associations.map((row) => row.position))
  const hasDuplicates = questionIds.size !== associations.length || positions.size !== associations.length
  const hasInvalidRow = associations.some((row) => {
    const validPosition = Number.isInteger(row.position) && row.position >= 0
    const alreadyFrozen = row.frozen !== null || row.frozenAt !== null
    return !validPosition || alreadyFrozen
  })
  if (hasDuplicates || hasInvalidRow) throw invalidSelection()
}

function uniqueImageIds(snapshots: { imageFileId: string | null }[]): Set<string> {
  const ids = snapshots.map((snapshot) => snapshot.imageFileId)
  return new Set(ids.filter((id): id is string => id !== null))
}

function examNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
}

function lifecycleConflict(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Exam publication state changed. Reload it and try again.')
}

function invalidSelection(): AppError {
  return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
    fieldErrors: { questionIds: ['The saved question positions or snapshots are inconsistent.'] },
  })
}
