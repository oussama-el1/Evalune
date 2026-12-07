import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { Global, HttpStatus, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { PublishResultsResponse, ResultsExamSummary, ResultsPublicationResponse } from '@evalune/contracts'
import { AppError } from '../../src/common/errors/app-error'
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
import { GradingDataService } from '../../src/modules/grading/grading-data'
import { IntegrityService } from '../../src/modules/integrity/integrity.service'
import {
  RESULTS_EXAM_STATUS,
  ResultsPublicationService,
  type ResultsExamStatus,
} from '../../src/modules/grading/results-publication.service'
import { ExamResultsController, ResultsController } from '../../src/modules/grading/results.controller'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { NotificationsService } from '../../src/modules/notifications/notifications.service'
import type { NotifyInput } from '../../src/modules/notifications/notifications.types'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { organizationNotFound } from '../../src/modules/organizations/organization-errors'
import { UsersService } from '../../src/modules/users/users.service'
import type { Request } from 'express'

const teacherId: string = randomUUID()
const otherTeacherId: string = randomUUID()
const adminId: string = randomUUID()
const examId: string = randomUUID()
const organizationId = randomUUID()
const q1 = randomUUID()
const q2 = randomUUID()
const q3 = randomUUID()
const students: string[] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()]
const attempts: string[] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()]
const studentId = students[0]!

const frozen = {
  [q1]: { type: 'qcm_single', text: 'Capital of Morocco?', options: [{ id: 'a', text: 'Rabat' }, { id: 'b', text: 'Fes' }], correctOptionIds: ['a'], partialCredit: false, points: 1 },
  [q2]: { type: 'qcm_multiple', text: 'Primes?', options: [{ id: 'a', text: '2' }, { id: 'b', text: '3' }], correctOptionIds: ['a', 'b'], partialCredit: true, points: 2 },
  [q3]: { type: 'short', text: 'Explain photosynthesis.', options: [], correctOptionIds: [], partialCredit: false, points: 4 },
}

interface Grade { answerId: string; attemptId: string; questionId: string; finalScore: number | null; confirmedAt: Date | null }
interface StoredResult {
  attemptId: string; examId: string; studentId: string; totalScore: number; maxScore: number
  penaltyPoints: number; finalScore: number; cancelled: boolean; publishedAt: Date
}

const decimal = (value: number) => ({ toNumber: () => value })

interface Options {
  status?: ExamStatus
  suspended?: boolean
  unconfirmedShort?: boolean
  /** A short answer still waiting for the teacher: no final score yet. */
  pendingShort?: boolean
  missingGrade?: boolean
  openCases?: number
  openPairs?: number
  notifyFails?: boolean
}

async function startApi(test: TestContext, options: Options = {}) {
  // a0: everything right (6/7). a1: penalty 2 (3 → 1). a2: cancelled. a3: question pool (q1 + q3 only),
  // q3 not answered (1/5). a4: never submitted (no result).
  const attemptRows = attempts.map((id, index) => ({
    id,
    examId,
    studentId: students[index]!,
    submittedAt: index === 4 ? null : new Date('2026-10-01T10:00:00.000Z'),
    questionIds: index === 3 ? [q1, q3] : [] as string[],
  }))
  const answers: { id: string; attemptId: string; questionId: string }[] = []
  const grades: Grade[] = []
  const answer = (attemptIndex: number, questionId: string, finalScore: number | null, confirmed = true) => {
    const id = randomUUID()
    answers.push({ id, attemptId: attempts[attemptIndex]!, questionId })
    if (finalScore !== null) {
      grades.push({ answerId: id, attemptId: attempts[attemptIndex]!, questionId, finalScore, confirmedAt: confirmed ? new Date() : null })
    }
  }
  answer(0, q1, 1); answer(0, q2, 2); answer(0, q3, 3)
  answer(1, q1, 0); answer(1, q2, 1); answer(1, q3, 2)
  answer(2, q1, 1); answer(2, q2, 0); answer(2, q3, 0)
  answer(3, q1, 1)
  answer(4, q1, 1) // not submitted: ignored
  if (options.unconfirmedShort) grades.find((grade) => grade.questionId === q3)!.confirmedAt = null
  if (options.missingGrade) answer(3, q3, null)
  if (options.pendingShort) Object.assign(grades.find((grade) => grade.questionId === q3)!, { finalScore: null, confirmedAt: null })

  const state = {
    exam: {
      id: examId,
      organizationId,
      ownerId: teacherId,
      title: 'Biology midterm',
      status: options.status ?? ('in_review' as ExamStatus),
      type: 'remote',
      code: 'BIO-123',
      windowStartsAt: new Date('2026-10-01T09:00:00.000Z'),
      windowEndsAt: new Date('2026-10-01T11:00:00.000Z'),
      durationMinutes: 60,
      lateJoinMinutes: 0,
      resultsVisibility: 'score_and_corrections',
      resultsPublishedAt: null as Date | null,
    },
    results: [] as StoredResult[],
    audits: [] as Prisma.AuditEventUncheckedCreateInput[],
    notifications: [] as NotifyInput[],
    sent: [] as { inTransaction: boolean; count: number }[],
    statusCalls: 0,
    locks: 0,
    inTransaction: false,
  }
  const decisions = [
    { attemptId: attempts[1]!, decision: 'penalty', penaltyPoints: decimal(2) },
    { attemptId: attempts[2]!, decision: 'cancel', penaltyPoints: null },
  ]
  const examQuestions = [q1, q2, q3].map((questionId, position) => ({ id: randomUUID(), examId, questionId, position, frozen: frozen[questionId] }))
  const submitted = attemptRows.filter((row) => row.submittedAt !== null).map((row) => row.id)

  const prisma = {
    exam: {
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === examId ? { ...state.exam } : null),
      findMany: async ({ where }: { where: { ownerId: string; status: { in: ExamStatus[] } } }) =>
        where.ownerId === teacherId && where.status.in.includes(state.exam.status)
          ? [{ ...state.exam, _count: { invitations: 6, attempts: submitted.length } }]
          : [],
    },
    examQuestion: {
      findMany: async ({ where }: { where: { examId: string } }) => examQuestions.filter((row) => row.examId === where.examId),
    },
    // Member 1's table: 6 eligible invitations (InvitationsService.countEligible).
    examInvitation: { groupBy: async () => [{ examId, _count: { _all: 6 } }] },
    attempt: {
      groupBy: async () => [{ examId, _count: { _all: submitted.length } }],
      findMany: async ({ where }: { where: { examId: { in: string[] } } }) =>
        attemptRows
          .filter((row) => where.examId.in.includes(row.examId) && row.submittedAt !== null)
          .map((row) => ({
            id: row.id,
            examId: row.examId,
            studentId: row.studentId,
            status: 'submitted',
            startedAt: null,
            submittedAt: row.submittedAt,
            attemptQuestions: row.questionIds.map((questionId) => ({ examQuestion: { questionId } })),
          })),
    },
    answer: {
      findMany: async () => answers.filter((row) => submitted.includes(row.attemptId)),
    },
    answerGrade: {
      findMany: async () => grades.map((grade) => ({ ...grade, finalScore: grade.finalScore === null ? null : decimal(grade.finalScore) })),
    },
    // Member 4's tables, read through IntegrityService.listOpenCases.
    integrityCase: {
      findMany: async () => Array.from({ length: options.openCases ?? 0 }, () => ({ id: randomUUID(), attemptId: attempts[0]!, source: 'violation' })),
    },
    integrityEvent: { findMany: async () => [] },
    integrityDecision: { findMany: async () => decisions },
    similarityPair: { count: async () => options.openPairs ?? 0 },
    attemptResult: {
      groupBy: async () => {
        const mine = state.results.filter((row) => row.examId === examId)
        return mine.length === 0 ? [] : [{ examId, _min: { publishedAt: mine[0]!.publishedAt } }]
      },
      findMany: async ({ where }: { where: { examId: string } }) =>
        state.results
          .filter((row) => row.examId === where.examId)
          .map((row) => ({ ...row, totalScore: decimal(row.totalScore), maxScore: decimal(row.maxScore), finalScore: decimal(row.finalScore) })),
      createMany: async ({ data }: { data: StoredResult[] }) => {
        for (const row of data) {
          // attempt_id is unique in the database.
          if (state.results.some((result) => result.attemptId === row.attemptId)) throw new Error('unique violation')
          state.results.push(row)
        }
        return { count: data.length }
      },
    },
    auditEvent: {
      create: async ({ data }: { data: Prisma.AuditEventUncheckedCreateInput }) => {
        state.audits.push(data)
        return { id: randomUUID() }
      },
    },
    $queryRaw: async () => {
      state.locks++
      return [{ organization_id: organizationId }]
    },
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
      const saved = { exam: { ...state.exam }, results: [...state.results], audits: [...state.audits], notifications: [...state.notifications] }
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

  const workingExamStatus: ResultsExamStatus = {
    markResultsPublished: async (_tx, id) => {
      assert.ok(state.inTransaction, 'the status changes inside the publishing transaction')
      state.statusCalls++
      if (id === examId) {
        state.exam.status = 'results_published'
        state.exam.resultsPublishedAt = new Date()
      }
    },
  }

  /** The real owner services grading calls; their read methods use only `this.prisma`, here the fake. */
  const onFakePrisma = <T extends object>(service: { prototype: T }): T =>
    Object.assign(Object.create(service.prototype) as T, { prisma })

  @Global()
  @Module({
    providers: [{ provide: PrismaService, useValue: prisma }, AuditService],
    exports: [PrismaService, AuditService],
  })
  class TestPersistenceModule {}

  @Module({
    imports: [TestPersistenceModule],
    controllers: [ResultsController, ExamResultsController],
    providers: [
      GradingDataService,
      ResultsPublicationService,
      { provide: ExamSessionsService, useValue: onFakePrisma(ExamSessionsService) },
      { provide: IntegrityService, useValue: onFakePrisma(IntegrityService) },
      { provide: RESULTS_EXAM_STATUS, useValue: workingExamStatus },
      { provide: NotificationsService, useValue: {
        notify: async (tx: unknown, input: NotifyInput) => {
          assert.ok(tx, 'notify() gets the transaction')
          if (options.notifyFails) throw new Error('notifications table unavailable')
          state.notifications.push(input)
          return () => state.sent.push({ inTransaction: state.inTransaction, count: input.userIds.length })
        },
      } },
      ExamsService,
      ExamOwnerGuard,
      RolesGuard,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: OrganizationsService, useValue: {
        listForUser: async (userId: string) => (userId === teacherId ? [{ id: organizationId, name: 'Lycée', role: 'member' }] : []),
        scopeForUser: async (userId: string, only?: string) => {
          const mine = (userId === teacherId ? [{ id: organizationId, name: 'Lycée', role: 'member' }] : []).map((organization) => organization.id)
          if (only === undefined) return mine
          if (!(mine as string[]).includes(only)) throw organizationNotFound()
          return [only]
        },
        getMembership: async (orgId: string, userId: string) =>
          orgId === organizationId && userId !== studentId ? { role: 'member' } : null,
        async assertPublicationAccess() { await this.requireWritable() },
        requireWritable: async () => {
          if (options.suspended) throw new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This organization is suspended.')
          return { id: organizationId, name: 'Lycée' }
        },
      } },
      { provide: InvitationsService, useValue: Object.assign(onFakePrisma(InvitationsService), {
        findForStudent: async () => ({ id: randomUUID(), status: 'joined' }),
      }) },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => (req.headers['x-test-user'] ? { userId: req.headers['x-test-user'] } : null),
      } },
      { provide: UsersService, useValue: {
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : students.includes(userId) ? 'student' : 'teacher',
          status: 'active',
          emailVerified: true,
          onboarded: true,
          deleted: false,
        }),
        getSummaries: async (ids: string[]) => ids.map((id) => ({ id, name: id === teacherId ? 'Dr. Amara Okafor' : 'Someone' })),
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

  const request = (method: string, path: string, userId: string | null, headers: Record<string, string> = {}) =>
    fetch(`${url}/api/v1${path}`, { method, headers: { ...(userId && { 'x-test-user': userId }), ...headers } })

  return {
    state,
    list: (userId: string | null = teacherId) => request('GET', '/results/exams', userId),
    publication: (userId: string | null = teacherId, id: string = examId) => request('GET', `/exams/${id}/results/publication`, userId),
    publish: (userId: string | null = teacherId, id: string = examId, headers: Record<string, string> = {}) =>
      request('POST', `/exams/${id}/results/publish`, userId, headers),
  }
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
  return body
}

const checkOf = (body: ResultsPublicationResponse, id: string) => body.checks.find((check) => check.id === id)!

it('lists the teacher\'s exams that can be or were published', async (test) => {
  const api = await startApi(test)
  const response = await api.list()
  assert.equal(response.status, 200)
  const body: ResultsExamSummary[] = await response.json()
  assert.deepEqual(body.map((exam) => [exam.id, exam.status, exam.submittedCount, exam.studentCount, exam.publishedAt]), [
    [examId, 'in_review', 4, 6, null],
  ])
  assert.deepEqual(await (await api.list(otherTeacherId)).json(), [])
})

it('shows a ready checklist, the score bands and the notification preview', async (test) => {
  const api = await startApi(test)
  const response = await api.publication()
  assert.equal(response.status, 200)
  const body: ResultsPublicationResponse = await response.json()

  assert.equal(body.published, false)
  assert.equal(body.canPublish, true)
  assert.equal(body.visibility, 'score_and_corrections')
  assert.ok(body.checks.every((check) => check.complete))
  assert.equal(checkOf(body, 'short-answers-confirmed').label, 'Short answers reviewed (3/3)')
  // a0 6/7 = 86%, a1 1/7 = 14%, a3 1/5 = 20%; a2 is cancelled and left out.
  assert.deepEqual(body.scoreDistribution.map((band) => band.studentCount), [1, 1, 0, 0, 1])
  assert.deepEqual(body.notification, {
    recipientCount: 4,
    title: 'Results published: Biology midterm',
    body: 'Dr. Amara Okafor published the results for Biology midterm. Your score and corrections are available.',
    targetUrl: `/student/results/${examId}`,
  })
  assert.equal(api.state.results.length, 0, 'reading the page writes nothing')
})

it('lists every blocker, and keeps open similar answers as a warning only', async (test) => {
  const api = await startApi(test, { status: 'closed', unconfirmedShort: true, missingGrade: true, openCases: 1, openPairs: 2 })
  const body: ResultsPublicationResponse = await (await api.publication()).json()
  assert.equal(body.canPublish, false)
  assert.deepEqual(
    body.checks.filter((check) => !check.complete).map((check) => [check.id, check.blocking]),
    [
      ['exam-in-review', true],
      ['grades-complete', true],
      ['short-answers-confirmed', true],
      ['integrity-cases-closed', true],
      ['similar-answers-reviewed', false],
    ],
  )
  // A Closed exam enters review by itself once grading is complete, so: plain label, no "Fix" link.
  assert.equal(checkOf(body, 'exam-in-review').label, 'Exam enters review when grading is complete')
  assert.equal(checkOf(body, 'exam-in-review').targetUrl, null)
  assert.equal(checkOf(body, 'short-answers-confirmed').label, 'Short answers reviewed (2/4)')
  assert.equal(checkOf(body, 'similar-answers-reviewed').label, 'Similar answers reviewed (2 pairs still open)')
  // No teacher integrity index exists (E20): the open cases are listed on the exam's grading overview.
  assert.equal(checkOf(body, 'integrity-cases-closed').targetUrl, `/teacher/exams/${examId}/grading`)

  const warningOnly = await startApi(test, { openPairs: 1 })
  assert.equal(((await (await warningOnly.publication()).json()) as ResultsPublicationResponse).canPublish, true)
})

it('counts a short answer waiting for the teacher as unconfirmed, not as missing a score', async (test) => {
  const api = await startApi(test, { status: 'closed', pendingShort: true })
  const body: ResultsPublicationResponse = await (await api.publication()).json()
  assert.equal(body.canPublish, false)
  assert.deepEqual(body.checks.filter((check) => !check.complete).map((check) => check.id), ['exam-in-review', 'short-answers-confirmed'])
  assert.equal(checkOf(body, 'grades-complete').label, 'Every answer has a score')
  assert.equal(checkOf(body, 'short-answers-confirmed').label, 'Short answers reviewed (2/3)')
})

it('publishes one frozen result per submitted attempt, audits it and notifies after the commit', async (test) => {
  const api = await startApi(test)
  const response = await api.publish()
  assert.equal(response.status, 200)
  const body: PublishResultsResponse = await response.json()
  assert.deepEqual({ ...body, publishedAt: undefined }, { publishedAt: undefined, resultCount: 4, notifiedCount: 4, alreadyPublished: false })

  const byAttempt = new Map(api.state.results.map((row) => [row.attemptId, row]))
  const pick = (index: number) => {
    const row = byAttempt.get(attempts[index]!)!
    return [row.studentId, row.totalScore, row.maxScore, row.penaltyPoints, row.finalScore, row.cancelled]
  }
  assert.deepEqual(pick(0), [students[0], 6, 7, 0, 6, false])
  assert.deepEqual(pick(1), [students[1], 3, 7, 2, 1, false])
  assert.deepEqual(pick(2), [students[2], 1, 7, 0, 0, true])
  assert.deepEqual(pick(3), [students[3], 1, 5, 0, 1, false], 'question pool: max from the attempt\'s own questions')
  assert.equal(byAttempt.has(attempts[4]!), false, 'a never-submitted attempt gets no result')
  assert.ok(api.state.results.every((row) => row.examId === examId && row.publishedAt.toISOString() === body.publishedAt))

  assert.equal(api.state.statusCalls, 1)
  assert.equal(api.state.locks, 1, 'the exam row is locked first')
  assert.equal(api.state.exam.status, 'results_published')
  assert.deepEqual(api.state.audits.map((audit) => [audit.action, audit.targetId, audit.actorId]), [
    ['grading.results_published', examId, teacherId],
  ])
  assert.deepEqual(api.state.notifications.map((n) => [n.category, n.type, n.targetUrl, [...n.userIds].sort()]), [
    ['result', 'results.published', `/student/results/${examId}`, students.slice(0, 4).sort()],
  ])
  assert.deepEqual(api.state.sent, [{ inTransaction: false, count: 4 }], 'the push happens once, after the commit')

  const page: ResultsPublicationResponse = await (await api.publication()).json()
  assert.equal(page.published, true)
  assert.equal(page.canPublish, false)
  assert.equal(page.publishedAt, body.publishedAt)
})

it('publishing twice keeps the first results and notifies nobody again', async (test) => {
  const api = await startApi(test)
  const first: PublishResultsResponse = await (await api.publish()).json()
  const response = await api.publish(teacherId, examId, { 'idempotency-key': 'retry-1' })
  assert.equal(response.status, 200)
  const second: PublishResultsResponse = await response.json()
  assert.deepEqual(second, { publishedAt: first.publishedAt, resultCount: 4, notifiedCount: 0, alreadyPublished: true })
  assert.equal(api.state.results.length, 4)
  assert.equal(api.state.audits.length, 1)
  assert.equal(api.state.notifications.length, 1)
  assert.equal(api.state.sent.length, 1)
  assert.equal(api.state.statusCalls, 1)
})

it('refuses to publish while something blocks it, and writes nothing', async (test) => {
  for (const options of [
    { status: 'closed' as const, missingGrade: true },
    { unconfirmedShort: true },
    { missingGrade: true },
    { openCases: 1 },
  ]) {
    const api = await startApi(test, options)
    const error = await assertError(await api.publish(), 409, 'CONFLICT')
    assert.match(error.message, /^Results cannot be published yet: /)
    assert.deepEqual([api.state.results.length, api.state.audits.length, api.state.sent.length, api.state.statusCalls], [0, 0, 0, 0])
  }
})

for (const status of ['published', 'open'] as const) {
  it(`refuses to publish an exam that is ${status}`, async (test) => {
    const api = await startApi(test, { status })
    await assertError(await api.publish(), 409, 'CONFLICT')
    assert.equal(api.state.results.length, 0)
  })
}

it('rolls everything back and notifies nobody when a step fails', async (test) => {
  const api = await startApi(test, { notifyFails: true })
  const response = await api.publish()
  assert.equal(response.status, 500)
  assert.deepEqual([api.state.results.length, api.state.audits.length, api.state.sent.length], [0, 0, 0])
  assert.equal(api.state.exam.status, 'in_review', 'the status change is rolled back too')
})

it('refuses publishing in a suspended organization', async (test) => {
  const api = await startApi(test, { suspended: true })
  await assertError(await api.publish(), 409, 'ORGANIZATION_SUSPENDED')
  assert.equal((await api.publication()).status, 200, 'reading still works')
  assert.equal(api.state.results.length, 0)
})

it('validates the exam id and the Idempotency-Key header', async (test) => {
  const api = await startApi(test)
  await assertError(await api.publication(teacherId, 'not-a-uuid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.publish(teacherId, 'not-a-uuid'), 422, 'VALIDATION_FAILED')
  const error = await assertError(await api.publish(teacherId, examId, { 'idempotency-key': 'x'.repeat(129) }), 422, 'VALIDATION_FAILED')
  assert.ok(error.fieldErrors['Idempotency-Key'])
  assert.equal(api.state.results.length, 0)
})

it('lets only the signed-in exam owner use the results routes', async (test) => {
  const api = await startApi(test)
  await assertError(await api.list(null), 401, 'UNAUTHENTICATED')
  await assertError(await api.list(studentId), 403, 'FORBIDDEN')
  await assertError(await api.list(adminId), 403, 'FORBIDDEN')
  for (const call of [api.publication, api.publish]) {
    await assertError(await call(null), 401, 'UNAUTHENTICATED')
    await assertError(await call(studentId), 403, 'FORBIDDEN')
    await assertError(await call(adminId), 403, 'FORBIDDEN')
    await assertError(await call(otherTeacherId), 404, 'NOT_FOUND')
    await assertError(await call(teacherId, randomUUID()), 404, 'NOT_FOUND')
  }
  assert.equal(api.state.results.length, 0)
})
