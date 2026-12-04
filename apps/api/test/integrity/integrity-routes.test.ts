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
import type { AttemptStatus, IntegrityPolicy, Prisma, SubmitReason } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import { AdminController } from '../../src/modules/access-control/admin.controller'
import { AdminDashboardService } from '../../src/modules/access-control/admin-dashboard.service'
import { AdminService } from '../../src/modules/access-control/admin.services'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { IntegrityAttemptsController } from '../../src/modules/integrity/integrity-attempts.controller'
import { IntegrityController } from '../../src/modules/integrity/integrity.controller'
import { IntegrityService } from '../../src/modules/integrity/integrity.service'
import { MAX_COUNTED_EVENTS_PER_ATTEMPT, MAX_LOGGED_EVENTS_PER_ATTEMPT } from '../../src/modules/integrity/utils/integrity-event-rules'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { AttemptLocationController } from '../../src/modules/location/attempt-location.controller'
import { LocationService } from '../../src/modules/location/location.service'
import { NotificationsService } from '../../src/modules/notifications/notifications.service'
import { RealtimeService } from '../../src/modules/notifications/realtime.service'
import { AdminOrganizationsService } from '../../src/modules/organizations/organizations-admin.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { AdminUsersService } from '../../src/modules/users/admin-users.services'
import { UsersService } from '../../src/modules/users/users.service'
import type { Request } from 'express'

const studentId = randomUUID()
const teacherId = randomUUID()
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
type EventFilter = {
  attemptId?: string | { in: string[] }
  countsAsViolation?: boolean
  type?: IntegrityEventType | { in: IntegrityEventType[] }
  OR?: EventFilter[]
}

function matchesEvent(row: StoredEvent, where: EventFilter): boolean {
  return (where.attemptId === undefined ||
    (typeof where.attemptId === 'string' ? row.attemptId === where.attemptId : where.attemptId.in.includes(row.attemptId))) &&
    (where.countsAsViolation === undefined || row.countsAsViolation === where.countsAsViolation) &&
    (where.type === undefined ||
      (typeof where.type === 'string' ? row.type === where.type : where.type.in.includes(row.type))) &&
    (where.OR === undefined || where.OR.some((part) => matchesEvent(row, part)))
}

const alertFixture = [
  ['TAB_HIDDEN', true, true],
  ['COPY_ATTEMPT', true, true],
  ['CONTEXT_MENU', false, false],
  ['SECOND_SESSION', false, true],
  ['OUT_OF_AREA', false, true],
  ['DISCONNECTED', false, false],
  ['RECONNECTED', false, false],
  ['SIMILAR_ANSWERS', false, false],
] as const satisfies readonly [IntegrityEventType, boolean, boolean][]

function savedEvent(type: IntegrityEventType, countsAsViolation: boolean, id = attemptId): StoredEvent {
  return { id: randomUUID(), attemptId: id, examId, type, severity: 'medium', occurredAt: date, countsAsViolation }
}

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
}

async function startApi(
  test: TestContext,
  options: AttemptFixtureOptions = {},
) {
  const state = {
    attempt: {
      status: options.active === false ? 'ready' : 'in_progress',
      submittedAt: null,
      submitReason: null,
      lockedAt: null,
      lockReason: null,
    } as AttemptState,
    answers: [] as (Omit<AttemptSubmitted['answers'][number], 'answerId'> & { id: string })[],
    audits: [] as Prisma.AuditEventUncheckedCreateInput[],
    events: [] as StoredEvent[],
    locationChecks: [] as Prisma.LocationCheckUncheckedCreateInput[],
    notifications: [] as StoredNotification[],
    failCommit: false,
    inTransaction: false,
  }
  const exam = {
    id: examId,
    title: 'Biology midterm',
    status: 'open',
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
  const caseBase = {
    id: randomUUID(),
    source: 'manual',
    status: 'open',
    escalatedToAdminAt: date,
    createdAt: date,
    attemptId,
    exam: { title: exam.title, organization: { id: organizationId, name: 'Biology department' } },
    similarityPair: null,
  } as const
  const cases = [
    caseBase,
    { ...caseBase, id: randomUUID(), escalatedToAdminAt: null },
  ]
  const filterCases = (where: Prisma.IntegrityCaseWhereInput) => cases.filter((item) =>
    (where.escalatedToAdminAt === undefined || item.escalatedToAdminAt !== null) &&
    (where.status === undefined || item.status === where.status),
  )

  const findAttempt = async ({ where }: { where: Prisma.AttemptWhereUniqueInput }) =>
    where.id === attemptId && (where.studentId === undefined || where.studentId === studentId)
      ? { ...attempt, ...state.attempt }
      : null
  const prisma = {
    integrityCase: {
      findMany: async ({ where, skip, take, select }: {
        where: Prisma.IntegrityCaseWhereInput
        skip: number
        take: number
        select: { attempt: { select: { _count: { select: { integrityEvents: true | { where: EventFilter } } } } } }
      }) => {
        const relationCount = select.attempt.select._count.select.integrityEvents
        return filterCases(where).slice(skip, skip + take).map((item) => ({
          ...item,
          attempt: { _count: { integrityEvents: state.events.filter((row) =>
            row.attemptId === item.attemptId && (relationCount === true || matchesEvent(row, relationCount.where)),
          ).length } },
        }))
      },
      count: async ({ where }: { where: Prisma.IntegrityCaseWhereInput }) => filterCases(where).length,
    },
    attempt: {
      findUnique: findAttempt,
      findFirst: findAttempt,
    },
    exam: {
      findUnique: async ({ where }: { where: Prisma.ExamWhereUniqueInput }) =>
        where.id === examId ? exam : null,
    },
    async $transaction<T>(run: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
      const nextAttempt = { ...state.attempt }
      const audits = [...state.audits]
      const events = [...state.events]
      const locationChecks = [...state.locationChecks]
      const notifications = [...state.notifications]
      const transaction = {
        $queryRaw: async () => [{ ...attempt, ...nextAttempt, ends_at: endsAt }],
        attempt: {
          findUnique: findAttempt,
          updateManyAndReturn: async ({ where, data }: {
            where: { id: string; status: { in: AttemptStatus[] }; submittedAt: null }
            data: Partial<AttemptState>
          }) => {
            if (where.id !== attemptId || !where.status.in.includes(nextAttempt.status) ||
                nextAttempt.submittedAt !== where.submittedAt) return []
            Object.assign(nextAttempt, data)
            return [attempt]
          },
        },
        exam: {
          findUnique: prisma.exam.findUnique,
          findUniqueOrThrow: async () => exam,
        },
        answer: { findMany: async () => state.answers },
        auditEvent: {
          create: async ({ data }: { data: Prisma.AuditEventUncheckedCreateInput }) => {
            audits.push(data)
            return { id: randomUUID() }
          },
        },
        integrityEvent: {
          count: async ({ where }: { where: EventFilter }) =>
            events.filter((row) => matchesEvent(row, where)).length,
          groupBy: async ({ by, where }: { by: string[]; where: EventFilter }) => {
            assert.deepEqual(by, ['attemptId'])
            const counts = new Map<string, number>()
            for (const row of events.filter((item) => matchesEvent(item, where))) {
              counts.set(row.attemptId, (counts.get(row.attemptId) ?? 0) + 1)
            }
            return Array.from(counts, ([attemptId, count]) => ({ attemptId, _count: { _all: count } }))
          },
          findMany: async ({ where }: { where: { clientEventId: { in: string[] } } }) =>
            events.filter((row) => row.clientEventId && where.clientEventId.in.includes(row.clientEventId)),
          createManyAndReturn: async ({ data }: { data: Prisma.IntegrityEventCreateManyInput[] }) =>
            data.map(saveEvent),
          create: async ({ data }: { data: Prisma.IntegrityEventCreateManyInput }) => saveEvent(data),
        },
        locationCheck: {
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
      try {
        const result = await run(transaction as unknown as Prisma.TransactionClient)
        if (state.failCommit) throw new Error('Test transaction failed')
        state.attempt = nextAttempt
        state.audits = audits
        state.events = events
        state.locationChecks = locationChecks
        state.notifications = notifications
        return result
      } finally {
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
    controllers: [IntegrityController, IntegrityAttemptsController, AttemptLocationController, AdminController],
    providers: [
      AdminService,
      { provide: AdminDashboardService, useValue: {} },
      { provide: AdminOrganizationsService, useValue: {} },
      { provide: AdminUsersService, useValue: {} },
      IntegrityService,
      LocationService,
      ExamsService,
      ExamSessionsService,
      NotificationsService,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: OrganizationsService, useValue: {} },
      { provide: InvitationsService, useValue: {
        findForStudent: async () => options.invitation === false ? null : { id: randomUUID(), status: 'joined' },
      } },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => req.headers['x-test-user']
          ? { userId: req.headers['x-test-user'] }
          : null,
      } },
      { provide: UsersService, useValue: {
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : userId === teacherId ? 'teacher' : 'student',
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
  const integrityService = app.get(IntegrityService)

  const authHeaders = (userId: string | null): Record<string, string> =>
    userId ? { 'x-test-user': userId } : {}
  const post = (route: string, body: unknown, userId: string | null = studentId) =>
    fetch(`${url}/api/v1/attempts/${attemptId}/${route}`, {
      method: 'POST',
      headers: { ...authHeaders(userId), 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  return {
    state,
    alerts,
    submissions,
    notificationRecipients,
    countAlerts: (attemptIds: string[]) =>
      prisma.$transaction((tx) => integrityService.countAlerts(attemptIds, tx)),
    recordServerEvent: (type: Parameters<IntegrityService['recordServerEvent']>[2]) =>
      prisma.$transaction((tx) => integrityService.recordServerEvent(tx, attemptId, type)),
    recordOutOfArea: () => prisma.$transaction((tx) => integrityService.recordOutOfArea(tx, attemptId)),
    getAdminCases: (query = '', userId: string | null = adminId) =>
      fetch(`${url}/api/v1/admin/integrity-cases${query}`, { headers: authHeaders(userId) }),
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

it('counts four live alerts from eight events with two violations', async (test) => {
  const api = await startApi(test)
  api.state.events = alertFixture.map(([type, violation]) => savedEvent(type, violation))
  assert.equal(api.state.events.length, 8)
  assert.equal(api.state.events.filter((row) => row.countsAsViolation).length, 2)
  assert.deepEqual(await api.countAlerts([attemptId]), new Map([[attemptId, 4]]))
})

it('applies the alert filter to each event and scopes the counts to the requested attempts', async (test) => {
  const api = await startApi(test)
  const attempts = alertFixture.map(([type, violation, isAlert]) => ({
    row: savedEvent(type, violation, randomUUID()), isAlert,
  }))
  api.state.events = [...attempts.map(({ row }) => row), savedEvent('TAB_HIDDEN', true)]
  const counts = await api.countAlerts(attempts.map(({ row }) => row.attemptId))
  const expected = new Map(attempts
    .filter(({ isAlert }) => isAlert)
    .map(({ row }) => [row.attemptId, 1]))
  assert.deepEqual(counts, expected)
})

it('returns no count entry for attempts without alerts', async (test) => {
  const api = await startApi(test)
  const noEvents = randomUUID()
  api.state.events = [savedEvent('CONTEXT_MENU', false)]
  assert.deepEqual(await api.countAlerts([attemptId, noEvents]), new Map())
})

it('returns an empty map for an empty attempt list even with saved alerts', async (test) => {
  const api = await startApi(test)
  api.state.events = [savedEvent('TAB_HIDDEN', true)]
  assert.deepEqual(await api.countAlerts([]), new Map())
})

it('emits a live alert as soon as a browser violation is counted', async (test) => {
  const api = await startApi(test)
  assert.equal((await api.post({ events: [event()] })).status, 200)
  assert.deepEqual(api.alerts, [{
    attemptId, examId, type: 'TAB_HIDDEN', severity: 'medium', occurredAt: date, violationCount: 1,
  }])
  assert.equal(api.state.attempt.status, 'in_progress')
})

it('stores a log-only browser event without emitting an alert or notifying the teacher', async (test) => {
  const api = await startApi(test)
  assert.equal((await api.post({ events: [event('CONTEXT_MENU')] })).status, 200)
  assert.equal(api.state.events.length, 1)
  assert.equal(api.state.events[0].countsAsViolation, false)
  assert.deepEqual(api.alerts, [])
  assert.deepEqual(api.state.notifications, [])
  assert.deepEqual(api.notificationRecipients, [])
})

it('does not emit another live alert when a browser event is retried', async (test) => {
  const api = await startApi(test)
  const batch = { events: [event()] }
  const first = await api.post(batch)
  assert.equal(first.status, 200)
  const retry = await api.post(batch)
  assert.equal(retry.status, 200)
  assert.deepEqual(await retry.json(), await first.json())
  assert.equal(api.state.events.length, 1)
  assert.equal(api.alerts.length, 1)
})

for (const type of ['SECOND_SESSION', 'OUT_OF_AREA'] as const) {
  it(`prepares a ${type} alert and teacher notification without adding a violation`, async (test) => {
    const api = await startApi(test)
    api.state.events = [savedEvent('TAB_HIDDEN', true)]
    const { record, alert, send } = type === 'SECOND_SESSION'
      ? await api.recordServerEvent(type)
      : await api.recordOutOfArea()

    assert.equal(record.countsAsViolation, false)
    assert.deepEqual(alert, {
      attemptId, examId, type, severity: 'high', occurredAt: record.occurredAt, violationCount: 1,
    })
    assert.equal(api.state.events.length, 2)
    assert.equal(api.state.notifications.length, 1)
    assert.equal(api.state.notifications[0].userId, teacherId)
    assert.deepEqual(api.state.notifications[0].payload, {
      eventId: record.id, attemptId, examId, type, severity: 'high',
    })
    assert.deepEqual(api.alerts, [])
    assert.equal(api.notificationRecipients.length, 0)
    assert.ok(send)
    send()
    assert.deepEqual(api.notificationRecipients, [teacherId])
  })
}

it('records disconnections and reconnections without alerts or teacher notifications', async (test) => {
  const api = await startApi(test)
  for (const type of ['DISCONNECTED', 'RECONNECTED'] as const) {
    const { record, alert, send } = await api.recordServerEvent(type)
    assert.equal(record.countsAsViolation, false)
    assert.equal(alert, null)
    assert.equal(send, null)
  }
  assert.deepEqual(api.state.events.map(({ type }) => type), ['DISCONNECTED', 'RECONNECTED'])
  assert.deepEqual(api.alerts, [])
  assert.deepEqual(api.state.notifications, [])
  assert.deepEqual(api.notificationRecipients, [])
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
  assert.deepEqual(loggedOnly, { attemptId, violationCount: 0, warningsRemaining: 3, warnings: [] })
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
    message: 'You switched away from the exam tab.',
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
  assert.deepEqual(await post(third), thirdWarning)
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
  assert.equal((await response.json()).warningsRemaining, 0)
  assert.equal(api.state.attempt.status, 'flagged')
  assert.equal(api.state.attempt.submitReason, 'violation_rule')
  assert.ok(api.state.attempt.submittedAt)
  assert.deepEqual(api.submissions, [{
    attemptId, examId, studentId,
    submittedAt: api.state.attempt.submittedAt,
    reason: 'violation_rule',
    answers: [{ answerId: id, ...answer }],
  }])
  await assertError(await api.post(body), 409, 'CONFLICT')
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
  assert.equal(api.alerts[0].type, 'OUT_OF_AREA')
  assert.equal(api.alerts[0].violationCount, 0)
  assert.deepEqual(api.notificationRecipients, [teacherId])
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

it('lists only escalated integrity cases for an admin', async (test) => {
  const api = await startApi(test)
  const response = await api.getAdminCases()
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.items.length, 1)
  assert.equal(body.items[0].escalatedAt, date.toISOString())
  assert.deepEqual(body.meta, { page: 1, pageSize: 25, total: 1, pageCount: 1 })
})

it('reports the filtered alert count on an escalated case', async (test) => {
  const api = await startApi(test)
  api.state.events = [
    ...alertFixture.map(([type, violation]) => savedEvent(type, violation)),
    savedEvent('TAB_HIDDEN', true, randomUUID()),
  ]
  const response = await api.getAdminCases('?status=open&pageSize=1')
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.items.length, 1)
  assert.equal(body.items[0].detail, 'Manual escalation · Biology midterm · 4 alerts')
})

it('returns 401 for an unauthenticated request to the admin integrity queue', async (test) => {
  const api = await startApi(test)
  await assertError(await api.getAdminCases('', null), 401, 'UNAUTHENTICATED')
})

it('returns 403 when a teacher or student requests the admin integrity queue', async (test) => {
  const api = await startApi(test)
  await assertError(await api.getAdminCases('', teacherId), 403, 'FORBIDDEN')
  await assertError(await api.getAdminCases('', studentId), 403, 'FORBIDDEN')
})

it('returns 422 for invalid admin integrity queue filters and pagination', async (test) => {
  const api = await startApi(test)
  for (const query of ['?status=invalid', '?page=0', '?page=1.5', '?pageSize=101', '?unexpected=1']) {
    await assertError(await api.getAdminCases(query), 422, 'VALIDATION_FAILED')
  }
})
