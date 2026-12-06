import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ConfigService } from '@nestjs/config'
import { EventEmitter2 } from '@nestjs/event-emitter'
import type { Request } from 'express'
import type { ModuleRef } from '@nestjs/core'
import { Prisma } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import type { AuthContext } from '../../src/modules/access-control/auth-context'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { EXAM_CONNECTION_OWNERSHIP } from '../../src/modules/exam-sessions/attempt-connection-proof'
import { AttemptTransitionsService } from '../../src/modules/exam-sessions/attempt-transitions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { IntegrityService } from '../../src/modules/integrity/integrity.service'
import type { InvitationDeliveryService } from '../../src/modules/invitations/invitation-delivery.service'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { LocationService } from '../../src/modules/location/location.service'
import { NotificationsService } from '../../src/modules/notifications/notifications.service'
import { RealtimeService } from '../../src/modules/notifications/realtime.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'

// Opt in with the URL of a migrated PostgreSQL test database.
const databaseUrl = process.env.INTEGRITY_TEST_DATABASE_URL

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

async function holdRow(prisma: PrismaService, query: Prisma.Sql) {
  const waiting = deferred<number>()
  const release = deferred<void>()
  const transaction = prisma.$transaction(async (tx) => {
    const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`
    const rows = await tx.$queryRaw<{ id: string }[]>(query)
    assert.equal(rows.length, 1)
    waiting.resolve(pid)
    await release.promise
  }, { timeout: 15_000 })
  // Observe a failure both before the row lock is acquired and while holding it.
  void transaction.catch(waiting.reject)
  return {
    pid: await waiting.promise,
    release: () => {
      release.resolve()
      return transaction
    },
  }
}

async function waitForBlock(prisma: PrismaService, pid: number, table: string, expectedWaiter?: number) {
  const deadline = Date.now() + 1_000
  do {
    const [waiter] = await prisma.$queryRaw<{ pid: number; query: string }[]>`
      SELECT pid, query FROM pg_stat_activity WHERE ${pid}::int = ANY(pg_blocking_pids(pid))
    `
    if (waiter) {
      assert.match(waiter.query.replace(/"/g, ''), new RegExp(`\\bFROM ${table}\\b`, 'i'))
      if (expectedWaiter !== undefined) assert.equal(waiter.pid, expectedWaiter)
      return waiter.pid
    }
    await delay(20)
  } while (Date.now() < deadline)
  assert.fail(`The attempt transaction did not wait for the ${table} row lock`)
}

for (const flow of ['browser event', 'location recheck'] as const) {
  it(`locks Exam → Organization → Invitation → Attempt in PostgreSQL for ${flow}`, {
    skip: !databaseUrl && 'Set INTEGRITY_TEST_DATABASE_URL to a migrated PostgreSQL test database',
    timeout: 25_000,
  }, async (test) => {
    const prisma = new PrismaService(new ConfigService({ DATABASE_URL: databaseUrl }))
    const ownerId = randomUUID()
    const studentId = randomUUID()
    const examId = randomUUID()
    const organizationId = randomUUID()
    const invitationId = randomUUID()
    const attemptId = randomUUID()
    const endsAt = new Date(Date.now() + 300_000)
    test.after(async () => {
      try {
        await prisma.$transaction([
          prisma.integrityEvent.deleteMany({ where: { attemptId, examId } }),
          prisma.locationCheck.deleteMany({ where: { attemptId, examId } }),
          prisma.attempt.deleteMany({ where: { id: attemptId } }),
          prisma.examInvitation.deleteMany({ where: { id: invitationId } }),
          prisma.exam.deleteMany({ where: { id: examId } }),
          prisma.organization.deleteMany({ where: { id: organizationId } }),
          prisma.user.deleteMany({ where: { id: { in: [ownerId, studentId] } } }),
        ])
      } finally {
        await prisma.$disconnect()
      }
    })
    await prisma.$transaction(async (tx) => {
      await tx.user.createMany({ data: [
        { id: ownerId, email: `${ownerId}@example.test`, name: 'Lock order teacher', role: 'teacher' },
        { id: studentId, email: `${studentId}@example.test`, name: 'Lock order student' },
      ] })
      await tx.organization.create({ data: { id: organizationId, name: 'Lock order test' } })
      await tx.exam.create({ data: {
        id: examId, organizationId, ownerId, title: 'Lock order test', status: 'open',
        type: flow === 'location recheck' ? 'on_site' : 'remote',
        windowStartsAt: new Date(Date.now() - 60_000), windowEndsAt: endsAt,
      } })
      await tx.examInvitation.create({ data: {
        id: invitationId, examId, userId: studentId, email: `${studentId}@example.test`,
        status: 'joined', source: 'email',
      } })
      await tx.attempt.create({
        data: { id: attemptId, examId, studentId, status: 'in_progress', endsAt }, select: { id: true },
      })
      if (flow === 'location recheck') {
        await tx.locationRule.create({
          data: { examId, mapEnabled: true, centerLat: 0, centerLng: 0, radiusM: 100 },
        })
      }
    })

    const events = new EventEmitter2()
    const audit = new AuditService(prisma)
    const exams = new ExamsService(prisma, audit)
    const notifications = new NotificationsService(prisma, new RealtimeService())
    const organizations = new OrganizationsService(prisma, exams, notifications)
    const invitations = new InvitationsService(prisma, {} as InvitationDeliveryService)
    const transitions = new AttemptTransitionsService(exams, organizations, invitations, audit)
    const moduleRef = {
      get: (token: unknown) => {
        if (token === InvitationsService) return invitations
        if (token === EXAM_CONNECTION_OWNERSHIP) return { assertOwnership: () => {} }
        throw new Error('Unexpected provider lookup')
      },
    } as unknown as ModuleRef
    const proof = { token: randomUUID(), sessionId: randomUUID() }
    const integrity = new IntegrityService(prisma, exams, audit, organizations, notifications, events, transitions, invitations, moduleRef)
    const location = new LocationService(exams, prisma, audit, organizations, integrity, events, transitions)
    Reflect.set(location, 'moduleRef', moduleRef)
    const auth: AuthContext = {
      userId: studentId, role: 'student', status: 'active', emailVerified: true, onboarded: true, deleted: false,
    }
    const event = { clientEventId: randomUUID(), type: 'TAB_HIDDEN' as const, occurredAt: new Date().toISOString() }
    const runFlow = () => flow === 'browser event'
      ? integrity.submitIntegrityEvents(attemptId, { events: [event] }, auth, { get: () => proof.token, sessionID: proof.sessionId } as unknown as Request)
      : location.recheckAttemptLocation(attemptId, { lat: 0, lng: 0, accuracyM: 5 }, '127.0.0.1', auth, proof)

    const targets = [
      ['exams', Prisma.sql`SELECT id FROM exams WHERE id = ${examId}::uuid FOR UPDATE`],
      ['organizations', Prisma.sql`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`],
      ['exam_invitations', Prisma.sql`SELECT id FROM exam_invitations WHERE id = ${invitationId}::uuid FOR UPDATE`],
      ['attempts', Prisma.sql`SELECT id FROM attempts WHERE id = ${attemptId}::uuid FOR UPDATE`],
    ] as const
    const blockers: Awaited<ReturnType<typeof holdRow>>[] = []
    const writes: Promise<unknown>[] = []
    try {
      for (const [, query] of targets) blockers.push(await holdRow(prisma, query))
      const request = runFlow()
      writes.push(request)
      void request.catch(() => undefined)
      let writer: number | undefined
      for (const [index, [table]] of targets.entries()) {
        const blocker = blockers[index]
        writer = await waitForBlock(prisma, blocker.pid, table, writer)
        await blocker.release()
      }
      const result = await request
      if ('violationCount' in result) {
        assert.equal(result.violationCount, 1)
        // Concurrent retries must recover the same warning without another stored row.
        assert.deepEqual(await Promise.all([runFlow(), runFlow()]), [result, result])
        assert.equal(await prisma.integrityEvent.count({ where: { attemptId } }), 1)
      } else {
        assert.equal(result.passed, true)
        assert.equal(await prisma.locationCheck.count({ where: { attemptId } }), 1)
      }
    } finally {
      await Promise.allSettled(blockers.map((blocker) => blocker.release()))
      await Promise.allSettled(writes)
    }
  })
}
