// A real Nest app over a fake database for the US-40 route tests (same approach as test/grading/results-routes.test.ts).
import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { TestContext } from 'node:test'
import { Global, HttpStatus, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { Request } from 'express'
import { AppError } from '../../src/common/errors/app-error'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import { PrismaService } from '../../src/prisma/prisma.service'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { ExamOwnerGuard } from '../../src/modules/access-control/guards/exam-owner.guard'
import { RolesGuard } from '../../src/modules/access-control/guards/roles.guard'
import { AiJobQueue } from '../../src/modules/ai-client/ai-job-queue'
import { AdminStatisticsController, AnalyticsController, AnalyticsLiveController, ExamAnalyticsController, ExportsController } from '../../src/modules/analytics/analytics.controller'
import { AnalyticsLiveService } from '../../src/modules/analytics/analytics-live.service'
import { AnalyticsService } from '../../src/modules/analytics/analytics.service'
import { ExportCleanupService } from '../../src/modules/analytics/export-cleanup.service'
import { EXPORT_FILE_STORE, type ExportFileStore } from '../../src/modules/analytics/export-file-store'
import { ExportsService } from '../../src/modules/analytics/exports.service'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { FilesService } from '../../src/modules/files/files.service'
import { GradingDataService } from '../../src/modules/grading/grading-data'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { organizationNotFound } from '../../src/modules/organizations/organization-errors'
import { UsersService } from '../../src/modules/users/users.service'

export const teacherId: string = randomUUID()
export const otherTeacherId: string = randomUUID()
export const adminId: string = randomUUID()
export const organizationId: string = randomUUID()
/** BIO 214, 1 Oct, closed, 1 attempt at 50%: the earlier point of the trend. */
export const earlierExamId: string = randomUUID()
/** BIO 214, 20 Oct: the exam under test. */
export const examId: string = randomUUID()
export const draftExamId: string = randomUUID()
export const otherTeacherExamId: string = randomUUID()
const q1 = randomUUID()
const q2 = randomUUID()
const q3 = randomUUID()
const qEarlier = randomUUID()
export const questionIds = { q1, q2, q3 }
export const students: string[] = Array.from({ length: 8 }, () => randomUUID())
export const studentId = students[0]!
export const attemptIds: string[] = Array.from({ length: 8 }, () => randomUUID())

const decimal = (value: number) => ({ toNumber: () => value })

interface ExamRow {
  id: string; organizationId: string; ownerId: string; title: string; group: string | null; status: string
  type: string; code: string | null; windowStartsAt: Date | null; windowEndsAt: Date | null
  durationMinutes: number; lateJoinMinutes: number; createdAt: Date; archivedAt?: Date | null
}
interface JobRow {
  id: string; examId: string; requestedById: string; format: string; filters: unknown; status: string
  fileId: string | null; errorMessage: string | null; expiresAt: Date | null; createdAt: Date; updatedAt: Date
}

export interface Options {
  /** The exam under test is Results published, with frozen rows (attempt 1 frozen at 4, not 3). */
  published?: boolean
  suspended?: boolean
}

export async function startApi(test: TestContext, options: Options = {}) {
  const exam = (over: Partial<ExamRow> & Pick<ExamRow, 'id' | 'title'>): ExamRow => ({
    organizationId, ownerId: teacherId, group: 'BIO 214', status: 'closed', type: 'remote', code: 'BIO-1',
    windowStartsAt: null, windowEndsAt: null, durationMinutes: 60, lateJoinMinutes: 0, createdAt: new Date('2026-09-01T00:00:00Z'),
    ...over,
  })
  const exams: ExamRow[] = [
    exam({ id: earlierExamId, title: 'Genetics quiz 1', windowStartsAt: new Date('2026-10-01T09:00:00Z') }),
    exam({
      id: examId, title: 'Genetics quiz 2', status: options.published ? 'results_published' : 'in_review',
      windowStartsAt: new Date('2026-10-20T09:00:00Z'), windowEndsAt: new Date('2026-10-20T11:00:00Z'),
    }),
    exam({ id: draftExamId, title: 'Draft', status: 'draft' }),
    exam({ id: otherTeacherExamId, title: 'Not mine', ownerId: otherTeacherId, windowStartsAt: new Date('2026-10-05T09:00:00Z') }),
  ]
  const frozen = (type: string, points: number, text: string) => ({
    type, text, options: type === 'short' ? [] : [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
    correctOptionIds: type === 'short' ? [] : ['a'], partialCredit: false, points,
  })
  const examQuestions = [
    { examId, questionId: q1, position: 0, frozen: frozen('qcm_single', 1, 'Which allele is dominant?') },
    { examId, questionId: q2, position: 1, frozen: frozen('qcm_multiple', 2, 'Pick the linked genes.') },
    { examId, questionId: q3, position: 2, frozen: frozen('short', 4, 'Explain recombination.') },
    { examId: earlierExamId, questionId: qEarlier, position: 0, frozen: frozen('qcm_single', 2, 'Earlier question') },
  ]

  // Exam under test (max 7). Scores per question [q1, q2, q3], minutes spent, status.
  //  0: 1 2 3 = 6/7 85.7%  pass, 30 min, 2 alerts
  //  1: 0 1 2 = 3/7 42.9%        20 min
  //  2: 1 2 4 = 7/7 100%   pass, 40 min, flagged
  //  3: 1 0 0 = cancelled by integrity (final 0)
  //  4: 0 2 1 = 3/7 42.9%        10 min, q3 answered blank
  //  5: 1 2 2 = 5/7 71.4%  pass, 50 min
  //  6: never submitted. 7: the earlier exam, 1/2 = 50%.
  const plan: { scores: number[]; minutes: number; status: string }[] = [
    { scores: [1, 2, 3], minutes: 30, status: 'submitted' },
    { scores: [0, 1, 2], minutes: 20, status: 'submitted' },
    { scores: [1, 2, 4], minutes: 40, status: 'flagged' },
    { scores: [1, 0, 0], minutes: 15, status: 'submitted' },
    { scores: [0, 2, 1], minutes: 10, status: 'submitted' },
    { scores: [1, 2, 2], minutes: 50, status: 'submitted' },
  ]
  const attempts = plan.map((row, index) => ({
    id: attemptIds[index]!, examId, studentId: students[index]!, status: row.status,
    startedAt: new Date(Date.parse('2026-10-20T09:00:00Z')),
    submittedAt: new Date(Date.parse('2026-10-20T09:00:00Z') + row.minutes * 60_000 + index),
    attemptQuestions: [] as { examQuestion: { questionId: string } }[],
  }))
  attempts.push({ id: attemptIds[6]!, examId, studentId: students[6]!, status: 'in_progress', startedAt: new Date(), submittedAt: null as unknown as Date, attemptQuestions: [] })
  attempts.push({
    id: attemptIds[7]!, examId: earlierExamId, studentId: students[7]!, status: 'submitted',
    startedAt: new Date('2026-10-01T09:00:00Z'), submittedAt: new Date('2026-10-01T09:30:00Z'), attemptQuestions: [],
  })
  const answers: { attemptId: string; questionId: string; selectedOptionIds: string[]; text: string | null }[] = []
  const grades: { attemptId: string; questionId: string; examId: string; finalScore: number }[] = []
  plan.forEach((row, index) => {
    ;[q1, q2, q3].forEach((questionId, q) => {
      const blank = index === 4 && questionId === q3
      answers.push({ attemptId: attemptIds[index]!, questionId, selectedOptionIds: q < 2 ? ['a'] : [], text: q === 2 ? (blank ? '  ' : 'An answer') : null })
      grades.push({ attemptId: attemptIds[index]!, questionId, examId, finalScore: row.scores[q]! })
    })
  })
  answers.push({ attemptId: attemptIds[7]!, questionId: qEarlier, selectedOptionIds: ['a'], text: null })
  grades.push({ attemptId: attemptIds[7]!, questionId: qEarlier, examId: earlierExamId, finalScore: 1 })
  const decisions = [{ examId, attemptId: attemptIds[3]!, decision: 'cancel', penaltyPoints: null }]
  const results = options.published
    ? plan.map((row, index) => {
        const total = index === 1 ? 4 : row.scores.reduce((a, b) => a + b, 0)
        return { examId, attemptId: attemptIds[index]!, totalScore: total, maxScore: 7, penaltyPoints: 0, finalScore: index === 3 ? 0 : total, cancelled: index === 3 }
      })
    : []

  const state = {
    exams,
    /** Teachers removed from the school (OrganizationsService.listForUser returns nothing). */
    leftSchool: new Set<string>(),
    /** Users whose session ended (SessionService.isActive returns false). */
    signedOut: new Set<string>(),
    jobs: [] as JobRow[],
    audits: [] as Record<string, unknown>[],
    enqueued: [] as { name: string; id: string }[],
    saved: [] as { ownerId: string; purpose: string; name: string; mimeType: string; data: Buffer; inTransaction: boolean }[],
    deletedFiles: [] as { userId: string; fileId: string }[],
    files: new Map<string, { ownerId: string; name: string; size: number }>(),
    inTransaction: false,
    /** Which tables were read, to check Analytics never writes other members' tables. */
    writes: [] as string[],
  }

  const inIds = (value: unknown, id: string) =>
    typeof value === 'string' ? value === id : !value || (value as { in: string[] }).in.includes(id)
  const matchesDate = (date: Date | null, filter?: { gte?: Date; lte?: Date; lt?: Date }) =>
    !filter || (date !== null && (!filter.gte || date >= filter.gte) && (!filter.lte || date <= filter.lte) && (!filter.lt || date < filter.lt))
  // Platform statistics: accounts and organizations (Member 1's tables, read-only).
  const users = [
    { role: 'teacher', createdAt: new Date('2026-08-15T10:00:00Z'), deletedAt: null },
    { role: 'student', createdAt: new Date('2026-09-02T10:00:00Z'), deletedAt: null },
    { role: 'student', createdAt: new Date('2026-09-03T10:00:00Z'), deletedAt: null },
    { role: 'teacher', createdAt: new Date('2026-09-20T10:00:00Z'), deletedAt: null },
    { role: 'student', createdAt: new Date('2026-09-21T10:00:00Z'), deletedAt: new Date('2026-09-22T10:00:00Z') },
  ]
  const organizations = [
    { createdAt: new Date('2026-08-01T10:00:00Z'), deletedAt: null },
    { createdAt: new Date('2026-09-10T10:00:00Z'), deletedAt: null },
  ]
  const kept = <Row extends { createdAt: Date; deletedAt: Date | null }>(rows: Row[], where: any) =>
    rows.filter((row) => (where?.deletedAt !== null || row.deletedAt === null) && matchesDate(row.createdAt, where?.createdAt))
  const matchesExam = (row: ExamRow, where: Record<string, any> = {}) =>
    (!where.id || inIds(where.id, row.id))
    && (!where.ownerId || row.ownerId === where.ownerId)
    && (!where.organizationId || where.organizationId.in.includes(row.organizationId))
    && (where.archivedAt !== null || !row.archivedAt)
    && (!where.status || where.status.in.includes(row.status))
    && (where.group === undefined || (where.group === null ? row.group === null : row.group?.toLowerCase() === where.group.equals.toLowerCase()))
    && matchesDate(row.windowStartsAt, where.windowStartsAt)
    && matchesDate(row.createdAt, where.createdAt)
  const submittedIn = (where: any) => attempts.filter((row) => row.submittedAt && inIds(where?.examId, row.examId))

  const prisma: any = {
    exam: {
      findUnique: async ({ where }: any) => state.exams.find((row) => row.id === where.id) ?? null,
      findMany: async ({ where, orderBy }: any) => {
        const direction = orderBy?.[0]?.windowStartsAt === 'desc' ? -1 : 1
        return state.exams
          .filter((row) => matchesExam(row, where))
          .sort((a, b) => direction * ((a.windowStartsAt?.getTime() ?? 0) - (b.windowStartsAt?.getTime() ?? 0)))
          .map((row) => ({ ...row }))
      },
      groupBy: async ({ where }: any) => {
        const counts = new Map<string, number>()
        for (const row of state.exams.filter((r) => matchesExam(r, where))) counts.set(row.status, (counts.get(row.status) ?? 0) + 1)
        return [...counts].map(([status, count]) => ({ status, _count: { _all: count } }))
      },
    },
    examQuestion: {
      findMany: async ({ where }: any) => examQuestions.filter((row) => row.examId === where.examId).map((row) => ({ ...row, id: randomUUID() })),
    },
    attempt: {
      findMany: async ({ where }: any) => where?.startedAt
        ? attempts.filter((row) => matchesDate(row.startedAt, where.startedAt)).map((row) => ({ startedAt: row.startedAt, submittedAt: row.submittedAt }))
        : submittedIn(where),
      groupBy: async ({ where }: any) => {
        const counts = new Map<string, number>()
        for (const row of submittedIn(where)) counts.set(row.examId, (counts.get(row.examId) ?? 0) + 1)
        return [...counts].map(([id, count]) => ({ examId: id, _count: { _all: count } }))
      },
    },
    user: {
      findMany: async ({ where }: any) => kept(users, where).map((row) => ({ createdAt: row.createdAt, role: row.role })),
      count: async ({ where }: any) => kept(users, where).filter((row) => !where?.role || row.role === where.role).length,
    },
    organization: {
      findMany: async ({ where }: any) => kept(organizations, where).map((row) => ({ createdAt: row.createdAt })),
      count: async ({ where }: any) => kept(organizations, where).length,
    },
    answer: {
      findMany: async ({ where }: any) => {
        const ids = new Set(submittedIn(where.attempt).map((row) => row.id))
        return answers.filter((row) => ids.has(row.attemptId))
      },
    },
    answerGrade: {
      findMany: async ({ where }: any) =>
        grades.filter((row) => inIds(where.examId, row.examId)).map((row) => ({ ...row, finalScore: decimal(row.finalScore) })),
    },
    attemptResult: {
      findMany: async ({ where }: any) =>
        results
          .filter((row) => !where?.examId || inIds(where.examId, row.examId))
          .map((row) => ({
            ...row,
            totalScore: decimal(row.totalScore), maxScore: decimal(row.maxScore),
            penaltyPoints: decimal(row.penaltyPoints), finalScore: decimal(row.finalScore),
          })),
    },
    integrityDecision: { findMany: async ({ where }: any) => decisions.filter((row) => inIds(where.examId, row.examId)) },
    integrityEvent: {
      groupBy: async ({ by, where }: any) => {
        if (by[0] === 'type') {
          // Platform statistics: alerts per type received in the range.
          return matchesDate(new Date('2026-10-20T09:10:00Z'), where.receivedAt)
            ? [{ type: 'tab_hidden', _count: { _all: 1 } }, { type: 'fullscreen_exit', _count: { _all: 3 } }]
            : []
        }
        assert.ok(where.OR, 'alerts use the same filter as IntegrityService.countAlerts')
        return where.attemptId.in.includes(attemptIds[0]) ? [{ attemptId: attemptIds[0], _count: { _all: 2 } }] : []
      },
    },
    exportJob: {
      create: async ({ data }: any) => {
        const now = new Date()
        const job: JobRow = { id: randomUUID(), status: 'queued', fileId: null, errorMessage: null, expiresAt: null, createdAt: now, updatedAt: now, ...data }
        state.jobs.push(job)
        return { ...job }
      },
      findUnique: async ({ where }: any) => {
        const job = state.jobs.find((row) => row.id === where.id)
        return job ? { ...job } : null
      },
      findMany: async ({ where }: any) =>
        state.jobs
          .filter((row) =>
            (!where.examId || row.examId === where.examId)
            && (!where.requestedById || row.requestedById === where.requestedById)
            && (!where.format || row.format === where.format)
            && (!where.status || where.status.in.includes(row.status))
            && (!where.fileId || row.fileId !== null)
            && (!where.expiresAt || (row.expiresAt !== null && row.expiresAt <= where.expiresAt.lte)))
          .map((row) => ({ ...row })),
      updateMany: async ({ where, data }: any) => {
        let count = 0
        for (const job of state.jobs) {
          if (job.id === where.id && where.status.in.includes(job.status)) {
            Object.assign(job, data)
            count++
          }
        }
        return { count }
      },
      update: async ({ where, data }: any) => {
        const job = state.jobs.find((row) => row.id === where.id)!
        Object.assign(job, data)
        return { ...job }
      },
    },
    auditEvent: {
      create: async ({ data }: any) => {
        state.audits.push(data)
        return { id: randomUUID() }
      },
    },
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
      const saved = { jobs: state.jobs.map((job) => ({ ...job })), audits: [...state.audits] }
      state.inTransaction = true
      try {
        return await run(prisma)
      } catch (error) {
        Object.assign(state, saved)
        throw error
      } finally {
        state.inTransaction = false
      }
    },
  }

  const workingStore: ExportFileStore = {
    createGenerated: async (tx, ownerId, purpose, name, mimeType, data) => {
      assert.ok(tx, 'the file is saved inside the job transaction')
      const id = randomUUID()
      state.saved.push({ ownerId, purpose, name, mimeType, data, inTransaction: state.inTransaction })
      state.files.set(id, { ownerId, name, size: data.length })
      return { id }
    },
  }

  /** The real service methods (ExamSessionsService.listAnswers) over the fake database. */
  const onFakePrisma = <T extends object>(service: { prototype: T }): T =>
    Object.assign(Object.create(service.prototype) as T, { prisma })

  @Global()
  @Module({
    providers: [{ provide: PrismaService, useValue: prisma }, AuditService],
    exports: [PrismaService, AuditService],
  })
  class TestPersistenceModule {}

  @Module({
    imports: [EventEmitterModule.forRoot(), TestPersistenceModule],
    controllers: [AnalyticsController, ExamAnalyticsController, ExportsController, AnalyticsLiveController, AdminStatisticsController],
    providers: [
      AnalyticsService,
      AnalyticsLiveService,
      GradingDataService,
      { provide: ExamSessionsService, useValue: onFakePrisma(ExamSessionsService) },
      ExportsService,
      ExportCleanupService,
      { provide: EXPORT_FILE_STORE, useValue: workingStore },
      { provide: AiJobQueue, useValue: {
        enqueue: async (name: string, id: string) => {
          if (state.enqueued.some((job) => job.name === name && job.id === id)) return false
          state.enqueued.push({ name, id })
          return true
        },
        process: async () => undefined,
      } },
      { provide: FilesService, useValue: {
        getInfo: async (userId: string, fileId: string) => {
          const file = state.files.get(fileId)
          if (!file || file.ownerId !== userId) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'File not found.')
          return { id: fileId, purpose: 'export', originalName: file.name, mimeType: 'text/csv', sizeBytes: file.size, createdAt: new Date().toISOString(), url: `/api/v1/files/${fileId}/content?exp=1&sig=x` }
        },
        delete: async (userId: string, fileId: string) => {
          const file = state.files.get(fileId)
          if (!file || file.ownerId !== userId) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'File not found.')
          state.files.delete(fileId)
          state.deletedFiles.push({ userId, fileId })
          for (const job of state.jobs) if (job.fileId === fileId) job.fileId = null // SetNull
        },
      } },
      ExamsService,
      ExamOwnerGuard,
      RolesGuard,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: OrganizationsService, useValue: {
        listCreatedBetween: OrganizationsService.prototype.listCreatedBetween.bind({ prisma }),
        getNames: async (ids: string[]) => new Map(ids.map((id) => [id, 'Lycée'])),
        listForUser: async (userId: string) => (state.leftSchool.has(userId) || students.includes(userId) ? [] : [{ id: organizationId }]),
        scopeForUser: async (userId: string, only?: string) => {
          const mine = (state.leftSchool.has(userId) || students.includes(userId) ? [] : [{ id: organizationId }]).map((organization) => organization.id)
          if (only === undefined) return mine
          if (!mine.includes(only)) throw organizationNotFound()
          return [only]
        },
        getMembership: async (orgId: string, userId: string) =>
          orgId === organizationId && !students.includes(userId) ? { role: 'member' } : null,
        requireWritable: async () => {
          if (options.suspended) throw new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This organization is suspended.')
          return { id: organizationId, name: 'Lycée' }
        },
      } },
      { provide: InvitationsService, useValue: {
        findForStudent: async () => ({ id: randomUUID(), status: 'joined' }),
        // Member 1's table: 9 eligible invitations for the exam under test, 1 for the others.
        countEligible: async (ids: readonly string[]) => new Map(ids.map((id) => [id, id === examId ? 9 : 1])),
      } },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        isActive: async (_sessionId: string, userId: string) => !state.signedOut.has(userId),
        getSessionUser: async (req: Request) => (req.headers['x-test-user'] ? { userId: req.headers['x-test-user'] } : null),
      } },
      { provide: UsersService, useValue: {
        listCreatedBetween: UsersService.prototype.listCreatedBetween.bind({ prisma }),
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : students.includes(userId) ? 'student' : 'teacher',
          status: 'active', emailVerified: true, onboarded: true, deleted: false,
        }),
        getSummaries: async (ids: string[]) => ids.map((id) => {
          const index = students.indexOf(id)
          const name = index === 0 ? 'Élodie Benali' : index === 1 ? '=HYPERLINK("http://evil")' : `Student ${index}`
          return { id, name, email: `student${index}@example.com`, avatarUrl: null }
        }),
      } },
    ],
  })
  class TestModule {}

  const app = await NestFactory.create<NestExpressApplication>(TestModule, { logger: false, abortOnError: false })
  test.after(() => app.close())
  app.setGlobalPrefix('api/v1')
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    stopAtFirstError: true,
    transform: true,
    exceptionFactory: validationExceptionFactory,
  }))
  app.useGlobalFilters(new HttpExceptionFilter())
  await app.listen(0, '127.0.0.1')
  const url = await app.getUrl()

  const request = (method: string, path: string, userId: string | null, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${url}/api/v1${path}`, {
      method,
      headers: { ...(userId && { 'x-test-user': userId }), ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  return {
    state,
    exports: app.get(ExportsService),
    cleanup: app.get(ExportCleanupService),
    analytics: app.get(AnalyticsService),
    live: app.get(AnalyticsLiveService),
    events: app.get(EventEmitter2),
    url,
    request: (path: string, userId: string | null = teacherId) => request('GET', path, userId),
    index: (query = '', userId: string | null = teacherId) => request('GET', `/analytics/exams${query}`, userId),
    examAnalytics: (query = '', userId: string | null = teacherId, id: string = examId) => request('GET', `/exams/${id}/analytics${query}`, userId),
    createExport: (body: unknown, userId: string | null = teacherId, id: string = examId, headers: Record<string, string> = {}) =>
      request('POST', `/exams/${id}/exports`, userId, body, headers),
    getExport: (exportId: string, userId: string | null = teacherId) => request('GET', `/exports/${exportId}`, userId),
  }
}

export async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
  return body
}
