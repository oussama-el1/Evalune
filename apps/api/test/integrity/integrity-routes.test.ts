import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { Global, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { IntegrityEventType, type IntegrityEventResponse } from '@evalune/contracts'
import { ATTEMPT_SUBMITTED, INTEGRITY_ALERT, type AttemptSubmitted, type IntegrityAlert } from '../../src/common/events'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import { Prisma, type AttemptStatus, type IntegrityPolicy, type SubmitReason } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { AttemptTransitionsService } from '../../src/modules/exam-sessions/attempt-transitions.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { GradingService } from '../../src/modules/grading/grading.service'
import { IntegrityAttemptsController } from '../../src/modules/integrity/integrity-attempts.controller'
import { IntegrityController } from '../../src/modules/integrity/integrity.controller'
import { IntegrityReportController } from '../../src/modules/integrity/integrity-report.controller'
import { IntegrityReportService } from '../../src/modules/integrity/integrity-report.service'
import { IntegrityService } from '../../src/modules/integrity/integrity.service'
import { MAX_COUNTED_EVENTS_PER_ATTEMPT, MAX_LOGGED_EVENTS_PER_ATTEMPT } from '../../src/modules/integrity/utils/integrity-event-rules'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { AttemptLocationController } from '../../src/modules/location/attempt-location.controller'
import { LocationGateReadService } from '../../src/modules/location/location-gate-read.service'
import { LocationService } from '../../src/modules/location/location.service'
import { NotificationsService } from '../../src/modules/notifications/notifications.service'
import { RealtimeService } from '../../src/modules/notifications/realtime.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { UsersService } from '../../src/modules/users/users.service'
import type { Request } from 'express'
import { EXAM_CONNECTION_OWNERSHIP } from '../../src/modules/exam-sessions/attempt-connection-proof'

const studentId = randomUUID()
const teacherId = randomUUID()
const otherTeacherId = randomUUID()
const otherStudentId = randomUUID()
const adminId = randomUUID()
const attemptId = randomUUID()
const examId = randomUUID()
const organizationId = randomUUID()
const date = new Date('2026-10-01T12:00:00.000Z')
const strictPolicy: IntegrityPolicy = {
  id: randomUUID(),
  examId,
  securityLevel: 'strict',
  violationRule: 'lock_after',
  violationThreshold: 3,
  createdAt: date,
  updatedAt: date,
}

function event(type: IntegrityEventType = IntegrityEventType.TAB_HIDDEN) {
  return { clientEventId: randomUUID(), type, occurredAt: date.toISOString() }
}

type StoredEvent = Prisma.IntegrityEventCreateManyInput & { id: string }
type StoredNotification = Prisma.NotificationCreateManyInput & { id: string; createdAt: Date }
type AttemptState = {
  status: AttemptStatus
  submittedAt: Date | null
  submitReason: SubmitReason | null
  lockedAt: Date | null
  lockReason: string | null
}
type AttemptFixtureOptions = {
  policy?: IntegrityPolicy | null
  active?: boolean
  invitation?: boolean
  expired?: boolean
  onSite?: boolean
  inReview?: boolean
  resultsPublished?: boolean
  suspended?: boolean
}

type StoredDecision = Omit<CreateDecision['data'], 'penaltyPoints'> & { penaltyPoints: Prisma.Decimal | null }
type CreateDecision = { data: {
  attemptId: string
  examId: string
  decidedById: string
  decision: 'accept' | 'penalty' | 'cancel'
  penaltyPoints: number | null
  comment: string
} }

async function startApi(
  test: TestContext,
  options: AttemptFixtureOptions = {},
) {
  const submitted = options.inReview || options.resultsPublished
  const organizationStatus = options.suspended ? 'suspended' : 'active'
  const state = {
    attempt: {
      status: submitted ? 'submitted' : options.active === false ? 'ready' : 'in_progress',
      submittedAt: submitted ? date : null,
      submitReason: null,
      lockedAt: null,
      lockReason: null,
    } as AttemptState,
    answers: [] as (Omit<AttemptSubmitted['answers'][number], 'answerId'> & { id: string })[],
    audits: [] as Prisma.AuditEventUncheckedCreateInput[],
    events: [] as StoredEvent[],
    locationChecks: [] as Prisma.LocationCheckUncheckedCreateInput[],
    similarityMatches: [] as { id: string; createdAt: Date; score: Prisma.Decimal; status: 'escalated' }[],
    notifications: [] as StoredNotification[],
    decision: null as StoredDecision | null,
    openCases: 1,
    escalatedToAdminAt: null as Date | null,
    failCommit: false,
    membershipRevoked: false,
    inTransaction: false,
  }
  const exam = {
    id: examId,
    title: 'Biology midterm',
    status: options.resultsPublished ? 'results_published' : options.inReview ? 'in_review' : 'open',
    archivedAt: null,
    ownerId: teacherId,
    organizationId,
    windowStartsAt: new Date(Date.now() - 60_000),
    windowEndsAt: new Date(Date.now() + 60_000),
    type: options.onSite ? 'on_site' : 'remote',
    locationRule: options.onSite ? {
      mapEnabled: true, centerLat: 0, centerLng: 0, radiusM: 100,
      networkEnabled: false, roomCodeEnabled: false,
    } : null,
    integrityPolicy: options.policy === undefined ? strictPolicy : options.policy,
    attempts: [{ id: attemptId }],
    invitations: [{ status: 'joined' }],
  }
  const endsAt = new Date(Date.now() + (options.expired ? -60_000 : 60_000))
  const caseId = randomUUID()
  const attempt = {
    id: attemptId,
    examId,
    studentId,
    endsAt,
    exam,
  }
  const alerts: IntegrityAlert[] = []
  const submissions: AttemptSubmitted[] = []
  const notificationRecipients: string[] = []

  const findAttempt = ({ where }: { where: Prisma.AttemptWhereUniqueInput }, current: AttemptState) =>
    where.id === attemptId && (where.studentId === undefined || where.studentId === studentId)
      ? { ...attempt, ...current }
      : null
  let activeTransaction: unknown
  let nextLock: 'exam' | 'organization' | 'invitation' | 'attempt' | 'done' = 'exam'
  const prisma = {
    attempt: {
      findUnique: async (query: { where: Prisma.AttemptWhereUniqueInput }) => findAttempt(query, state.attempt),
      findFirst: async (query: { where: Prisma.AttemptWhereUniqueInput }) => findAttempt(query, state.attempt),
    },
    exam: {
      findUnique: async ({ where }: { where: Prisma.ExamWhereUniqueInput }) =>
        where.id === examId ? exam : null,
    },
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
      const nextAttempt = { ...state.attempt }
      const audits = [...state.audits]
      const events = [...state.events]
      const locationChecks = [...state.locationChecks]
      const notifications = [...state.notifications]
      let decision = state.decision
      let openCases = state.openCases
      let escalatedToAdminAt = state.escalatedToAdminAt
      const integrityCase = () => ({ id: caseId, source: 'manual', status: 'open', escalatedToAdminAt })
      const transaction = {
        $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
          const sql = strings.join('?').replace(/"/g, '').replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim()
          if (/^SELECT id FROM exams WHERE id = \?::uuid FOR UPDATE$/i.test(sql)) {
            assert.equal(nextLock, 'exam')
            assert.deepEqual(values, [examId])
            nextLock = 'organization'
            return [{ id: examId }]
          }
          if (sql === 'SELECT id, status FROM organizations WHERE id = ?::uuid AND deleted_at IS NULL FOR SHARE') {
            assert.equal(nextLock, 'organization')
            assert.deepEqual(values, [organizationId])
            return [{ id: organizationId, status: organizationStatus }]
          }
          if (sql === 'SELECT role FROM memberships WHERE organization_id = ?::uuid AND user_id = ?::uuid FOR SHARE') {
            assert.equal(nextLock, 'organization')
            assert.deepEqual(values, [organizationId, teacherId])
            nextLock = 'attempt'
            return state.membershipRevoked ? [] : [{ role: 'member' }]
          }
          if (sql === 'SELECT id FROM organizations WHERE id = ?::uuid FOR SHARE') {
            assert.equal(state.inTransaction, true)
            assert.equal(transaction, activeTransaction)
            assert.equal(nextLock, 'organization')
            assert.deepEqual(values, [organizationId])
            nextLock = 'invitation'
            return [{ id: organizationId }]
          }
          if (/^SELECT (?:id, )?status(?:, ends_at(?: AS endsAt)?)?(?:, submitted_at AS submittedAt)? FROM attempts WHERE id = \?::uuid AND student_id = \?::uuid(?: AND exam_id = \?::uuid)? FOR UPDATE$/i.test(sql)) {
            assert.equal(nextLock, 'attempt')
            const keys = sql.includes('AND exam_id') ? [attemptId, studentId, examId] : [attemptId, studentId]
            assert.deepEqual(values, keys)
            nextLock = 'done'
            return [{ ...attempt, ...nextAttempt, ends_at: endsAt }]
          }
          if (/^SELECT clock_timestamp\(\) AS now$/i.test(sql)) return [{ now: new Date() }]
          if (sql === 'SELECT id FROM attempts WHERE id = ?::uuid AND exam_id = ?::uuid FOR UPDATE') {
            assert.equal(nextLock, 'attempt')
            assert.deepEqual(values, [attemptId, examId])
            nextLock = 'done'
            return [{ id: attemptId }]
          }
          throw new Error(`Unexpected transaction SQL: ${sql}`)
        },
        attempt: {
          findFirst: async ({ where }: { where: Prisma.AttemptWhereInput }) =>
            where.id === attemptId && nextAttempt.submittedAt ? { studentId, attemptQuestions: [], answers: [] } : null,
          findUnique: async (query: { where: Prisma.AttemptWhereUniqueInput }) => findAttempt(query, nextAttempt),
          updateManyAndReturn: async ({ where, data }: {
            where: { id: string; status: AttemptStatus | { in: AttemptStatus[] }; submittedAt: null }
            data: Partial<AttemptState>
          }) => {
            const allowedStatuses = typeof where.status === 'string' ? [where.status] : where.status.in
            if (where.id !== attemptId || !allowedStatuses.includes(nextAttempt.status) ||
                nextAttempt.submittedAt !== where.submittedAt) return []
            Object.assign(nextAttempt, data)
            return [{ ...attempt, ...nextAttempt }]
          },
        },
        exam: {
          findUnique: prisma.exam.findUnique,
          findMany: async ({ where }: { where: { ownerId: string; id: { in: string[] } } }) => {
            if (where.ownerId !== teacherId || !where.id.in.includes(examId)) return []
            const { id, title, organizationId, status, type, windowStartsAt, windowEndsAt } = exam
            return [{ id, title, organizationId, status, type, code: null, windowStartsAt, windowEndsAt }]
          },
          findUniqueOrThrow: async () => exam,
        },
        organization: {
          findFirst: async ({ where }: { where: Prisma.OrganizationWhereInput }) => {
            assert.deepEqual(where, { id: organizationId, deletedAt: null })
            return { id: organizationId, name: 'Biology department', status: organizationStatus }
          },
        },
        integrityPolicy: {
          findUnique: async ({ where }: { where: { examId: string } }) =>
            where.examId === examId ? exam.integrityPolicy : null,
        },
        locationRule: {
          findUnique: async ({ where }: { where: { examId: string } }) =>
            where.examId === examId ? exam.locationRule : null,
        },
        answer: { findMany: async () => state.answers },
        attemptResult: { findUnique: async () => options.resultsPublished
          ? { totalScore: new Prisma.Decimal(8), maxScore: new Prisma.Decimal(10) }
          : null },
        attemptQuestion: { findMany: async () => [] },
        similarityPair: { findMany: async () => state.similarityMatches },
        integrityDecision: {
          findUnique: async () => decision,
          create: async ({ data }: CreateDecision) => {
            assert.equal(nextLock, 'done')
            assert.equal(decision, null)
            decision = { ...data, penaltyPoints: data.penaltyPoints === null ? null : new Prisma.Decimal(data.penaltyPoints) }
            return decision
          },
        },
        integrityCase: {
          findMany: async () => [integrityCase()],
          findFirst: async ({ where }: { where: Prisma.IntegrityCaseWhereInput }) =>
            where.id === caseId && where.attemptId === attemptId && where.examId === examId ? integrityCase() : null,
          updateManyAndReturn: async ({ where, data }: {
            where: Prisma.IntegrityCaseWhereInput
            data: { escalatedToAdminAt: Date }
          }) => {
            assert.equal(state.inTransaction, true)
            assert.equal(where.escalatedToAdminAt, null)
            if (where.id !== caseId || where.attemptId !== attemptId || where.examId !== examId || escalatedToAdminAt) return []
            escalatedToAdminAt = data.escalatedToAdminAt
            return [integrityCase()]
          },
          updateMany: async ({ where }: { where: { attemptId: string; status: string } }) => {
            assert.deepEqual(where, { examId, attemptId, status: 'open' })
            const count = openCases
            openCases = 0
            return { count }
          },
        },
        auditEvent: {
          create: async ({ data }: { data: Prisma.AuditEventUncheckedCreateInput }) => {
            audits.push(data)
            return { id: randomUUID() }
          },
        },
        integrityEvent: {
          count: async ({ where }: { where: { countsAsViolation?: boolean; type?: { in: string[] } } }) =>
            events.filter((row) =>
              (where.countsAsViolation === undefined || row.countsAsViolation === where.countsAsViolation) &&
              (!where.type || where.type.in.includes(row.type)),
            ).length,
          findMany: async ({ where }: { where: { attemptId: string; clientEventId?: { in: string[] } } }) =>
            events.filter((row) => row.attemptId === where.attemptId &&
              (!where.clientEventId || (row.clientEventId && where.clientEventId.in.includes(row.clientEventId)))),
          createManyAndReturn: async ({ data }: { data: Prisma.IntegrityEventCreateManyInput[] }) =>
            data.map(saveEvent),
          create: async ({ data }: { data: Prisma.IntegrityEventCreateManyInput }) => saveEvent(data),
        },
        locationCheck: {
          findMany: async ({ where }: { where: { attemptId: string; examId: string } }) =>
            locationChecks.filter((row) => row.attemptId === where.attemptId && row.examId === where.examId),
          count: async () => locationChecks.length,
          create: async ({ data }: { data: Prisma.LocationCheckUncheckedCreateInput }) => {
            locationChecks.push(data)
            return { ...data, id: randomUUID() }
          },
        },
        notification: {
          createManyAndReturn: async ({ data }: { data: Prisma.NotificationCreateManyInput[] }) => {
            const rows = data.map((row) => ({ ...row, id: randomUUID(), createdAt: date, readAt: null }))
            notifications.push(...rows)
            return rows
          },
        },
      }
      function saveEvent(data: Prisma.IntegrityEventCreateManyInput): StoredEvent {
        const row = { ...data, id: randomUUID() }
        events.push(row)
        return row
      }
      state.inTransaction = true
      activeTransaction = transaction
      nextLock = 'exam'
      try {
        const result = await run(transaction)
        if (state.failCommit) throw new Error('Test transaction failed')
        state.attempt = nextAttempt
        state.audits = audits
        state.events = events
        state.locationChecks = locationChecks
        state.notifications = notifications
        state.decision = decision
        state.openCases = openCases
        state.escalatedToAdminAt = escalatedToAdminAt
        return result
      } finally {
        activeTransaction = undefined
        state.inTransaction = false
      }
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
    controllers: [IntegrityController, IntegrityAttemptsController, AttemptLocationController, IntegrityReportController],
    providers: [
      IntegrityService,
      IntegrityReportService,
      LocationService,
      LocationGateReadService,
      ExamsService,
      AttemptTransitionsService,
      { provide: ExamSessionsService, useValue: {
        readIntegrityAttempt: ExamSessionsService.prototype.readIntegrityAttempt,
        lockAttemptForIntegrityDecision: ExamSessionsService.prototype.lockAttemptForIntegrityDecision,
        getAttemptAccess: async (id: string, ownerId: string) => findAttempt({ where: { id, studentId: ownerId } }, state.attempt),
      } satisfies Pick<ExamSessionsService, 'getAttemptAccess' | 'readIntegrityAttempt' | 'lockAttemptForIntegrityDecision'> },
      { provide: GradingService, useValue: {
        listSimilarityEvidenceForAttempt: GradingService.prototype.listSimilarityEvidenceForAttempt,
        readIntegrityScore: GradingService.prototype.readIntegrityScore.bind({
          sessions: { readSubmittedAttemptScoreInputs: ExamSessionsService.prototype.readSubmittedAttemptScoreInputs },
        }),
      } satisfies Pick<GradingService, 'listSimilarityEvidenceForAttempt' | 'readIntegrityScore'> },
      NotificationsService,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: EXAM_CONNECTION_OWNERSHIP, useValue: { assertOwnership: () => {} } },
      { provide: OrganizationsService, useValue: {
        lockForAttempt: OrganizationsService.prototype.lockForAttempt,
        assertPublicationAccess: OrganizationsService.prototype.assertPublicationAccess,
        assertActiveForAttempt: OrganizationsService.prototype.assertActiveForAttempt,
        requireWritable: OrganizationsService.prototype.requireWritable,
        requireExisting: OrganizationsService.prototype.requireExisting,
      } },
      { provide: InvitationsService, useValue: {
        lockForAttempt: InvitationsService.prototype.lockForAttempt,
        findForStudent: async () => options.invitation === false ? null : { id: randomUUID(), status: 'joined' },
        assertEligibleAndLock: async (tx: unknown, actualExamId: string, actualStudentId: string) => {
          assert.equal(state.inTransaction, true)
          assert.equal(tx, activeTransaction)
          assert.equal(actualExamId, examId)
          assert.equal(actualStudentId, studentId)
          assert.equal(nextLock, 'invitation')
          nextLock = 'attempt'
        },
      } },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => req.headers['x-test-user']
          ? { userId: req.headers['x-test-user'] }
          : null,
      } },
      { provide: UsersService, useValue: {
        getSummaries: async () => [{ id: studentId, name: 'Biology student' }],
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : userId === teacherId || userId === otherTeacherId ? 'teacher' : 'student',
          status: 'active',
          emailVerified: true,
          onboarded: true,
          deleted: false,
        }),
      } },
      { provide: RealtimeService, useValue: {
        push: (deliveries: { userId: string; item: { id: string } }[]) => {
          assert.equal(state.inTransaction, false)
          for (const { userId, item } of deliveries) {
            assert.ok(state.notifications.some(({ id }) => id === item.id))
            notificationRecipients.push(userId)
          }
        },
      } },
    ],
  })
  class TestModule {}

  const app = await NestFactory.create<NestExpressApplication>(TestModule, { logger: false, abortOnError: false })
  test.after(() => app.close())
  app.get(EventEmitter2).on(INTEGRITY_ALERT, (alert: IntegrityAlert) => {
    assert.equal(state.inTransaction, false)
    assert.ok(state.events.length > 0)
    alerts.push(alert)
  })
  app.get(EventEmitter2).on(ATTEMPT_SUBMITTED, (submission: AttemptSubmitted) => {
    assert.equal(state.inTransaction, false)
    assert.equal(state.attempt.submittedAt, submission.submittedAt)
    submissions.push(submission)
  })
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

  const authHeaders = (userId: string | null): Record<string, string> =>
    userId ? { 'x-test-user': userId } : {}
  const post = (route: string, body: unknown, userId: string | null = studentId, id: string = attemptId) =>
    fetch(`${url}/api/v1/attempts/${id}/${route}`, {
      method: 'POST',
      headers: { ...authHeaders(userId), 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  return {
    state,
    alerts,
    submissions,
    notificationRecipients,
    escalate: (userId: string | null = teacherId, id: string = caseId) =>
      post(`integrity-cases/${id}/escalate`, {}, userId),
    getReport: (userId: string | null = teacherId, id: string = attemptId) =>
      fetch(`${url}/api/v1/attempts/${id}/integrity-report`, { headers: authHeaders(userId) }),
    recordDecision: (body: unknown, userId: string | null = teacherId, id: string = attemptId) =>
      post('integrity-decision', body, userId, id),
    post: (body: unknown, userId: string | null = studentId) =>
      post('integrity-events', body, userId),
    recheck: (body: unknown) => post('location-recheck', body),
    getPolicy: (userId: string | null = studentId, id: string = examId) =>
      fetch(`${url}/api/v1/exams/${id}/integrity-policy`, { headers: authHeaders(userId) }),

  }
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
}

it('loads the report timeline and policy for the exam owner', async (test) => {
  const api = await startApi(test, { inReview: true })
  const eventId = randomUUID()
  const uncountedEventId = randomUUID()
  const locationId = randomUUID()
  const similarityId = randomUUID()
  const checkedAt = new Date(date.getTime() - 1000)
  const comparedAt = new Date(date.getTime() + 1000)
  api.state.events = [{
    id: eventId, attemptId, examId, type: 'TAB_HIDDEN', severity: 'medium',
    occurredAt: date, durationMs: 1300, countsAsViolation: true,
  }, {
    id: uncountedEventId, attemptId, examId, type: 'CONTEXT_MENU', severity: 'info',
    occurredAt: new Date(date.getTime() + 500), durationMs: null, countsAsViolation: false,
  }]
  api.state.locationChecks = [{
    id: locationId, attemptId, examId, method: 'map_area', kind: 'initial', passed: true,
    checkedAt, distanceM: 10,
  }]
  api.state.similarityMatches = [{
    id: similarityId, createdAt: comparedAt, score: new Prisma.Decimal('0.91'), status: 'escalated',
  }]
  const response = await api.getReport()
  assert.equal(response.status, 200)
  const report = await response.json()
  assert.equal(report.exam.id, examId)
  assert.deepEqual(report.student, { id: studentId, name: 'Biology student' })
  assert.equal(report.status, 'submitted')
  assert.equal(report.violationCount, 1)
  assert.deepEqual(report.timeline.map(({ id, type, occurredAt, severity, durationMs }: Record<string, unknown>) =>
    ({ id, type, occurredAt, severity, durationMs })), [
    { id: locationId, type: 'LOCATION_CHECK', occurredAt: checkedAt.toISOString(), severity: null, durationMs: null },
    { id: eventId, type: 'TAB_HIDDEN', occurredAt: date.toISOString(), severity: 'medium', durationMs: 1300 },
    { id: uncountedEventId, type: 'CONTEXT_MENU', occurredAt: new Date(date.getTime() + 500).toISOString(), severity: 'info', durationMs: null },
    { id: similarityId, type: 'SIMILAR_ANSWERS', occurredAt: comparedAt.toISOString(), severity: null, durationMs: null },
  ])
  assert.match(report.timeline[0].detail, /Passed.*10 m/)
  assert.match(report.timeline[3].detail, /91% match.*escalated/)
  assert.equal(report.timeline[1].countsAsViolation, true)
  assert.equal(report.timeline[2].countsAsViolation, false)
  assert.equal(Object.hasOwn(report.timeline[0], 'countsAsViolation'), false)
  assert.equal(Object.hasOwn(report.timeline[3], 'countsAsViolation'), false)
  assert.equal(report.policy.securityLevel, 'strict')
  assert.equal(report.score, null)
  assert.equal(report.decision, null)
  assert.equal(report.canRecordDecision, true)
  assert.equal(report.decisionUnavailableReason, null)
})

for (const input of [
  { decision: 'accept', comment: 'Reviewed the timeline' },
  { decision: 'penalty', penaltyPoints: 2.5, comment: '  Reviewed the repeated violations  ' },
  { decision: 'cancel', comment: 'Reviewed the supporting evidence' },
] as const) {
  it(`records an integrity decision to ${input.decision} and returns it on reload and retry`, async (test) => {
    const api = await startApi(test, { inReview: true })
    const expected = {
      decision: input.decision,
      penaltyPoints: 'penaltyPoints' in input ? input.penaltyPoints : null,
      comment: input.comment.trim(),
    }
    for (const body of [input, { ...input, comment: expected.comment }]) {
      const response = await api.recordDecision(body)
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), expected)
    }
    assert.equal(api.state.decision?.decidedById, teacherId)
    assert.equal(api.state.openCases, 0)
    assert.equal(api.state.audits.length, 1)
    assert.equal(api.state.audits[0].action, 'integrity.decision_recorded')
    assert.equal(api.state.audits[0].targetId, attemptId)
    assert.deepEqual(api.notificationRecipients, [studentId])
    assert.equal(api.state.notifications.length, 1)
    const [notification] = api.state.notifications
    assert.equal(notification.userId, studentId)
    assert.equal(notification.type, 'exam.review_updated')
    assert.equal(notification.category, 'update')
    assert.equal(notification.title, 'Exam review updated')
    assert.equal(notification.body, 'Your teacher updated an exam review. The outcome will be available when results are published.')
    assert.equal(notification.payload, undefined)
    assert.equal(notification.targetUrl, null)
    const report = await api.getReport()
    assert.equal(report.status, 200)
    const saved = await report.json()
    assert.deepEqual(saved.decision, expected)
    assert.equal(saved.canRecordDecision, false)
    assert.equal(saved.decisionUnavailableReason, 'decision_already_recorded')

    await assertError(await api.recordDecision({ ...input, comment: 'Different reason' }), 409, 'CONFLICT')
    assert.equal(api.state.decision?.comment, expected.comment)
    assert.equal(api.state.audits.length, 1)
    assert.deepEqual(api.notificationRecipients, [studentId])
    assert.equal(api.state.notifications.length, 1)
  })
}

it('escalates an owned case once and rejects unauthorized or invalid requests', async (test) => {
  const api = await startApi(test, { inReview: true })
  await assertError(await api.escalate(null), 401, 'UNAUTHENTICATED')
  await assertError(await api.escalate(studentId), 403, 'FORBIDDEN')
  await assertError(await api.escalate(otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.escalate(teacherId, 'invalid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.escalate(teacherId, randomUUID()), 404, 'NOT_FOUND')
  const response = await api.escalate()
  const saved = await response.json()
  assert.equal(response.status, 200, JSON.stringify(saved))
  assert.equal(saved.escalatedToAdminAt, api.state.escalatedToAdminAt?.toISOString())
  assert.ok(saved.escalatedToAdminAt)
  const retry = await api.escalate()
  assert.equal(retry.status, 200)
  assert.deepEqual(await retry.json(), saved)
  assert.equal(api.state.audits.filter((item) => item.action === 'integrity.case_escalated').length, 1)
})

it('requires authentication, a teacher role, and exam ownership on both report routes', async (test) => {
  const api = await startApi(test, { inReview: true })
  const decision = { decision: 'accept' }
  for (const [userId, status, code] of [
    [null, 401, 'UNAUTHENTICATED'],
    [studentId, 403, 'FORBIDDEN'],
    [adminId, 403, 'FORBIDDEN'],
    [otherTeacherId, 404, 'NOT_FOUND'],
  ] as const) {
    await assertError(await api.getReport(userId), status, code)
    await assertError(await api.recordDecision(decision, userId), status, code)
  }
  assert.equal(api.state.decision, null)
})

it('returns 422 for malformed attempt IDs and invalid decision bodies', async (test) => {
  const api = await startApi(test, { inReview: true })
  await assertError(await api.getReport(teacherId, 'invalid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.recordDecision({ decision: 'accept' }, teacherId, 'invalid'), 422, 'VALIDATION_FAILED')
  for (const body of [
    {}, { decision: 'ignore' }, { decision: 'accept', penaltyPoints: 1 },
    { decision: 'cancel', comment: ' ' }, { decision: 'penalty', comment: 'Required points' },
    { decision: 'penalty', penaltyPoints: 1 },
    ...[0, 10000, 0.123, '2', null].map((penaltyPoints) => ({ decision: 'penalty', penaltyPoints, comment: 'Reviewed' })),
    { decision: 'accept', comment: null }, { decision: 'accept', comment: 'a'.repeat(2001) },
    { decision: 'accept', extra: true },
  ]) {
    await assertError(await api.recordDecision(body), 422, 'VALIDATION_FAILED')
  }
  assert.equal(api.state.decision, null)
  assert.deepEqual(api.state.audits, [])
})

it('allows a report read and returns 409 for a decision while the exam is open', async (test) => {
  const api = await startApi(test)
  const response = await api.getReport()
  assert.equal(response.status, 200)
  const report = await response.json()
  assert.equal(report.canRecordDecision, false)
  assert.equal(report.decisionUnavailableReason, 'exam_not_in_review')
  await assertError(await api.recordDecision({ decision: 'accept' }), 409, 'CONFLICT')
  assert.equal(api.state.decision, null)
})

for (const [state, options, code, reason] of [
  ['the results are published', { resultsPublished: true }, 'CONFLICT', 'results_published'],
  ['the organization is suspended', { inReview: true, suspended: true }, 'ORGANIZATION_SUSPENDED', 'organization_suspended'],
] as const) {
  it(`allows a report read and blocks a decision when ${state}`, async (test) => {
    const api = await startApi(test, options)
    const response = await api.getReport()
    assert.equal(response.status, 200)
    const report = await response.json()
    assert.equal(report.canRecordDecision, false)
    assert.equal(report.decisionUnavailableReason, reason)
    assert.deepEqual(report.score, 'resultsPublished' in options ? { total: 8, max: 10 } : null)
    await assertError(await api.recordDecision({ decision: 'accept' }), 409, code)
    assert.equal(api.state.decision, null)
    assert.deepEqual(api.state.audits, [])
    assert.deepEqual(api.notificationRecipients, [])
  })
}

it('returns 500 on transaction failure and rolls back the integrity decision, case and audit', async (test) => {
  const api = await startApi(test, { inReview: true })
  api.state.failCommit = true
  await assertError(await api.getReport(), 500, 'INTERNAL_ERROR')
  await assertError(await api.recordDecision({ decision: 'accept' }), 500, 'INTERNAL_ERROR')
  assert.equal(api.state.decision, null)
  assert.equal(api.state.openCases, 1)
  assert.deepEqual(api.state.audits, [])
  assert.deepEqual(api.state.notifications, [])
  assert.deepEqual(api.notificationRecipients, [])
  api.state.failCommit = false
  const response = await api.recordDecision({ decision: 'accept' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { decision: 'accept', penaltyPoints: null, comment: '' })
})

it('uses the cumulative violation count, recovers retry warnings, and delivers only new alerts', async (test) => {
  const api = await startApi(test)
  const first = event()
  const second = event()
  const third = {
    ...event(IntegrityEventType.WINDOW_BLUR),
    durationMs: 10_001,
    details: { tabStayedVisible: true },
  }
  const post = async (input: unknown): Promise<IntegrityEventResponse> => {
    const response = await api.post({ events: [input] })
    const body = await response.json()
    assert.equal(response.status, 200, JSON.stringify(body))
    return body
  }

  const loggedOnly = await post(event(IntegrityEventType.CONTEXT_MENU))
  assert.deepEqual(loggedOnly, { attemptId, attemptStatus: 'in_progress', violationCount: 0, warningsRemaining: 3, warnings: [] })
  const firstWarning = await post(first)
  const secondWarning = await post(second)
  assert.deepEqual(await post(second), secondWarning)
  assert.equal(api.notificationRecipients.length, 0)
  assert.equal(api.state.notifications.length, 0)
  const thirdWarning = await post(third)
  assert.deepEqual([firstWarning, secondWarning, thirdWarning].map((result) => result.violationCount), [1, 2, 3])
  assert.deepEqual([firstWarning, secondWarning, thirdWarning].map((result) => result.warningsRemaining), [2, 1, 0])
  assert.deepEqual(firstWarning.warnings, [{
    eventId: api.state.events.find((row) => row.clientEventId === first.clientEventId)?.id,
    type: 'TAB_HIDDEN',
    message: 'You switched away from the exam tab. Stay on the exam tab.',
  }])
  assert.deepEqual(api.alerts.map((alert) => alert.violationCount), [1, 2, 3])
  assert.deepEqual(api.alerts[0], {
    attemptId, examId, type: 'TAB_HIDDEN', severity: 'medium', occurredAt: date, violationCount: 1,
  })
  assert.deepEqual(api.notificationRecipients, [teacherId])
  assert.deepEqual(api.state.notifications[0].payload, {
    attemptId, examId, eventIds: [thirdWarning.warnings[0].eventId], violationCount: 3,
  })
  assert.equal(api.state.events.length, 4)
  assert.equal(api.state.attempt.status, 'locked')
  assert.equal(api.state.attempt.lockReason, 'violation_rule')
  assert.ok(api.state.attempt.lockedAt)
  assert.equal(api.state.audits[0].action, 'attempt.locked')
  assert.equal(api.state.audits[0].actorId, null)
  assert.deepEqual(api.submissions, [])

  // Simulate a teacher unlock to verify the integrity handler's retry and re-lock behavior.
  api.state.attempt.status = 'in_progress'
  assert.deepEqual(await post(third), { ...thirdWarning, attemptStatus: 'in_progress' })
  assert.equal(api.state.attempt.status, 'in_progress')
  assert.deepEqual(api.notificationRecipients, [teacherId])
  const fourthWarning = await post(event())
  assert.equal(fourthWarning.violationCount, 4)
  assert.equal(api.state.attempt.status, 'locked')
  assert.equal(api.state.audits.length, 2)
  assert.deepEqual(api.notificationRecipients, [teacherId, teacherId])
})

it('auto-submits as flagged and publishes the saved answers after commit', async (test) => {
  const policy = { ...strictPolicy, violationRule: 'auto_submit_after', violationThreshold: 1 } as const
  const api = await startApi(test, { policy })
  const { id, ...answer } = {
    id: randomUUID(), questionId: randomUUID(), selectedOptionIds: ['choice-a'], text: null,
  }
  api.state.answers.push({ id, ...answer })
  const body = { events: [event()] }
  const response = await api.post(body)
  assert.equal(response.status, 200)
  const receipt = await response.json()
  assert.equal(receipt.warningsRemaining, 0)
  assert.equal(receipt.attemptStatus, 'flagged')
  assert.equal(api.state.attempt.status, 'flagged')
  assert.equal(api.state.attempt.submitReason, 'violation_rule')
  assert.ok(api.state.attempt.submittedAt)
  assert.deepEqual(api.submissions, [{
    attemptId, examId, studentId,
    submittedAt: api.state.attempt.submittedAt,
    reason: 'violation_rule',
    answers: [{ answerId: id, ...answer }],
  }])
  const replay = await api.post(body)
  assert.equal(replay.status, 200)
  assert.deepEqual(await replay.json(), receipt)
  await assertError(await api.post({ events: [...body.events, event()] }), 409, 'CONFLICT')
  assert.equal(api.submissions.length, 1)
})

it('locks a confirmed outside-area recheck without adding a counted violation', async (test) => {
  const api = await startApi(test, { onSite: true })
  const reading = { lat: 0, lng: 0.01, accuracyM: 10 }
  // No coordinates: the map check fails but leaving the area is not confirmed.
  const uncertain = await api.recheck({ lat: null, lng: null, accuracyM: null })
  const uncertainBody = await uncertain.json()
  assert.equal(uncertain.status, 200, JSON.stringify(uncertainBody))
  assert.equal(uncertainBody.passed, false)
  assert.equal(api.state.attempt.status, 'in_progress')
  assert.equal(api.alerts.length, 0)

  const response = await api.recheck(reading)
  const body = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  assert.equal(body.passed, false)
  assert.equal(api.state.attempt.status, 'locked')
  assert.equal(api.state.attempt.lockReason, 'OUT_OF_AREA')
  assert.equal(api.state.locationChecks.length, 2)
  assert.equal(api.state.events[0].countsAsViolation, false)
  assert.equal(api.alerts[0].violationCount, 0)
  await assertError(await api.recheck(reading), 409, 'CONFLICT')
  assert.equal(api.alerts.length, 1)
})

for (const accuracyM of [2_000, null]) {
  it(`does not let accuracyM ${accuracyM} avoid the outside-area lock`, async (test) => {
    const api = await startApi(test, { onSite: true })
    const response = await api.recheck({ lat: 0, lng: 0.01, accuracyM })
    assert.equal(response.status, 200)
    assert.equal(api.state.attempt.status, 'locked')
    assert.equal(api.state.attempt.lockReason, 'OUT_OF_AREA')
  })
}

it('returns the saved policy to an authorized student', async (test) => {
  const api = await startApi(test)
  const response = await api.getPolicy()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    ...strictPolicy,
    createdAt: date.toISOString(),
    updatedAt: date.toISOString(),
  })
})

it('returns the default policy and a null remaining count for warn-only', async (test) => {
  const api = await startApi(test, { policy: null })
  const response = await api.getPolicy()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    examId, securityLevel: 'standard', violationRule: 'warn_only', violationThreshold: null,
  })
  const warning = await api.post({ events: [event()] })
  assert.equal(warning.status, 200)
  const body = await warning.json()
  assert.equal(body.violationCount, 1)
  assert.equal(body.warningsRemaining, null)
})

it('validates event batches and rejects server-only event types', async (test) => {
  const api = await startApi(test)
  await assertError(await api.getPolicy(studentId, 'invalid'), 422, 'VALIDATION_FAILED')
  for (const events of [
    [],
    Array.from({ length: 101 }, () => event()),
    [{ ...event(), clientEventId: 'invalid' }],
    [event(IntegrityEventType.WINDOW_BLUR)],
    [event(IntegrityEventType.SECOND_SESSION)],
  ]) {
    await assertError(await api.post({ events }), 422, 'VALIDATION_FAILED')
  }
  assert.deepEqual(api.state.events, [])
  assert.deepEqual(api.alerts, [])
})

it('requires a signed-in user and applies the shared access guards', async (test) => {
  const api = await startApi(test, { invitation: false })
  const body = { events: [event()] }
  await assertError(await api.getPolicy(null), 401, 'UNAUTHENTICATED')
  await assertError(await api.getPolicy(adminId), 403, 'FORBIDDEN')
  await assertError(await api.post(body, null), 401, 'UNAUTHENTICATED')
  await assertError(await api.post(body, teacherId), 403, 'FORBIDDEN')
  await assertError(await api.post(body, otherStudentId), 404, 'NOT_FOUND')
  await assertError(await api.post(body), 403, 'NOT_INVITED')
  await assertError(await api.getPolicy(), 404, 'NOT_FOUND')
})

for (const [reason, options] of [
  ['inactive', { active: false }],
  ['expired', { expired: true }],
] as const) {
  it(`returns 409 for an ${reason} attempt`, async (test) => {
    const api = await startApi(test, options)
    await assertError(await api.post({ events: [event()] }), 409, 'CONFLICT')
    assert.deepEqual(api.state.events, [])
  })
}

function savedEvents(count: number, countsAsViolation: boolean, type: IntegrityEventType, firstClientEventId?: string): StoredEvent[] {
  return Array.from({ length: count }, (_, index) => ({
    id: randomUUID(),
    attemptId,
    examId,
    clientEventId: index === 0 && firstClientEventId ? firstClientEventId : randomUUID(),
    type,
    severity: 'medium',
    occurredAt: date,
    countsAsViolation,
  }))
}

it('accepts a retry at the violation cap and refuses a new violation without locking', async (test) => {
  const api = await startApi(test)
  const input = event()
  api.state.events = savedEvents(MAX_COUNTED_EVENTS_PER_ATTEMPT, true, input.type, input.clientEventId)
  const retry = await api.post({ events: [input] })
  assert.equal(retry.status, 200)
  const body = await retry.json()
  assert.equal(body.violationCount, MAX_COUNTED_EVENTS_PER_ATTEMPT)
  assert.equal(body.warnings[0].eventId, api.state.events[0].id)

  await assertError(await api.post({ events: [event()] }), 429, 'TOO_MANY_REQUESTS')
  assert.equal(api.state.attempt.status, 'in_progress')
  assert.equal(api.state.events.length, MAX_COUNTED_EVENTS_PER_ATTEMPT)
  assert.deepEqual(api.state.notifications, [])
  assert.deepEqual(api.alerts, [])
})

it('stops saving log-only events at their cap but still saves violations', async (test) => {
  const api = await startApi(test)
  api.state.events = savedEvents(MAX_LOGGED_EVENTS_PER_ATTEMPT, false, IntegrityEventType.CONTEXT_MENU)
  const logged = await api.post({ events: [event(IntegrityEventType.CONTEXT_MENU), event(IntegrityEventType.SELECT_ATTEMPT)] })
  assert.equal(logged.status, 200)
  assert.equal(api.state.events.length, MAX_LOGGED_EVENTS_PER_ATTEMPT)
  assert.equal(api.state.attempt.status, 'in_progress')

  const violation = await api.post({ events: [event(IntegrityEventType.CONTEXT_MENU), event()] })
  assert.equal(violation.status, 200)
  const body = await violation.json()
  assert.equal(body.violationCount, 1)
  assert.equal(api.state.events.length, MAX_LOGGED_EVENTS_PER_ATTEMPT + 1)
})

it('does not deliver alerts or persist notifications when the transaction fails', async (test) => {
  const policy = { ...strictPolicy, violationRule: 'auto_submit_after', violationThreshold: 1 } as const
  const api = await startApi(test, { policy })
  api.state.failCommit = true
  await assertError(await api.post({ events: [event()] }), 500, 'INTERNAL_ERROR')
  assert.deepEqual(api.state.events, [])
  assert.deepEqual(api.state.notifications, [])
  assert.deepEqual(api.alerts, [])
  assert.deepEqual(api.submissions, [])
  assert.equal(api.state.attempt.status, 'in_progress')
  assert.equal(api.state.attempt.submittedAt, null)
  assert.deepEqual(api.notificationRecipients, [])
})
