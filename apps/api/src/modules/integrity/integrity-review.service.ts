import { HttpStatus, Injectable } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import type { IntegritySeverity, TeacherExamIntegrityResponse, TeacherIntegrityIndexResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, ownedIntegrityExamWhere } from '../exams/exams.service'
import { UsersService } from '../users/users.service'
import { decisionResponse } from './integrity-report.service'
import { ALERT_EVENT_FILTER } from './utils/integrity-event-rules'

const SIMILARITY_CASE_FILTER = {
  source: 'similarity',
  similarityPair: { status: 'escalated' },
} satisfies Prisma.IntegrityCaseWhereInput

const severityRank: Record<IntegritySeverity, number> = { info: 1, low: 2, medium: 3, high: 4 }
const rank = (severity: IntegritySeverity | null) => severity ? severityRank[severity] : 0

type Page = { page: number; pageSize: number }

function paginate<T>(rows: T[], { page, pageSize }: Page) {
  const start = (page - 1) * pageSize
  return {
    rows: rows.slice(start, start + pageSize),
    meta: { page, pageSize, total: rows.length, pageCount: Math.max(1, Math.ceil(rows.length / pageSize)) },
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
      const exam = ownedIntegrityExamWhere(teacherId)
      const alerts = await tx.integrityEvent.groupBy({
        by: ['examId', 'attemptId'], where: { ...ALERT_EVENT_FILTER, exam }, _count: { _all: true },
      })
      const cases = await tx.integrityCase.groupBy({
        by: ['examId', 'attemptId'], where: { ...SIMILARITY_CASE_FILTER, exam },
      })

      const affected = new Map<string, { alertCount: number; attemptIds: Set<string> }>()
      for (const entry of cases) {
        const summary = affected.get(entry.examId) ?? { alertCount: 0, attemptIds: new Set<string>() }
        summary.attemptIds.add(entry.attemptId)
        affected.set(entry.examId, summary)
      }
      for (const entry of alerts) {
        const summary = affected.get(entry.examId) ?? { alertCount: 0, attemptIds: new Set<string>() }
        summary.attemptIds.add(entry.attemptId)
        summary.alertCount += entry._count._all
        affected.set(entry.examId, summary)
      }

      const sorted = [...affected].sort(([leftId, left], [rightId, right]) =>
        right.alertCount - left.alertCount || leftId.localeCompare(rightId))
      const { rows, meta } = paginate(sorted, query)
      if (rows.length === 0) return { items: [], meta }
      const headers = await this.exams.readIntegrityExamHeaders(tx, teacherId, rows.map(([id]) => id))
      const byId = new Map(headers.map((header) => [header.id, header]))
      return {
        items: rows.flatMap(([id, { alertCount, attemptIds }]) => {
          const header = byId.get(id)
          return header ? [{
            id, title: header.title, type: header.type, status: header.status,
            alertCount, affectedAttemptCount: attemptIds.size,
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
      const alerts = await tx.integrityEvent.groupBy({
        by: ['attemptId', 'severity'], where: { ...ALERT_EVENT_FILTER, examId }, _count: { _all: true },
      })
      const cases = await tx.integrityCase.groupBy({
        by: ['attemptId'], where: { ...SIMILARITY_CASE_FILTER, examId },
      })
      const affected = new Map<string, { alertCount: number; highestSeverity: IntegritySeverity | null }>()
      for (const { attemptId } of cases) affected.set(attemptId, { alertCount: 0, highestSeverity: null })
      for (const { attemptId, severity, _count } of alerts) {
        const summary = affected.get(attemptId) ?? { alertCount: 0, highestSeverity: null }
        summary.alertCount += _count._all
        if (rank(severity) > rank(summary.highestSeverity)) summary.highestSeverity = severity
        affected.set(attemptId, summary)
      }
      const sorted = [...affected].sort(([leftId, left], [rightId, right]) =>
        rank(right.highestSeverity) - rank(left.highestSeverity) ||
        right.alertCount - left.alertCount ||
        leftId.localeCompare(rightId))
      const { rows, meta } = paginate(sorted, query)
      if (rows.length === 0) return { exam, items: [], meta }
      const ids = rows.map(([id]) => id)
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
        items: rows.flatMap(([id, summary]) => {
          const attempt = byId.get(id)
          return attempt ? [{
            attemptId: id,
            student: { id: attempt.studentId, name: names.get(attempt.studentId) ?? 'Unknown student' },
            status: attempt.status,
            ...summary,
            decision: decisionsByAttempt.get(id) ?? null,
          }] : []
        }),
        meta,
      }
    }, { isolationLevel: 'RepeatableRead' })
  }
}
