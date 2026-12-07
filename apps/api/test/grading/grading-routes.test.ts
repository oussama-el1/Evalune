import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Global, HttpStatus, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { GradingOverviewResponse, QcmSummaryResponse } from '@evalune/contracts'
import { AppError } from '../../src/common/errors/app-error'
import { ATTEMPT_SUBMITTED, type AttemptSubmitted } from '../../src/common/events'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import type { ExamStatus, Prisma } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { ExamOwnerGuard } from '../../src/modules/access-control/guards/exam-owner.guard'
import { RolesGuard } from '../../src/modules/access-control/guards/roles.guard'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { ExamGradingController } from '../../src/modules/grading/exam-grading.controller'
import { GradingController } from '../../src/modules/grading/grading.controller'
import { GradingDataService } from '../../src/modules/grading/grading-data'
import { GradingListener } from '../../src/modules/grading/grading.listener'
import { GradingService } from '../../src/modules/grading/grading.service'
import { ShortAnswerGradingService } from '../../src/modules/grading/short-answer-grading.service'
import { IntegrityService } from '../../src/modules/integrity/integrity.service'
import { SimilarAnswersService } from '../../src/modules/grading/similar-answers.service'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { QuestionsService } from '../../src/modules/questions/questions.service'
import { FilesService } from '../../src/modules/files/files.service'
import { UsersService } from '../../src/modules/users/users.service'
import type { Request } from 'express'

const teacherId: string = randomUUID()
const otherTeacherId: string = randomUUID()
const studentId: string = randomUUID()
const adminId: string = randomUUID()
const examId: string = randomUUID()
const organizationId = randomUUID()
const singleId: string = randomUUID()
const partialId: string = randomUUID()
const shortId: string = randomUUID()
const attemptIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]

const options = (...ids: string[]) => ids.map((id) => ({ id, text: `Option ${id.toUpperCase()}` }))
const frozen = {
  // Q1: the key says "a", but 3 of 4 students chose "b" (a likely wrong key).
  [singleId]: { type: 'qcm_single', text: 'Capital of Morocco?', options: options('a', 'b', 'c'), correctOptionIds: ['a'], partialCredit: false, points: 1 },
  [partialId]: { type: 'qcm_multiple', text: 'Prime numbers?', options: options('a', 'b', 'c', 'd'), correctOptionIds: ['a', 'b'], partialCredit: true, points: 2 },
  [shortId]: { type: 'short', text: 'Explain photosynthesis.', options: [], correctOptionIds: [], partialCredit: false, points: 4 },
}

interface StoredAnswer { id: string; attemptId: string; questionId: string; selectedOptionIds: string[]; text: string | null }
interface StoredGrade {
  answerId: string
  attemptId: string
  examId: string
  questionId: string
  autoScore: number
  finalScore: number
  confirmedAt: Date | null
}

const decimal = (value: number) => ({ toNumber: () => value })

interface ApiOptions {
  status?: ExamStatus
  suspended?: boolean
  integrity?: boolean
  /** An exam with drawCount: the attempts that received each question (default: every attempt). */
  receivedBy?: Record<string, string[]>
}

async function startApi(test: TestContext, options: ApiOptions = {}) {
  const received = (questionId: string, attemptId: string) => options.receivedBy?.[questionId]?.includes(attemptId) ?? true
  const allAnswers: StoredAnswer[] = [
    ...attemptIds.map((attemptId, index) => ({
      id: randomUUID(), attemptId, questionId: singleId, selectedOptionIds: [index === 0 ? 'a' : 'b'], text: null,
    })),
    // Full, partial (1 of 2 right, no wrong), zero (1 right, 1 wrong) and full again.
    ...[['a', 'b'], ['a'], ['a', 'c'], ['b', 'a']].map((selectedOptionIds, index) => ({
      id: randomUUID(), attemptId: attemptIds[index]!, questionId: partialId, selectedOptionIds, text: null,
    })),
    { id: randomUUID(), attemptId: attemptIds[0]!, questionId: shortId, selectedOptionIds: [], text: 'Light to sugar.' },
  ]
  const answers = allAnswers.filter((answer) => received(answer.questionId, answer.attemptId))
  const state = {
    /** The exam row is locked in the current transaction (grades are written after it, never before). */
    examLocked: false,
    grades: [] as StoredGrade[],
    audits: [] as Prisma.AuditEventUncheckedCreateInput[],
  }
  const exam = {
    id: examId,
    organizationId,
    ownerId: teacherId,
    title: 'Biology midterm',
    status: options.status ?? 'closed',
    type: 'remote',
    code: 'BIO-123',
    windowStartsAt: new Date('2026-10-01T09:00:00.000Z'),
    windowEndsAt: new Date('2026-10-01T11:00:00.000Z'),
    durationMinutes: 60,
    lateJoinMinutes: 0,
  }
  const examQuestions = [singleId, partialId, shortId].map((questionId, position) => ({
    id: randomUUID(), examId, questionId, position, frozenAt: new Date(),
    frozen: { referenceAnswer: null as string | null, gradingNotes: null, ...frozen[questionId],
      ...(questionId === shortId && { referenceAnswer: 'Plants turn light into sugar.' }) },
  }))
  const bank = examQuestions.map(({ questionId, frozen }) => ({
    id: questionId, organizationId, ownerId: teacherId, archivedAt: null,
    updatedAt: new Date(), imageFileId: null, tags: [], difficulty: 'medium',
    ...structuredClone(frozen), points: decimal(frozen.points),
  }))
  const matchAssociation = ({ examId: parent, questionId }: { examId: string; questionId: string }) =>
    examQuestions.find((row) => row.examId === parent && row.questionId === questionId)
  const inIds = (filter: { in: string[] } | undefined, value: string) => !filter || filter.in.includes(value)

  // Member 4's tables, read-only (the overview's Integrity panel): one case per source.
  const studentOfAttempt = new Map<string, string>(attemptIds.map((id, index) => [id, `student-${index}`]))
  const integrityCases = options.integrity === false ? [] : [
    { id: randomUUID(), examId, attemptId: attemptIds[1]!, source: 'manual', status: 'open', createdAt: new Date('2026-10-01T10:00:00Z') },
    { id: randomUUID(), examId, attemptId: attemptIds[2]!, source: 'similarity', status: 'open', createdAt: new Date('2026-10-01T10:05:00Z') },
    { id: randomUUID(), examId, attemptId: attemptIds[3]!, source: 'manual', status: 'resolved', createdAt: new Date('2026-10-01T10:06:00Z') },
  ]
  const integrityEvents = [
    { attemptId: attemptIds[1]!, type: 'TAB_HIDDEN', countsAsViolation: true, occurredAt: new Date('2026-10-01T09:10:00Z') },
    { attemptId: attemptIds[1]!, type: 'FULLSCREEN_EXIT', countsAsViolation: true, occurredAt: new Date('2026-10-01T09:20:00Z') },
    { attemptId: attemptIds[1]!, type: 'CONTEXT_MENU', countsAsViolation: false, occurredAt: new Date('2026-10-01T09:30:00Z') },
  ]

  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === teacherId ? { name: 'Grading teacher' } : null,
    },
    exam: {
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === examId ? exam : null),
    },
    // Member 1's table: the exam has 5 eligible invitations.
    examInvitation: {
      groupBy: async () => [{ examId, _count: { _all: 5 } }],
    },
    integrityCase: {
      findMany: async ({ where }: { where: { examId: string; status: string } }) =>
        integrityCases.filter((row) => row.examId === where.examId && row.status === where.status),
    },
    integrityEvent: {
      findMany: async ({ where }: { where: { attemptId: { in: string[] }; countsAsViolation: boolean } }) =>
        integrityEvents
          .filter((row) => where.attemptId.in.includes(row.attemptId) && row.countsAsViolation === where.countsAsViolation)
          .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime()),
    },
    attempt: {
      groupBy: async () => [{ examId, _count: { _all: attemptIds.length } }],
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.map((id) => ({ id, studentId: studentOfAttempt.get(id)! })),
    },
    attemptQuestion: {
      // Every fixture attempt is submitted; it holds the questions it received.
      findMany: async ({ where }: { where: { examQuestion: { questionId: { in: string[] } } } }) =>
        attemptIds.flatMap((attemptId) => examQuestions
          .filter((row) => where.examQuestion.questionId.in.includes(row.questionId) && received(row.questionId, attemptId))
          .map((row) => ({ examQuestion: { questionId: row.questionId } }))),
    },
    question: {
      findFirst: async ({ where }: { where: { id: string; ownerId: string } }) =>
        bank.find((row) => row.id === where.id && row.ownerId === where.ownerId) ?? null,
      updateMany: async ({ where, data }: {
        where: { id: string; ownerId: string; updatedAt: Date }; data: Partial<(typeof bank)[number]>
      }) => {
        const row = bank.find((q) => q.id === where.id && q.ownerId === where.ownerId &&
          q.updatedAt.getTime() === where.updatedAt.getTime())
        if (row) Object.assign(row, data)
        return { count: Number(Boolean(row)) }
      },
    },
    examQuestion: {
      findMany: async ({ where }: { where: { examId: string } }) =>
        examQuestions.filter((row) => row.examId === where.examId),
      findUnique: async ({ where }: { where: { examId_questionId: { examId: string; questionId: string } } }) =>
        matchAssociation(where.examId_questionId) ?? null,
      update: async ({ where, data }: {
        where: { examId_questionId: { examId: string; questionId: string } }; data: { frozen: (typeof examQuestions)[number]['frozen'] }
      }) => Object.assign(matchAssociation(where.examId_questionId)!, data),
    },
    answer: {
      // Every fixture attempt is submitted and belongs to the exam.
      findMany: async ({ where }: { where: { questionId?: { in: string[] } } }) =>
        answers.filter((answer) => inIds(where.questionId, answer.questionId)),
    },
    answerGrade: {
      findMany: async ({ where }: { where: { examId: string; questionId?: { in: string[] } } }) =>
        state.grades
          .filter((grade) => grade.examId === where.examId && inIds(where.questionId, grade.questionId))
          .map((grade) => ({ ...grade, autoScore: decimal(grade.autoScore), finalScore: decimal(grade.finalScore) })),
      createMany: async ({ data, skipDuplicates }: { data: Omit<StoredGrade, 'confirmedAt'>[]; skipDuplicates: boolean }) => {
        assert.equal(skipDuplicates, true)
        assert.ok(state.examLocked, 'the exam row is locked before grades are written')
        let count = 0
        for (const row of data) {
          if (state.grades.some((grade) => grade.answerId === row.answerId)) continue
          state.grades.push({ ...row, confirmedAt: null })
          count++
        }
        return { count }
      },
      updateMany: async ({ where, data }: {
        where: { answerId: { in: string[] }; confirmedAt: null | { not: null } }
        data: Partial<StoredGrade>
      }) => {
        const rows = state.grades.filter((grade) =>
          where.answerId.in.includes(grade.answerId) &&
          (where.confirmedAt === null ? grade.confirmedAt === null : grade.confirmedAt !== null))
        for (const row of rows) Object.assign(row, data)
        return { count: rows.length }
      },
    },
    auditEvent: {
      create: async ({ data }: { data: Prisma.AuditEventUncheckedCreateInput }) => {
        state.audits.push(data)
        return { id: randomUUID() }
      },
    },
    // ExamsService.lockForSession: SELECT ... FROM exams ... FOR UPDATE
    $queryRaw: async () => {
      state.examLocked = true
      return [{ id: examId }]
    },
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
      state.examLocked = false
      const grades = structuredClone(state.grades)
      const audits = [...state.audits]
      const priorBank = bank.map((row) => ({ ...row }))
      const priorFrozen = examQuestions.map((row) => row.frozen)
      try {
        return await run(prisma)
      } catch (error) {
        state.grades = grades
        state.audits = audits
        bank.splice(0, bank.length, ...priorBank)
        examQuestions.forEach((row, index) => { row.frozen = priorFrozen[index]! })
        throw error
      } finally {
        state.examLocked = false
      }
    },
  }

  /** The real owner services grading calls; their read methods use only `this.prisma`, here the fake. */
  const onFakePrisma = <T extends object>(service: { prototype: T }): T =>
    Object.assign(Object.create(service.prototype) as T, { prisma })

  const organizations = {
    getMembership: async (orgId: string, userId: string) =>
      orgId === organizationId && userId !== studentId ? { role: 'member' } : null,
    requireWritable: async () => {
      if (options.suspended) {
        throw new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This organization is suspended.')
      }
      return { id: organizationId, name: 'Lycée' }
    },
    async assertPublicationAccess(tx: unknown, orgId: string, userId: string) {
      assert.equal(tx, prisma)
      assert.ok(state.examLocked)
      assert.ok(await this.getMembership(orgId, userId))
      await this.requireWritable()
    },
  }

  @Global()
  @Module({
    providers: [{ provide: PrismaService, useValue: prisma }, AuditService],
    exports: [PrismaService, AuditService],
  })
  class TestPersistenceModule {}

  @Module({
    imports: [EventEmitterModule.forRoot(), TestPersistenceModule],
    controllers: [GradingController, ExamGradingController],
    providers: [
      GradingDataService,
      GradingService,
      GradingListener,
      // Similar answers (US-36) have their own tests: similar-answer-routes.test.ts.
      { provide: SimilarAnswersService, useValue: { countOpen: async () => 0, checkOnClose: async () => undefined } },
      // Short answers (US-35) have their own tests: short-answer-routes.test.ts.
      { provide: ShortAnswerGradingService, useValue: {
        gradeSubmission: async () => 0,
        overviewCounts: async () => ({
          shortAnswerCount: 1, reviewedShortAnswerCount: 0, pendingSuggestionCount: 1, failedSuggestionCount: 0, aiAvailable: true,
        }),
      } },
      ExamsService,
      ExamOwnerGuard,
      RolesGuard,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: OrganizationsService, useValue: organizations },
      { provide: FilesService, useValue: { getDownloadUrl: (fileId: string) => `/files/${fileId}/content` } },
      { provide: QuestionsService, useFactory: (audit: AuditService) => Object.assign(
        onFakePrisma(QuestionsService), { organizations, audit },
      ), inject: [AuditService] },
      { provide: InvitationsService, useValue: Object.assign(onFakePrisma(InvitationsService), {
        findForStudent: async () => ({ id: randomUUID(), status: 'joined' }),
      }) },
      { provide: ExamSessionsService, useValue: onFakePrisma(ExamSessionsService) },
      { provide: IntegrityService, useValue: onFakePrisma(IntegrityService) },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => (req.headers['x-test-user'] ? { userId: req.headers['x-test-user'] } : null),
      } },
      { provide: UsersService, useValue: {
        getSummaries: async (ids: string[]) => ids.map((id) => ({ id, name: `Name of ${id}`, email: `${id}@example.com`, avatarUrl: null })),
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : userId === studentId ? 'student' : 'teacher',
          status: 'active',
          emailVerified: true,
          onboarded: true,
          deleted: false,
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

  const request = (method: string, path: string, userId: string | null, body?: unknown) =>
    fetch(`${url}/api/v1${path}`, {
      method,
      headers: {
        ...(userId && { 'x-test-user': userId }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  /** What ExamSessionsService.submit emits after its commit, for every fixture attempt. */
  async function submitAll() {
    const emitter = app.get(EventEmitter2)
    for (const attemptId of attemptIds) {
      const event: AttemptSubmitted = {
        attemptId,
        examId,
        studentId: randomUUID(),
        submittedAt: new Date(),
        reason: 'student',
        answers: answers
          .filter((answer) => answer.attemptId === attemptId)
          .map(({ id, questionId, selectedOptionIds, text }) => ({ answerId: id, questionId, selectedOptionIds, text })),
      }
      await emitter.emitAsync(ATTEMPT_SUBMITTED, event)
    }
    const choiceAnswerCount = answers.filter((answer) => answer.questionId !== shortId).length
    await waitFor(() => state.grades.length === choiceAnswerCount)
  }

  return {
    state,
    answers,
    submitAll,
    overview: (userId: string | null = teacherId, id: string = examId) => request('GET', `/exams/${id}/grading`, userId),
    qcm: (userId: string | null = teacherId, id: string = examId) => request('GET', `/exams/${id}/grading/qcm`, userId),
    regrade: (userId: string | null = teacherId, id: string = examId) => request('POST', `/exams/${id}/grading/qcm/regrade`, userId),
    correctKey: (body: unknown, userId: string | null = teacherId, questionId: string = singleId) =>
      request('PATCH', `/questions/${questionId}/answer-key`, userId, body),
  }
}

async function waitFor(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) await delay(5)
  assert.ok(done(), 'timed out waiting for the grading listener')
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
  return body
}

const scoresOf = (grades: StoredGrade[], questionId: string) =>
  grades.filter((grade) => grade.questionId === questionId).map((grade) => grade.finalScore)

it('scores every QCM answer as soon as the attempt is submitted, and only once', async (test) => {
  const api = await startApi(test)
  await api.submitAll()

  assert.deepEqual(scoresOf(api.state.grades, singleId), [1, 0, 0, 0])
  assert.deepEqual(scoresOf(api.state.grades, partialId), [2, 1, 0, 2])
  assert.deepEqual(scoresOf(api.state.grades, shortId), [], 'short answers are not auto-scored (US-35 suggests them)')
  assert.ok(api.state.grades.every((grade) => grade.autoScore === grade.finalScore))

  await api.submitAll()
  assert.equal(api.state.grades.length, attemptIds.length * 2, 'a repeated event does not add grades')
})

it('summarizes the exam and flags a likely wrong key', async (test) => {
  const api = await startApi(test)
  await api.submitAll()

  const response = await api.overview()
  const body: GradingOverviewResponse = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  assert.equal(body.exam.title, 'Biology midterm')
  assert.equal(body.exam.windowStartsAt, '2026-10-01T09:00:00.000Z')
  assert.equal(body.submittedCount, 4)
  assert.equal(body.studentCount, 5)
  assert.equal(body.autoGradedQuestionCount, 2)
  assert.equal(body.totalQuestionCount, 3)
  assert.equal(body.shortAnswerQuestionCount, 1)
  assert.equal(body.shortAnswerCount, 1)
  assert.equal(body.aiAvailable, true)
  assert.deepEqual(body.choiceQuestionIssue, {
    questionId: singleId,
    questionNumber: 1,
    message: 'Only 25% chose the keyed answer, while 75% chose option B.',
  })
  assert.deepEqual(body.shortAnswerQuestionNumbers, [3])
  // Open cases only, oldest first; a similarity case is labelled SIMILAR_ANSWERS, a manual one by the latest
  // counted violation (FULLSCREEN_EXIT, not the later uncounted CONTEXT_MENU).
  assert.equal(body.integrityCaseCount, 2)
  assert.deepEqual(body.integrityCases.map(({ attemptId, studentName, label }) => ({ attemptId, studentName, label })), [
    { attemptId: attemptIds[1], studentName: 'Name of student-1', label: 'FULLSCREEN_EXIT' },
    { attemptId: attemptIds[2], studentName: 'Name of student-2', label: 'SIMILAR_ANSWERS' },
  ])
})

it('shows no integrity cases when none is open', async (test) => {
  const api = await startApi(test, { integrity: false })
  const body: GradingOverviewResponse = await (await api.overview()).json()
  assert.equal(body.integrityCaseCount, 0)
  assert.deepEqual(body.integrityCases, [])
})

it('returns the QCM summary with correct rates and the answer distribution', async (test) => {
  const api = await startApi(test)
  await api.submitAll()

  const response = await api.qcm()
  const body: QcmSummaryResponse = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  assert.deepEqual(body.questions.map((question) => question.id), [singleId, partialId])

  const [single, partial] = body.questions
  assert.equal(single!.questionNumber, 1)
  assert.equal(single!.correctRate, 25)
  assert.equal(single!.suggestedOptionId, 'b')
  assert.deepEqual(single!.answerDistribution.map((row) => [row.optionId, row.chosenPercentage, row.isAnswerKey]), [
    ['a', 25, true], ['b', 75, false], ['c', 0, false],
  ])
  assert.equal(partial!.correctRate, 50)
  assert.equal(partial!.averageScore, 1.25)
  assert.equal(partial!.suggestedOptionId, null)
})

it('counts only the students who received a question when the exam draws questions', async (test) => {
  // Only the first student got Q1, and answered it right; everyone got Q2.
  const api = await startApi(test, { receivedBy: { [singleId]: [attemptIds[0]!] } })
  await api.submitAll()

  const response = await api.qcm()
  const body: QcmSummaryResponse = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  const [single, partial] = body.questions
  assert.equal(single!.submittedCount, 1)
  assert.equal(single!.correctRate, 100)
  assert.equal(single!.averageScore, 1)
  assert.equal(single!.suggestedOptionId, null)
  assert.deepEqual(single!.answerDistribution.map((row) => row.chosenPercentage), [100, 0, 0])
  assert.equal(partial!.submittedCount, 4)
  assert.equal(partial!.correctRate, 50)
})

it('regrades every submitted QCM answer, keeps confirmed scores and records it', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  // A lost event: one grade never written. A teacher-confirmed score on another answer.
  api.state.grades.splice(0, 1)
  const confirmed = api.state.grades.find((grade) => grade.questionId === partialId)!
  Object.assign(confirmed, { finalScore: 1.5, confirmedAt: new Date() })

  const response = await api.regrade()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { regradedCount: 8 })
  assert.equal(api.state.grades.length, 8)
  assert.equal(confirmed.autoScore, 2)
  assert.equal(confirmed.finalScore, 1.5)
  assert.equal(api.state.audits.length, 1)
  assert.equal(api.state.audits[0]!.action, 'grading.qcm_regraded')
  assert.equal(api.state.audits[0]!.actorId, teacherId)
})

it('requires a signed-in exam owner on every grading route', async (test) => {
  const api = await startApi(test)
  for (const call of [api.overview, api.qcm, api.regrade]) {
    await assertError(await call(null), 401, 'UNAUTHENTICATED')
    await assertError(await call(studentId), 403, 'FORBIDDEN')
    await assertError(await call(adminId), 403, 'FORBIDDEN')
    await assertError(await call(otherTeacherId), 404, 'NOT_FOUND')
    await assertError(await call(teacherId, 'not-a-uuid'), 422, 'VALIDATION_FAILED')
    await assertError(await call(teacherId, randomUUID()), 404, 'NOT_FOUND')
  }
  const body = { examId, correctOptionIds: ['b'], reason: 'Option B is the right answer.' }
  await assertError(await api.correctKey(body, null), 401, 'UNAUTHENTICATED')
  await assertError(await api.correctKey(body, studentId), 403, 'FORBIDDEN')
  await assertError(await api.correctKey(body, otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.correctKey({ ...body, examId: randomUUID() }), 404, 'NOT_FOUND')
  await assertError(await api.correctKey(body, teacherId, randomUUID()), 404, 'NOT_FOUND')
  await assertError(await api.correctKey(body, teacherId, 'not-a-uuid'), 422, 'VALIDATION_FAILED')
})

it('validates the answer-key correction', async (test) => {
  const api = await startApi(test)
  const valid = { examId, correctOptionIds: ['b'], reason: 'Option B is the right answer.' }
  const cases: [unknown, string, string?][] = [
    [{ ...valid, examId: 'nope' }, 'examId'],
    [{ ...valid, correctOptionIds: [] }, 'correctOptionIds'],
    [{ ...valid, correctOptionIds: ['b', 'b'] }, 'correctOptionIds'],
    [{ ...valid, reason: '  x ' }, 'reason'],
    [{ ...valid, reason: undefined }, 'reason'],
    [{ ...valid, extra: true }, 'extra'],
    [{ ...valid, correctOptionIds: ['z'] }, 'correctOptionIds'],
    [{ ...valid, correctOptionIds: ['a', 'b'] }, 'correctOptionIds'],
    [{ ...valid, correctOptionIds: ['a'] }, 'correctOptionIds'],
    [valid, 'correctOptionIds', shortId],
  ]
  for (const [body, field, questionId] of cases) {
    const error = await assertError(await api.correctKey(body, teacherId, questionId), 422, 'VALIDATION_FAILED')
    assert.ok(error.fieldErrors?.[field], `${JSON.stringify(body)} → ${JSON.stringify(error)}`)
  }
})

it('corrects and regrades only the affected question (G4)', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const confirmed = api.state.grades.find((grade) => grade.questionId === singleId)!
  Object.assign(confirmed, { finalScore: 0.5, confirmedAt: new Date() })
  const otherGrades = structuredClone(api.state.grades.filter((grade) => grade.questionId !== singleId))
  const response = await api.correctKey({ examId, correctOptionIds: ['b'], reason: 'Option B is the right answer.' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { regradedCount: 4 })
  assert.deepEqual(scoresOf(api.state.grades, singleId), [0.5, 1, 1, 1])
  assert.equal(confirmed.autoScore, 0)
  assert.deepEqual(api.state.grades.filter((grade) => grade.questionId !== singleId), otherGrades)
})

for (const status of ['results_published', 'cancelled', 'published'] as const) {
  it(`refuses to change scores when the exam is ${status}`, async (test) => {
    const api = await startApi(test, { status })
    await assertError(await api.regrade(), 409, 'CONFLICT')
    await assertError(
      await api.correctKey({ examId, correctOptionIds: ['b'], reason: 'Option B is the right answer.' }),
      409,
      'CONFLICT',
    )
    assert.equal((await api.qcm()).status, 200, 'reading stays allowed')
    assert.deepEqual(api.state.audits, [])
  })
}

it('refuses changes in a suspended organization', async (test) => {
  const api = await startApi(test, { suspended: true })
  await assertError(await api.regrade(), 409, 'ORGANIZATION_SUSPENDED')
  await assertError(
    await api.correctKey({ examId, correctOptionIds: ['b'], reason: 'Option B is the right answer.' }),
    409,
    'ORGANIZATION_SUSPENDED',
  )
  assert.equal((await api.overview()).status, 200)
})
