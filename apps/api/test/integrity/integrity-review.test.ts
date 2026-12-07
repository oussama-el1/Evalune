import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { Module, ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { EventEmitter2 } from '@nestjs/event-emitter'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { Request } from 'express'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import type { Prisma } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamLifecycleService } from '../../src/modules/exams/exam-lifecycle.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import type { FilesService } from '../../src/modules/files/files.service'
import { GradingService } from '../../src/modules/grading/grading.service'
import { IntegrityReportController } from '../../src/modules/integrity/integrity-report.controller'
import { IntegrityReportService } from '../../src/modules/integrity/integrity-report.service'
import { IntegrityReviewController } from '../../src/modules/integrity/integrity-review.controller'
import { IntegrityReviewService } from '../../src/modules/integrity/integrity-review.service'
import { SystemGateReadService } from '../../src/modules/integrity/system-gate-read.service'
import type { InvitationDeliveryService } from '../../src/modules/invitations/invitation-delivery.service'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { LocationGateReadService } from '../../src/modules/location/location-gate-read.service'
import { NotificationsService } from '../../src/modules/notifications/notifications.service'
import { RealtimeService } from '../../src/modules/notifications/realtime.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { UsersService } from '../../src/modules/users/users.service'

const teacherId = randomUUID()
const otherTeacherId = randomUUID()
const studentId = randomUUID()
const adminId = randomUUID()
const examId = randomUUID()
const organizationId = randomUUID()
const anotherOrganizationId = randomUUID()
const date = new Date('2026-10-01T12:00:00.000Z')
const indexPath = '/teacher/integrity'
const examPath = (id: string) => `/exams/${id}/integrity`

async function startApi(test: TestContext, prisma: PrismaService) {
  const audit = new AuditService(prisma)
  const exams = new ExamsService(prisma, audit)
  const notifications = new NotificationsService(prisma, new RealtimeService())
  const organizations = new OrganizationsService(prisma, exams, notifications)
  const invitations = new InvitationsService(prisma, {} as InvitationDeliveryService)
  const users = new UsersService(prisma, audit, {} as FilesService)
  const sessions = new ExamSessionsService(prisma, exams, new ExamLifecycleService(prisma, audit, new EventEmitter2()), organizations,
    invitations, new SystemGateReadService(), new LocationGateReadService(), audit)

  @Module({
    controllers: [IntegrityReviewController, IntegrityReportController],
    providers: [
      IntegrityReviewService,
      IntegrityReportService,
      LocationGateReadService,
      { provide: AuditService, useValue: audit },
      { provide: NotificationsService, useValue: notifications },
      { provide: PrismaService, useValue: prisma },
      { provide: ExamsService, useValue: exams },
      { provide: OrganizationsService, useValue: organizations },
      { provide: UsersService, useValue: users },
      { provide: ExamSessionsService, useValue: sessions },
      { provide: GradingService, useValue: {
        listSimilarityEvidenceForAttempt: GradingService.prototype.listSimilarityEvidenceForAttempt,
        readIntegrityScore: GradingService.prototype.readIntegrityScore.bind({ sessions, exams }),
      } },
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => {
          const id = req.headers['x-test-user']
          return typeof id === 'string' ? { userId: id } : null
        },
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
  return (path: string, userId: string | null = teacherId, body?: unknown) => {
    const headers = new Headers(userId ? { 'x-test-user': userId } : {})
    if (body === undefined) return fetch(`${url}/api/v1${path}`, { headers })
    headers.set('Content-Type', 'application/json')
    return fetch(`${url}/api/v1${path}`, { headers, method: 'POST', body: JSON.stringify(body) })
  }
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
}

it('checks roles and query parameters through the integrity overview HTTP routes', async (test) => {
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) => ({
        role: where.id === teacherId ? 'teacher' : where.id === adminId ? 'admin' : 'student',
        status: 'active', emailVerifiedAt: date, onboardedAt: date, deletedAt: null,
      }),
    },
    exam: { findUnique: async () => ({ id: examId, ownerId: teacherId, organizationId }) },
    membership: { findFirst: async () => ({ role: 'member' }) },
  } as unknown as PrismaService
  const get = await startApi(test, prisma)

  for (const path of [indexPath, examPath(examId)]) {
    await assertError(await get(path, null), 401, 'UNAUTHENTICATED')
    await assertError(await get(path, studentId), 403, 'FORBIDDEN')
    await assertError(await get(path, adminId), 403, 'FORBIDDEN')
    for (const query of [
      'page=0', 'page=1.5', 'page=1000001', 'pageSize=0', 'pageSize=101', 'pageSize=NaN', 'unexpected=1',
    ]) {
      await assertError(await get(`${path}?${query}`), 422, 'VALIDATION_FAILED')
    }
  }
  await assertError(await get(examPath('invalid')), 422, 'VALIDATION_FAILED')
})

it('returns 500 without exposing database errors when the integrity overview cannot load', async (test) => {
  const fail = async () => { throw new Error('Test database failure') }
  const prisma = {
    user: { findUnique: async () => ({ role: 'teacher', status: 'active', emailVerifiedAt: date, onboardedAt: date, deletedAt: null }) },
    exam: { findUnique: async () => ({ id: examId, ownerId: teacherId, organizationId }) },
    membership: { findFirst: async () => ({ role: 'member' }) },
    $transaction: fail,
    $queryRaw: fail,
  } as unknown as PrismaService
  const get = await startApi(test, prisma)
  for (const path of [indexPath, examPath(examId)]) {
    const response = await get(path)
    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' })
  }
})

// Match the opt-in database environment used by the integrity lock-order tests.
const databaseUrl = process.env.INTEGRITY_TEST_DATABASE_URL
it('returns owned summaries and reports and persists an integrity decision in PostgreSQL', {
  skip: !databaseUrl && 'Set INTEGRITY_TEST_DATABASE_URL to a migrated PostgreSQL test database',
  timeout: 30_000,
}, async (test) => {
  const db = new PrismaService(new ConfigService({ DATABASE_URL: databaseUrl }))
  const highMany = randomUUID()
  const tiedHigh = [randomUUID(), randomUUID()].sort()
  const mediumMany = randomUUID()
  const similarityOnly = randomUUID()
  const logOnly = randomUUID()
  const similarityExam = randomUUID()
  const emptyExam = randomUUID()
  const foreignExam = randomUUID()
  const noMembershipExam = randomUUID()
  const examIds = [examId, similarityExam, emptyExam, foreignExam, noMembershipExam]
  const organizationIds = [organizationId, anotherOrganizationId]
  const studentAttempts = [highMany, ...tiedHigh, mediumMany, similarityOnly, logOnly]
    .map((id, index) => ({ id, examId, studentId: index === 0 ? studentId : randomUUID() }))
  const nonOwnerAttempts = [foreignExam, noMembershipExam]
    .map((examId) => ({ examId, id: randomUUID(), studentId }))
  const secondaryAttempts = [
    { id: randomUUID(), examId: similarityExam, studentId },
    { id: randomUUID(), examId: similarityExam, studentId: randomUUID() },
    { id: randomUUID(), examId: emptyExam, studentId },
  ]
  const attempts = [...studentAttempts, ...secondaryAttempts, ...nonOwnerAttempts]
  const studentIds = [...new Set(attempts.map((attempt) => attempt.studentId))]
  const users = [
    { id: teacherId, name: 'Review teacher', role: 'teacher' },
    { id: otherTeacherId, name: 'Other teacher', role: 'teacher' },
    ...studentIds.map((id, index) => ({ id, name: `Review student ${index + 1}`, role: 'student' as const })),
  ] satisfies Pick<Prisma.UserCreateManyInput, 'id' | 'name' | 'role'>[]
  const questionIds = [randomUUID(), randomUUID(), randomUUID()]
  test.after(async () => {
    try {
      await db.$transaction([
        db.auditEvent.deleteMany({ where: { organizationId: { in: organizationIds } } }),
        db.notification.deleteMany({ where: { userId: { in: studentIds } } }),
        db.locationCheck.deleteMany({ where: { examId: { in: examIds } } }),
        db.integrityCase.deleteMany({ where: { examId: { in: examIds } } }),
        db.integrityDecision.deleteMany({ where: { examId: { in: examIds } } }),
        db.similarityPair.deleteMany({ where: { examId: { in: examIds } } }),
        db.integrityEvent.deleteMany({ where: { examId: { in: examIds } } }),
        db.answer.deleteMany({ where: { questionId: { in: questionIds } } }),
        db.question.deleteMany({ where: { id: { in: questionIds } } }),
        db.attempt.deleteMany({ where: { examId: { in: examIds } } }),
        db.exam.deleteMany({ where: { id: { in: examIds } } }),
        db.membership.deleteMany({ where: { organizationId: { in: organizationIds } } }),
        db.organization.deleteMany({ where: { id: { in: organizationIds } } }),
        db.user.deleteMany({ where: { id: { in: users.map(({ id }) => id) } } }),
      ])
    } finally {
      await db.$disconnect()
    }
  })
  await db.$transaction(async (tx) => {
    await tx.user.createMany({ data: users.map((user) => ({
      ...user, email: `${user.id}@example.test`, emailVerifiedAt: date, onboardedAt: date,
    })) })
    await tx.organization.createMany({ data: organizationIds.map((id) => ({ id, name: 'Integrity review test' })) })
    await tx.membership.createMany({ data: [
      { organizationId, userId: teacherId, role: 'owner' },
      { organizationId, userId: otherTeacherId, role: 'member' },
      { organizationId: anotherOrganizationId, userId: otherTeacherId, role: 'owner' },
    ] })
    await tx.exam.createMany({ data: [
      { id: examId, title: 'Review exam', organizationId, ownerId: teacherId, status: 'in_review', type: 'on_site' },
      { id: similarityExam, title: 'Similarity case only', organizationId, ownerId: teacherId, status: 'closed' },
      { id: emptyExam, title: 'No integrity alerts', organizationId, ownerId: teacherId, status: 'closed' },
      { id: foreignExam, title: 'Foreign exam', organizationId, ownerId: otherTeacherId, status: 'closed' },
      { id: noMembershipExam, title: 'Exam without membership', organizationId: anotherOrganizationId, ownerId: teacherId, status: 'closed' },
    ] })
    await tx.attempt.createMany({ data: attempts.map((attempt) => ({ ...attempt, status: 'submitted', submittedAt: date })) })
    const alerts: Prisma.IntegrityEventCreateManyInput[] = [
      { examId, attemptId: highMany, type: 'OUT_OF_AREA', severity: 'high', occurredAt: date, countsAsViolation: false },
      { examId, attemptId: highMany, type: 'TAB_HIDDEN', severity: 'medium', occurredAt: date, countsAsViolation: true },
      { examId, attemptId: tiedHigh[0], type: 'SECOND_SESSION', severity: 'high', occurredAt: date, countsAsViolation: false },
      { examId, attemptId: tiedHigh[1], type: 'OUT_OF_AREA', severity: 'high', occurredAt: date, countsAsViolation: false },
      { examId, attemptId: mediumMany, type: 'TAB_HIDDEN', severity: 'medium', occurredAt: date, countsAsViolation: true },
      { examId, attemptId: mediumMany, type: 'COPY_ATTEMPT', severity: 'medium', occurredAt: date, countsAsViolation: true },
      { examId, attemptId: mediumMany, type: 'WINDOW_BLUR', severity: 'low', occurredAt: date, countsAsViolation: true },
      // A higher-severity stored event that the alert policy excludes.
      { examId, attemptId: mediumMany, type: 'SECOND_SCREEN', severity: 'high', occurredAt: date, countsAsViolation: false },
      { examId, attemptId: logOnly, type: 'CONTEXT_MENU', severity: 'low', occurredAt: date, countsAsViolation: false },
      { examId: emptyExam, attemptId: secondaryAttempts[2].id, type: 'DISCONNECTED', severity: 'info', occurredAt: date, countsAsViolation: false },
      ...nonOwnerAttempts.map(({ id, examId }): Prisma.IntegrityEventCreateManyInput =>
        ({ examId, attemptId: id, type: 'TAB_HIDDEN', severity: 'medium', occurredAt: date, countsAsViolation: true })),
    ]
    await tx.integrityEvent.createMany({ data: alerts })
    await tx.locationCheck.create({ data: {
      attemptId: highMany, examId, kind: 'recheck', method: 'map_area', passed: false, distanceM: 200,
      failureReason: 'Recorded outside the exam area.', checkedAt: new Date(date.getTime() - 1000),
    } })
    await tx.integrityDecision.create({ data: {
      examId, attemptId: highMany, decision: 'penalty', penaltyPoints: 1.25, comment: 'Reviewed evidence', decidedById: teacherId,
    } })
    for (const [questionId, id, reviewedAttempt, pairedAttempt] of [
      [questionIds[0], examId, similarityOnly, logOnly],
      [questionIds[1], examId, highMany, logOnly],
      [questionIds[2], similarityExam, secondaryAttempts[0].id, secondaryAttempts[1].id],
    ]) {
      await tx.question.create({ data: { id: questionId, organizationId, ownerId: teacherId, type: 'short', text: 'Compare your reasoning.' } })
      const [answerAId, answerBId] = [randomUUID(), randomUUID()].sort()
      await tx.answer.createMany({ data: [
        { id: answerAId, questionId, attemptId: reviewedAttempt, text: 'First short answer.' },
        { id: answerBId, questionId, attemptId: pairedAttempt, text: 'A similar short answer.' },
      ] })
      const pair = await tx.similarityPair.create({
        data: { examId: id, questionId, answerAId, answerBId, score: 0.92, status: 'escalated', decidedAt: date },
        select: { id: true },
      })
      await tx.integrityCase.create({ data: { examId: id, attemptId: reviewedAttempt, source: 'similarity', similarityPairId: pair.id } })
    }
  })

  const get = await startApi(test, db)
  const summaryResponse = await get(indexPath)
  assert.equal(summaryResponse.status, 200)
  const { items: summaries, meta: summaryMeta } = await summaryResponse.json()
  assert.deepEqual(summaryMeta, { page: 1, pageSize: 25, total: 2, pageCount: 1 })
  assert.deepEqual(summaries.find(({ id }: { id: string }) => id === examId), {
    id: examId, title: 'Review exam', status: 'in_review', type: 'on_site', alertCount: 7, affectedAttemptCount: 5,
  })
  assert.deepEqual(summaries.find(({ id }: { id: string }) => id === similarityExam), {
    id: similarityExam, title: 'Similarity case only', status: 'closed', type: 'remote', alertCount: 0, affectedAttemptCount: 1,
  })
  for (const [page, id] of [[1, examId], [2, similarityExam]] as const) {
    const response = await get(`${indexPath}?page=${page}&pageSize=1`)
    assert.equal(response.status, 200)
    const summary = await response.json()
    assert.deepEqual(summary.items.map((item: { id: string }) => item.id), [id])
    assert.deepEqual(summary.meta, { page, pageSize: 1, total: 2, pageCount: 2 })
  }

  const attemptResponse = await get(examPath(examId))
  assert.equal(attemptResponse.status, 200)
  const { exam, items, meta } = await attemptResponse.json()
  assert.equal(exam.id, examId)
  assert.equal(exam.title, 'Review exam')
  assert.deepEqual(meta, { page: 1, pageSize: 25, total: 5, pageCount: 1 })
  assert.deepEqual(items.map(({ attemptId, highestSeverity, alertCount }: {
    attemptId: string; highestSeverity: string | null; alertCount: number
  }) => [attemptId, highestSeverity, alertCount]), [
    [highMany, 'high', 2], ...tiedHigh.map((id) => [id, 'high', 1]),
    [mediumMany, 'medium', 3], [similarityOnly, null, 0],
  ])
  assert.deepEqual(items[0].student, { id: studentId, name: 'Review student 1' })
  assert.equal(items[0].status, 'submitted')
  assert.deepEqual(items[0].decision, { decision: 'penalty', penaltyPoints: 1.25, comment: 'Reviewed evidence' })
  assert.equal(items.at(-1).decision, null)

  const page = await get(`${examPath(examId)}?page=2&pageSize=2`)
  assert.equal(page.status, 200)
  const paged = await page.json()
  assert.deepEqual(paged.items, items.slice(2, 4))
  assert.deepEqual(paged.meta, { page: 2, pageSize: 2, total: 5, pageCount: 3 })
  const lastPage = await get(`${examPath(examId)}?page=3&pageSize=2`)
  assert.equal(lastPage.status, 200)
  const last = await lastPage.json()
  assert.deepEqual(last.items, items.slice(4))
  assert.deepEqual(last.meta, { page: 3, pageSize: 2, total: 5, pageCount: 3 })
  const beyondLastPage = await get(`${examPath(examId)}?page=4&pageSize=2`)
  assert.equal(beyondLastPage.status, 200)
  const beyond = await beyondLastPage.json()
  assert.deepEqual(beyond.items, [])
  assert.deepEqual(beyond.meta, { page: 4, pageSize: 2, total: 5, pageCount: 3 })

  const empty = await get(examPath(emptyExam))
  assert.equal(empty.status, 200)
  const emptyPage = await empty.json()
  assert.deepEqual(emptyPage.items, [])
  assert.equal(emptyPage.meta.total, 0)
  assert.equal(emptyPage.meta.pageCount, 1)
  const emptyIndex = await get(`${indexPath}?page=3&pageSize=1`)
  assert.equal(emptyIndex.status, 200)
  const emptySummary = await emptyIndex.json()
  assert.deepEqual(emptySummary.items, [])
  assert.equal(emptySummary.meta.total, 2)

  await assertError(await get(examPath(examId), otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await get(examPath(noMembershipExam)), 404, 'NOT_FOUND')

  const reportPath = (id: string) => `/attempts/${id}/integrity-report`
  const evidence = await get(reportPath(highMany))
  assert.equal(evidence.status, 200)
  const report = await evidence.json()
  assert.equal(report.violationCount, 1)
  assert.equal(report.decisionUnavailableReason, 'decision_already_recorded')
  assert.deepEqual(report.decision, items[0].decision)
  assert.match(report.timeline[0].detail, /Failed.*200 m.*Recorded outside the exam area\./)
  assert.deepEqual(new Set(report.timeline.map(({ type }: { type: string }) => type)),
    new Set(['LOCATION_CHECK', 'OUT_OF_AREA', 'TAB_HIDDEN', 'SIMILAR_ANSWERS']))
  await assertError(await get(reportPath(highMany), otherTeacherId), 404, 'NOT_FOUND')

  const submittedDecision = { decision: 'accept', comment: 'Reviewed the stored comparison.' }
  const decisionPath = `/attempts/${similarityOnly}/integrity-decision`
  const before = await get(reportPath(similarityOnly))
  assert.equal(before.status, 200)
  assert.equal((await before.json()).canRecordDecision, true)
  const response = await get(decisionPath, teacherId, submittedDecision)
  assert.equal(response.status, 200)
  const saved = await response.json()
  assert.deepEqual(saved, { ...submittedDecision, penaltyPoints: null })
  const after = await get(reportPath(similarityOnly))
  assert.equal(after.status, 200)
  assert.deepEqual((await after.json()).decision, saved)
  assert.equal(await db.integrityCase.count({ where: { attemptId: similarityOnly, status: 'resolved' } }), 1)
  assert.equal(await db.auditEvent.count({ where: { targetId: similarityOnly, action: 'integrity.decision_recorded' } }), 1)
  assert.equal(await db.notification.count({ where: {
    userId: studentAttempts.find(({ id }) => id === similarityOnly)!.studentId, type: 'exam.review_updated',
  } }), 1)
})
