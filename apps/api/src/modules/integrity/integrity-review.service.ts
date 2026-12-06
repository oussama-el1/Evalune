import { HttpStatus, Injectable } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import type { IntegritySeverity, PageMeta, TeacherExamIntegrityResponse, TeacherIntegrityIndexResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, ownedIntegrityExamIdsSql } from '../exams/exams.service'
import { UsersService } from '../users/users.service'
import { decisionResponse } from './integrity-report.service'
import { ALERT_WITHOUT_VIOLATION_TYPES } from './utils/integrity-event-rules'

type Page = { page: number; pageSize: number }
type ExamAggregate = { id: string; alertCount: number; affectedAttemptCount: number }
type AttemptAggregate = { id: string; alertCount: number; highestSeverity: IntegritySeverity | null }

const alertTypes = Prisma.join(ALERT_WITHOUT_VIOLATION_TYPES.map((type) => Prisma.sql`${type}::"IntegrityEventType"`))

// One row per affected attempt. Similarity cases qualify an attempt without adding an alert.
function affectedAttempts(examIds: Prisma.Sql)
{ 
  return Prisma.sql`
    eligible_exams AS (${examIds}),
    alert_totals AS (
      SELECT event.exam_id, event.attempt_id, COUNT(*) AS alert_count, MAX(event.severity) AS highest_severity
      FROM integrity_events event
      JOIN eligible_exams exam ON exam.id = event.exam_id
      WHERE event.counts_as_violation OR event.type IN (${alertTypes})
      GROUP BY event.exam_id, event.attempt_id
    ),
    similarity_attempts AS (
      SELECT DISTINCT review.exam_id, review.attempt_id
      FROM integrity_cases review
      JOIN eligible_exams exam ON exam.id = review.exam_id
      JOIN similarity_pairs pair ON pair.id = review.similarity_pair_id
      WHERE review.source = 'similarity' AND pair.status = 'escalated'
    ),
    affected_attempts AS (
      SELECT attempt.exam_id, attempt.id AS attempt_id,
        COALESCE(alert_totals.alert_count, 0) AS alert_count, alert_totals.highest_severity
      FROM alert_totals FULL JOIN similarity_attempts USING (exam_id, attempt_id)
      JOIN attempts attempt
        ON attempt.id = COALESCE(alert_totals.attempt_id, similarity_attempts.attempt_id)
        AND attempt.exam_id = COALESCE(alert_totals.exam_id, similarity_attempts.exam_id)
    )
  `
} 

async function readAggregatePage<T extends { id: string }>(
  tx: Prisma.TransactionClient, summaries: Prisma.Sql, orderBy: Prisma.Sql, { page, pageSize }: Page,
): Promise<{ rows: T[]; meta: PageMeta }> {
  const offset = (page - 1) * pageSize
  // The total survives a page past the end. Only the limited rows are returned to the API.
  const result = await tx.$queryRaw<({ total: bigint } & (T | { id: null }))[]>`
    WITH ${summaries},
    totals AS (SELECT COUNT(*) AS total FROM summaries),
    page_rows AS (SELECT * FROM summaries ORDER BY ${orderBy} LIMIT ${pageSize} OFFSET ${offset})
    SELECT page_rows.*, totals.total
    FROM totals LEFT JOIN page_rows ON true
    ORDER BY ${orderBy}
  `
  const total = Number(result[0].total)
  return {
    rows: result.flatMap((row) => row.id === null ? [] : [row]),
    meta: { page, pageSize, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) },
  }
}

@Injectable()
export class IntegrityReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly users: UsersService,
    private readonly modules: ModuleRef,
  ) {}

  listExams(teacherId: string, query: Page): Promise<TeacherIntegrityIndexResponse> {
    return this.prisma.$transaction(async (tx) => {
      const { rows, meta } = await readAggregatePage<ExamAggregate>(tx, Prisma.sql`
        ${affectedAttempts(ownedIntegrityExamIdsSql(teacherId))},
        summaries AS (
          SELECT exam_id AS id, SUM(alert_count)::int AS "alertCount", COUNT(*)::int AS "affectedAttemptCount"
          FROM affected_attempts GROUP BY exam_id
        )
      `, Prisma.sql`"alertCount" DESC, id ASC`, query)
      if (rows.length === 0) return { items: [], meta }
      const headers = await this.exams.readIntegrityExamHeaders(tx, teacherId, rows.map(({ id }) => id))
      const byId = new Map(headers.map((header) => [header.id, header]))
      return {
        items: rows.flatMap(({ id, alertCount, affectedAttemptCount }) => {
          const header = byId.get(id)
          return header ? [{
            id, title: header.title, type: header.type, status: header.status,
            alertCount, affectedAttemptCount,
          }] : []
        }),
        meta,
      }
    }, { isolationLevel: 'RepeatableRead' }) 
  }

  listAttempts(examId: string, teacherId: string, query: Page): Promise<TeacherExamIntegrityResponse> {
    return this.prisma.$transaction(async (tx) => {
      const [header] = await this.exams.readIntegrityExamHeaders(tx, teacherId, [examId])
      if (!header) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
      const { windowStartsAt, windowEndsAt, ...fields } = header
      const exam = {
        ...fields, windowStartsAt: windowStartsAt?.toISOString() ?? null, windowEndsAt: windowEndsAt?.toISOString() ?? null,
      }
      // PostgreSQL's IntegritySeverity enum is ordered info, low, medium, high.
      const { rows, meta } = await readAggregatePage<AttemptAggregate>(tx, Prisma.sql`
        ${affectedAttempts(Prisma.sql`SELECT ${header.id}::uuid AS id`)},
        summaries AS (
          SELECT attempt_id AS id, alert_count::int AS "alertCount", highest_severity AS "highestSeverity"
          FROM affected_attempts
        )
      `, Prisma.sql`"highestSeverity" DESC NULLS LAST, "alertCount" DESC, id ASC`, query)
      if (rows.length === 0) return { exam, items: [], meta }
      const ids = rows.map(({ id }) => id)
      // ExamSessionsModule already imports IntegrityModule for the connection workflow.
      const sessions = this.modules.get(ExamSessionsService, { strict: false })
      const attempts = await sessions.listIntegrityAttempts(tx, examId, ids)
      const byId = new Map(attempts.map((attempt) => [attempt.id, attempt]))
      const students = await this.users.getSummaries([...new Set(attempts.map(({ studentId }) => studentId))], tx)
      const names = new Map(students.map(({ id, name }) => [id, name]))
      const decisions = await tx.integrityDecision.findMany({
        where: { examId, attemptId: { in: ids } },
        select: { attemptId: true, decision: true, penaltyPoints: true, comment: true },
      })
      const decisionsByAttempt = new Map(decisions.map((decision) => [decision.attemptId, decisionResponse(decision)]))

      return {
        exam,
        items: rows.flatMap(({ id, alertCount, highestSeverity }) => {
          const attempt = byId.get(id)
          return attempt ? [{
            attemptId: id,
            student: { id: attempt.studentId, name: names.get(attempt.studentId) ?? 'Unknown student' },
            status: attempt.status,
            alertCount,
            highestSeverity,
            decision: decisionsByAttempt.get(id) ?? null,
          }] : []
        }),
        meta,
      }
    }, { isolationLevel: 'RepeatableRead' })
  }
}
