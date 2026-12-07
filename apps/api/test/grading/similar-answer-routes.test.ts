import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Global, HttpStatus, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { GradingOverviewResponse, SimilarAnswerPair, SimilarAnswersResponse } from '@evalune/contracts'
import { AppError } from '../../src/common/errors/app-error'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import type { ExamStatus, Prisma } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import { REDIS_CLIENT } from '../../src/redis/redis.constants'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { ExamOwnerGuard } from '../../src/modules/access-control/guards/exam-owner.guard'
import { RolesGuard } from '../../src/modules/access-control/guards/roles.guard'
import {
  AiClientService,
  AiServiceError,
  type SimilarityAnswerInput,
  type SimilarityPairResult,
} from '../../src/modules/ai-client/ai-client.service'
import type { JobHandler, QueueOptions } from '../../src/modules/ai-client/ai-job-queue'
import { AiJobQueue } from '../../src/modules/ai-client/ai-job-queue'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { ExamGradingController } from '../../src/modules/grading/exam-grading.controller'
import { GradingDataService } from '../../src/modules/grading/grading-data'
import { EXAM_CLOSED } from '../../src/common/events'
import { GradingListener } from '../../src/modules/grading/grading.listener'
import { QuestionsService } from '../../src/modules/questions/questions.service'
import { FilesService } from '../../src/modules/files/files.service'
import { GradingService } from '../../src/modules/grading/grading.service'
import { ShortAnswerGradingService } from '../../src/modules/grading/short-answer-grading.service'
import { ExamSimilarAnswersController, SimilarityPairsController } from '../../src/modules/grading/similar-answers.controller'
import { SimilarAnswersService, splitBlocks } from '../../src/modules/grading/similar-answers.service'
import { IntegrityService } from '../../src/modules/integrity/integrity.service'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { UsersService } from '../../src/modules/users/users.service'
import type { Request } from 'express'

const teacherId: string = randomUUID()
const otherTeacherId: string = randomUUID()
const studentId: string = randomUUID()
const adminId: string = randomUUID()
const examId: string = randomUUID()
const organizationId = randomUUID()
const membraneId: string = randomUUID()
const cellId: string = randomUUID()
const choiceId: string = randomUUID()
const attemptIds: string[] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
const studentIds: string[] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
const studentNames = ['Amina Benali', 'Youssef Idrissi', 'Sara Haddad', 'Omar Tazi']
const submittedAt = new Date('2026-10-01T10:15:00.000Z')

const frozen = {
  [membraneId]: {
    type: 'short', text: 'Why is the membrane fluid?', options: [], correctOptionIds: [], partialCredit: false, points: 4,
    referenceAnswer: 'Phospholipids move sideways.',
  },
  [choiceId]: {
    type: 'qcm_single', text: 'Capital of Morocco?', options: [{ id: 'a', text: 'Rabat' }, { id: 'b', text: 'Fes' }],
    correctOptionIds: ['a'], partialCredit: false, points: 1,
  },
  [cellId]: {
    type: 'short', text: 'Name the powerhouse of the cell.', options: [], correctOptionIds: [], partialCredit: false, points: 2,
    referenceAnswer: 'The mitochondria.',
  },
}

const COPIED = 'Phospholipids move sideways in the layer, so the membrane stays fluid.'
const COPIED_TOO = 'Phospholipids move sideways in each layer so the membrane stays fluid.'
const OTHER = 'Cholesterol keeps it from going rigid.'

interface StoredAnswer { id: string; attemptId: string; questionId: string; text: string | null }
interface StoredPair {
  id: string
  examId: string
  questionId: string
  answerAId: string
  answerBId: string
  score: number
  status: 'open' | 'dismissed' | 'escalated'
  decidedAt: Date | null
}

const withDecimal = (pair: StoredPair) => ({ ...pair, score: { toNumber: () => pair.score } })
const inList = (filter: unknown, value: string) =>
  filter === undefined || (typeof filter === 'object' && filter !== null && 'in' in filter ? (filter.in as string[]).includes(value) : filter === value)
const pairMatches = (pair: StoredPair, where: Record<string, unknown> = {}): boolean => {
  if (Array.isArray(where.OR)) return where.OR.some((part) => pairMatches(pair, part as Record<string, unknown>))
  return Object.entries(where).every(([key, condition]) => inList(condition, String(pair[key as keyof StoredPair])))
}

/** The AI: a pair's score comes from `scores` (by the two texts, in any order); unknown pairs score 0.1. */
class FakeAi {
  available = true
  scores = new Map<string, number>()
  failure: AiServiceError | null = null
  calls: { questionId: string; answers: SimilarityAnswerInput[]; threshold: number }[] = []

  score(first: string, second: string, value: number) {
    this.scores.set([first, second].sort().join('|'), value)
  }

  async health() {
    return this.available
  }

  async similarity(questionId: string, answers: SimilarityAnswerInput[], threshold: number): Promise<SimilarityPairResult[]> {
    this.calls.push({ questionId, answers, threshold })
    if (this.failure) throw this.failure
    const pairs: SimilarityPairResult[] = []
    for (const [i, first] of answers.entries()) {
      for (const second of answers.slice(i + 1)) {
        const score = this.scores.get([first.text, second.text].sort().join('|')) ?? 0.1
        if (score < threshold) continue
        const [a, b] = [first.answerId, second.answerId].sort()
        pairs.push({ answerAId: a!, answerBId: b!, score })
      }
    }
    return pairs.sort((x, y) => y.score - x.score)
  }
}

class FakeRedis {
  values = new Map<string, string>()
  async get(key: string) {
    return this.values.get(key) ?? null
  }
  async set(key: string, value: string, options?: { NX?: boolean }) {
    if (options?.NX && this.values.has(key)) return null
    this.values.set(key, value)
    return 'OK'
  }
  async del(key: string) {
    return this.values.delete(key) ? 1 : 0
  }
}

async function startApi(test: TestContext, options: { status?: ExamStatus; suspended?: boolean; bulk?: string[] } = {}) {
  const answers: StoredAnswer[] = [
    { id: randomUUID(), attemptId: attemptIds[0]!, questionId: membraneId, text: COPIED },
    { id: randomUUID(), attemptId: attemptIds[1]!, questionId: membraneId, text: COPIED_TOO },
    { id: randomUUID(), attemptId: attemptIds[2]!, questionId: membraneId, text: OTHER },
    { id: randomUUID(), attemptId: attemptIds[3]!, questionId: membraneId, text: '   ' },
    { id: randomUUID(), attemptId: attemptIds[0]!, questionId: cellId, text: 'Mitochondria' },
    { id: randomUUID(), attemptId: attemptIds[1]!, questionId: cellId, text: 'The mitochondria' },
    { id: randomUUID(), attemptId: attemptIds[2]!, questionId: cellId, text: null },
    { id: randomUUID(), attemptId: attemptIds[0]!, questionId: choiceId, text: null },
    { id: randomUUID(), attemptId: attemptIds[1]!, questionId: choiceId, text: null },
    // A big class on the membrane question: one attempt each, never shown on the page.
    ...(options.bulk ?? []).map((text) => ({ id: randomUUID(), attemptId: randomUUID(), questionId: membraneId, text })),
  ]
  const state = {
    pairs: [] as StoredPair[],
    cases: [] as { attemptId: string; similarityPairId?: string }[],
    failSecondCase: false,
    audits: [] as Prisma.AuditEventUncheckedCreateInput[],
  }
  const exam = {
    id: examId,
    organizationId,
    ownerId: teacherId,
    title: 'Biology midterm',
    status: options.status ?? 'closed',
    archivedAt: null,
    type: 'remote',
    code: 'BIO-123',
    windowStartsAt: new Date('2026-10-01T09:00:00.000Z'),
    windowEndsAt: new Date('2026-10-01T11:00:00.000Z'),
    durationMinutes: 60,
    lateJoinMinutes: 0,
    _count: { invitations: 4, attempts: attemptIds.length },
  }
  const examQuestions = [membraneId, choiceId, cellId].map((questionId, position) => ({
    id: randomUUID(), examId, questionId, position, frozen: frozen[questionId],
  }))

  const prisma = {
    $queryRaw: async () => [{ id: examId }],
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === teacherId ? { name: 'Grading teacher' } : null,
    },
    exam: {
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === examId ? exam : null),
    },
    examQuestion: {
      findMany: async ({ where }: { where: { examId: string } }) => examQuestions.filter((row) => row.examId === where.examId),
    },
    answer: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const answer = answers.find((row) => row.id === where.id)
        if (!answer) return null
        return { ...answer, selectedOptionIds: [], attempt: { examId, submittedAt, studentId: studentIds[attemptIds.indexOf(answer.attemptId)] } }
      },
      findMany: async ({ where }: { where: { id?: unknown; questionId?: unknown; attemptId?: unknown } }) =>
        answers.map((answer) => ({ ...answer, selectedOptionIds: [] })).filter((answer) =>
          inList(where.id, answer.id) && inList(where.questionId, answer.questionId) && inList(where.attemptId, answer.attemptId)),
    },
    // Member 4's table, read by the overview's Integrity panel (tested in grading-routes.test.ts): no case here.
    integrityCase: { findMany: async () => [] },
    // The overview's QCM part (US-34, tested in grading-routes.test.ts): no QCM grades here.
    answerGrade: { findMany: async () => [] },
    // ExamSessionsService.countReceivedQuestions for the overview's QCM part: not tested here.
    attemptQuestion: { findMany: async () => [] },
    // Member 1's table: 4 eligible invitations (InvitationsService.countEligible).
    examInvitation: { groupBy: async () => [{ examId, _count: { _all: 4 } }] },
    attempt: {
      groupBy: async () => [{ examId, _count: { _all: attemptIds.length } }],
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        attemptIds.filter((id) => where.id.in.includes(id))
          .map((id) => ({ id, studentId: studentIds[attemptIds.indexOf(id)]!, submittedAt })),
    },
    similarityPair: {
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        state.pairs.filter((pair) => pairMatches(pair, where)).map(withDecimal),
      findUnique: async ({ where }: { where: { id: string } }) => {
        const pair = state.pairs.find((row) => row.id === where.id)
        return pair ? withDecimal(pair) : null
      },
      count: async ({ where }: { where: Record<string, unknown> }) => state.pairs.filter((pair) => pairMatches(pair, where)).length,
      createMany: async ({ data, skipDuplicates }: { data: Omit<StoredPair, 'id' | 'status' | 'decidedAt'>[]; skipDuplicates: boolean }) => {
        assert.equal(skipDuplicates, true)
        let count = 0
        for (const row of data) {
          assert.ok(row.answerAId < row.answerBId, 'stored once, with answerAId < answerBId (G5)')
          if (state.pairs.some((pair) => pair.answerAId === row.answerAId && pair.answerBId === row.answerBId)) continue
          state.pairs.push({ id: randomUUID(), status: 'open', decidedAt: null, ...row })
          count++
        }
        return { count }
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Partial<StoredPair> }) => {
        const rows = state.pairs.filter((pair) => pairMatches(pair, where))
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
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
      const pairs = structuredClone(state.pairs)
      const audits = [...state.audits]
      const cases = [...state.cases]
      try {
        return await run(prisma)
      } catch (error) {
        state.pairs = pairs
        state.audits = audits
        state.cases = cases
        throw error
      }
    },
  }

  const ai = new FakeAi()
  ai.score(COPIED, COPIED_TOO, 0.934)
  ai.score('Mitochondria', 'The mitochondria', 0.85)
  ai.score(COPIED, OTHER, 0.79) // Under the threshold: never stored.
  const redis = new FakeRedis()
  const queue = {
    enqueued: [] as string[],
    started: [] as { name: string; options: QueueOptions }[],
    handler: null as JobHandler | null,
    async enqueue(name: string, id: string) {
      if ((await redis.set(`lock:${name}:${id}`, '1', { NX: true })) !== 'OK') return false
      this.enqueued.push(id)
      return true
    },
    async process(name: string, handler: JobHandler, options: QueueOptions) {
      this.started.push({ name, options })
      if (name === 'similarity') this.handler = handler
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
    imports: [EventEmitterModule.forRoot(), TestPersistenceModule],
    controllers: [ExamGradingController, ExamSimilarAnswersController, SimilarityPairsController],
    providers: [
      GradingDataService,
      GradingService,
      { provide: FilesService, useValue: { getDownloadUrl: (fileId: string) => `/files/${fileId}/content` } },
      { provide: QuestionsService, useValue: {} },
      SimilarAnswersService,
      GradingListener,
      // Short answers (US-35) have their own tests: short-answer-routes.test.ts.
      { provide: ShortAnswerGradingService, useValue: {
        gradeSubmission: async () => 0,
        overviewCounts: async () => ({
          shortAnswerCount: 6, reviewedShortAnswerCount: 0, pendingSuggestionCount: 0, failedSuggestionCount: 0, aiAvailable: true,
        }),
      } },
      ExamsService,
      ExamOwnerGuard,
      RolesGuard,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: AiClientService, useValue: ai },
      { provide: AiJobQueue, useValue: queue },
      { provide: REDIS_CLIENT, useValue: redis },
      { provide: OrganizationsService, useValue: {
        assertPublicationAccess: async (tx: unknown) => assert.equal(tx, prisma),
        getMembership: async (orgId: string, userId: string) =>
          orgId === organizationId && userId !== studentId ? { role: 'member' } : null,
        requireWritable: async () => {
          if (options.suspended) {
            throw new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This organization is suspended.')
          }
          return { id: organizationId, name: 'Lycée' }
        },
      } },
      { provide: InvitationsService, useValue: Object.assign(onFakePrisma(InvitationsService), {
        findForStudent: async () => ({ id: randomUUID(), status: 'joined' }),
      }) },
      { provide: ExamSessionsService, useValue: onFakePrisma(ExamSessionsService) },
      { provide: IntegrityService, useValue: Object.assign(onFakePrisma(IntegrityService), {
        openCase: async (tx: unknown, input: { attemptId: string; similarityPairId?: string }) => {
          assert.equal(tx, prisma)
          if (state.failSecondCase && state.cases.length > 0) throw new Error('Second case failed')
          state.cases.push(input)
          return randomUUID()
        },
      }) },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => (req.headers['x-test-user'] ? { userId: req.headers['x-test-user'] } : null),
      } },
      { provide: UsersService, useValue: {
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : userId === studentId ? 'student' : 'teacher',
          status: 'active',
          emailVerified: true,
          onboarded: true,
          deleted: false,
        }),
        getSummaries: async (ids: string[]) => ids.flatMap((id) => {
          const index = studentIds.indexOf(id)
          return index === -1 ? [] : [{ id, name: studentNames[index]!, email: `s${index}@example.test`, avatarUrl: null }]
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

  const answerOf = (questionId: string, attempt: number) =>
    answers.find((answer) => answer.questionId === questionId && answer.attemptId === attemptIds[attempt])!
  const pairOf = (first: StoredAnswer, second: StoredAnswer) =>
    state.pairs.find((pair) => [pair.answerAId, pair.answerBId].sort().join() === [first.id, second.id].sort().join())

  return {
    app,
    exam,
    state,
    answers,
    ai,
    redis,
    queue,
    answerOf,
    pairOf,
    /** Runs the queued check as AiJobQueue would: retried by the queue, then onGiveUp. */
    runWorker: () => app.get(SimilarAnswersService).runCheck(examId, new AbortController().signal),
    /** Presses "Check similar answers", then runs the worker. */
    checkNow: async () => {
      const response = await request('POST', `/exams/${examId}/similar-answers/check`, teacherId)
      assert.equal(response.status, 202, await response.text())
      await app.get(SimilarAnswersService).runCheck(examId, new AbortController().signal)
    },
    list: (query = '', userId: string | null = teacherId, id: string = examId) =>
      request('GET', `/exams/${id}/similar-answers${query}`, userId),
    check: (userId: string | null = teacherId) => request('POST', `/exams/${examId}/similar-answers/check`, userId),
    overview: () => request('GET', `/exams/${examId}/grading`, teacherId),
    dismiss: (pairId: string, body?: unknown, userId: string | null = teacherId) =>
      request('POST', `/similarity-pairs/${pairId}/dismiss`, userId, body),
    escalate: (pairId: string, body?: unknown, userId: string | null = teacherId) =>
      request('POST', `/similarity-pairs/${pairId}/escalate`, userId, body),
  }
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
  return body
}

async function json<T>(response: Response, status = 200): Promise<T> {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  return body as T
}

async function waitFor(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) await delay(5)
  assert.ok(done(), 'timed out waiting for the listener')
}

// ---- the check ----

it('queues a check on request, once, and records who asked', async (test) => {
  const api = await startApi(test)
  assert.deepEqual(api.queue.started.map((worker) => worker.name), ['similarity'], 'the worker starts with the app')
  assert.equal(api.queue.started[0]!.options.maxAttempts, 3)

  const body = await json<SimilarAnswersResponse>(await api.check(), 202)
  assert.equal(body.check.status, 'running')
  assert.equal(body.canCheck, true)
  assert.deepEqual(api.queue.enqueued, [examId])
  assert.equal(api.state.audits.length, 1)
  assert.equal(api.state.audits[0]!.action, 'grading.similarity_checked')

  await json(await api.check(), 202)
  assert.deepEqual(api.queue.enqueued, [examId], 'pressing again while it runs changes nothing')
  assert.equal(api.state.audits.length, 1)
})

it('stores each pair at or above the threshold once, sorted, and sends only texts under random ids', async (test) => {
  const api = await startApi(test)
  await api.checkNow()

  assert.equal(api.state.pairs.length, 2, 'the 0.79 pair is under the threshold')
  const membrane = api.pairOf(api.answerOf(membraneId, 0), api.answerOf(membraneId, 1))!
  assert.deepEqual([membrane.questionId, membrane.score, membrane.status], [membraneId, 0.934, 'open'])
  assert.ok(membrane.answerAId < membrane.answerBId)
  assert.ok(api.pairOf(api.answerOf(cellId, 0), api.answerOf(cellId, 1)))

  // Privacy (G7): one call per short question; no id of ours, no name, no QCM, no blank answer.
  assert.equal(api.ai.calls.length, 2)
  assert.deepEqual(api.ai.calls.map((call) => call.answers.length), [3, 2])
  assert.equal(api.ai.calls[0]!.threshold, 0.8)
  const sent = JSON.stringify(api.ai.calls)
  for (const id of [examId, membraneId, cellId, ...attemptIds, ...studentIds, ...api.answers.map((answer) => answer.id)]) {
    assert.ok(!sent.includes(id), 'only ids made for the call leave the API')
  }
  for (const name of studentNames) assert.ok(!sent.includes(name))
  assert.deepEqual(Object.keys(api.ai.calls[0]!.answers[0]!).sort(), ['answerId', 'text'])

  const body = await json<SimilarAnswersResponse>(await api.list())
  assert.deepEqual(body.check.status, 'done')
  assert.equal(body.check.pairCount, 2)
})

it('compares big classes in blocks so every two answers meet, within the AI limits', async (test) => {
  const bulk = Array.from({ length: 105 }, (_, i) => `Bulk answer number ${i} about membranes.`)
  const api = await startApi(test, { bulk })
  api.ai.score(bulk[0]!, bulk[104]!, 0.9)
  await api.checkNow()

  const membraneCalls = api.ai.calls.filter((call) => call.answers.length > 2)
  // 108 answers → blocks of 50, 50, 8 → three calls of two blocks each.
  assert.equal(membraneCalls.length, 3)
  for (const call of membraneCalls) {
    assert.ok(call.answers.length <= 100)
    assert.ok(call.answers.reduce((sum, answer) => sum + answer.text.length, 0) <= 50_000)
  }
  const first = api.answers.find((answer) => answer.text === bulk[0])!
  const last = api.answers.find((answer) => answer.text === bulk[104])!
  assert.equal(api.pairOf(first, last)?.score, 0.9, 'the first and last answers were compared')
  assert.equal(api.state.pairs.filter((pair) => pair.questionId === membraneId).length, 2, 'a pair seen twice is stored once')
})

it('splits answers into blocks by count and by characters', () => {
  const short = Array.from({ length: 120 }, (_, i) => ({ text: `a${i}` }))
  assert.deepEqual(splitBlocks(short).map((block) => block.length), [50, 50, 20])
  const long = Array.from({ length: 4 }, () => ({ text: 'x'.repeat(10_000) }))
  assert.deepEqual(splitBlocks(long).map((block) => block.length), [2, 2])
  assert.deepEqual(splitBlocks([]), [])
})

it('keeps decisions when the check runs again, and updates open pairs only', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const membrane = api.pairOf(api.answerOf(membraneId, 0), api.answerOf(membraneId, 1))!
  const cell = api.pairOf(api.answerOf(cellId, 0), api.answerOf(cellId, 1))!
  await json(await api.dismiss(membrane.id))

  api.ai.score(COPIED, COPIED_TOO, 0.99)
  api.ai.score('Mitochondria', 'The mitochondria', 0.88)
  await api.redis.del(`lock:similarity:${examId}`) // The queue frees the lock when a job ends.
  await api.checkNow()

  assert.equal(api.state.pairs.length, 2)
  assert.deepEqual([membrane.status, membrane.score], ['dismissed', 0.934], 'a dismissed pair is never reopened or rescored')
  assert.equal(cell.score, 0.88)
})

it('does nothing when no short question has two written answers', async (test) => {
  const api = await startApi(test)
  for (const answer of api.answers) if (answer.attemptId !== attemptIds[0]) answer.text = ' '
  await api.checkNow()
  assert.equal(api.ai.calls.length, 0)
  assert.equal(api.state.pairs.length, 0)
  assert.equal((await json<SimilarAnswersResponse>(await api.list())).check.status, 'done')
})

// ---- the list ----

it('lists pairs side by side with names, texts and counts, highest score first', async (test) => {
  const api = await startApi(test)
  await api.checkNow()

  const body = await json<SimilarAnswersResponse>(await api.list())
  assert.equal(body.exam.title, 'Biology midterm')
  assert.equal(body.shortAnswerQuestionCount, 2)
  assert.deepEqual(body.counts, { open: 2, dismissed: 0, escalated: 0 })
  assert.deepEqual(body.pairs.map((pair) => [pair.questionNumber, pair.score]), [[1, 0.934], [3, 0.85]])
  const [top] = body.pairs
  assert.equal(top!.questionText, 'Why is the membrane fluid?')
  assert.deepEqual(new Set(top!.answers.map((side) => side.student.name)), new Set(['Amina Benali', 'Youssef Idrissi']))
  assert.deepEqual(new Set(top!.answers.map((side) => side.text)), new Set([COPIED, COPIED_TOO]))
  assert.equal(top!.answers[0]!.submittedAt, submittedAt.toISOString())

  await json(await api.dismiss(top!.id))
  const open = await json<SimilarAnswersResponse>(await api.list())
  assert.deepEqual(open.pairs.map((pair) => pair.questionNumber), [3], 'open by default')
  assert.deepEqual(open.counts, { open: 1, dismissed: 1, escalated: 0 })
  const dismissed = await json<SimilarAnswersResponse>(await api.list('?status=dismissed'))
  assert.deepEqual(dismissed.pairs.map((pair) => pair.id), [top!.id])
  assert.equal((await json<SimilarAnswersResponse>(await api.list('?status=all'))).pairs.length, 2)

  const overview = await json<GradingOverviewResponse>(await api.overview())
  assert.equal(overview.similarAnswerCount, 1, 'the overview counts open pairs')
})

it('shows "not checked" before the first check and refuses checking before the exam closes', async (test) => {
  const api = await startApi(test, { status: 'open' })
  const body = await json<SimilarAnswersResponse>(await api.list())
  assert.deepEqual([body.check.status, body.canCheck, body.pairs.length], ['not_checked', false, 0])
  await assertError(await api.check(), 409, 'CONFLICT')
  assert.deepEqual(api.queue.enqueued, [])
})

// ---- AI down ----

it('retries when the AI is down, then marks the check failed and keeps the pairs already found', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  await api.redis.del(`lock:similarity:${examId}`)

  api.ai.failure = new AiServiceError('unavailable', 'The AI service answered 503.')
  api.ai.available = false
  await json(await api.check(), 202)
  await assert.rejects(api.runWorker(), AiServiceError, 'throwing makes the queue retry')
  await api.queue.handler!.onGiveUp(examId, api.ai.failure)

  const body = await json<SimilarAnswersResponse>(await api.list())
  assert.equal(body.check.status, 'failed')
  assert.match(body.check.reason!, /unavailable/i)
  assert.equal(body.aiAvailable, false)
  assert.equal(body.check.pairCount, 2, 'the last good count stays')
  assert.equal(body.pairs.length, 2, 'nothing is lost')
})

it('gives up at once, with its own reason, when the AI service refuses the answers', async (test) => {
  const api = await startApi(test)
  await api.queue.handler!.onGiveUp(examId, new AiServiceError('refused', 'The AI service refused this request.'))
  const body = await json<SimilarAnswersResponse>(await api.list())
  assert.equal(body.check.status, 'failed')
  assert.match(body.check.reason!, /by hand/)
})

it('stops without calling the AI when the exam left review before the job ran', async (test) => {
  const api = await startApi(test)
  await json(await api.check(), 202)
  api.exam.status = 'published'
  await api.runWorker()
  assert.equal(api.ai.calls.length, 0)
  const body = await json<SimilarAnswersResponse>(await api.list())
  assert.equal(body.check.status, 'failed')
})

// ---- dismiss ----

it('dismisses an open pair, records the reason in the audit log, and refuses a second decision', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const pair = api.state.pairs[0]!

  const body = await json<SimilarAnswerPair>(await api.dismiss(pair.id, { reason: '  Both quote the textbook.  ' }))
  assert.equal(body.status, 'dismissed')
  assert.ok(body.decidedAt)
  assert.equal(body.answers.length, 2)
  assert.equal(pair.status, 'dismissed')
  const audit = api.state.audits.find((row) => row.action === 'grading.similarity_dismissed')!
  assert.deepEqual([audit.targetType, audit.targetId, audit.actorId], ['similarity_pair', pair.id, teacherId])
  assert.equal((audit.details as { reason: string }).reason, 'Both quote the textbook.')

  await assertError(await api.dismiss(pair.id), 409, 'CONFLICT')
})

it('accepts a dismiss with no body', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  assert.equal((await json<SimilarAnswerPair>(await api.dismiss(api.state.pairs[0]!.id))).status, 'dismissed')
})

// ---- escalate ----

it('escalates both attempts, returns the same receipt on retry and preserves dismissal rules', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const [open, other] = api.state.pairs
  const receipt = await json<SimilarAnswerPair>(await api.escalate(open!.id, { reason: 'Same wording.' }))
  assert.equal(receipt.status, 'escalated')
  assert.deepEqual((await json<SimilarAnswerPair>(await api.escalate(open!.id))), receipt)
  assert.deepEqual(api.state.cases.map((row) => row.attemptId), [attemptIds[0], attemptIds[1]].sort())
  assert.ok(api.state.cases.every((row) => row.similarityPairId === open!.id))
  assert.equal(api.state.audits.filter((row) => row.action === 'grading.similarity_escalated').length, 1)
  await assertError(await api.dismiss(open!.id), 409, 'CONFLICT')
  await json(await api.dismiss(other!.id))
  assert.equal((await json<SimilarAnswerPair>(await api.escalate(other!.id))).status, 'escalated')
})

// ---- validation (422) ----

it('answers 422 for bad ids, a bad filter and a bad reason', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const pairId = api.state.pairs[0]!.id

  await assertError(await api.list('', teacherId, 'not-a-uuid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.list('?status=pending'), 422, 'VALIDATION_FAILED')
  await assertError(await api.dismiss('not-a-uuid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.escalate('not-a-uuid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.dismiss(pairId, { reason: 'ok' }), 422, 'VALIDATION_FAILED')
  await assertError(await api.escalate(pairId, { reason: 'x'.repeat(1001) }), 422, 'VALIDATION_FAILED')
  await assertError(await api.dismiss(pairId, { reason: 'Fine reason', verdict: 'guilty' }), 422, 'VALIDATION_FAILED')
  assert.equal(api.state.pairs[0]!.status, 'open')
})

// ---- authorization (401/403/404) ----

it('answers 401 without a session and 403 to students and admins', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const pairId = api.state.pairs[0]!.id
  for (const userId of [null, studentId, adminId]) {
    const [status, code] = userId === null ? [401, 'UNAUTHENTICATED'] : [403, 'FORBIDDEN']
    await assertError(await api.list('', userId), status, code)
    await assertError(await api.check(userId), status, code)
    await assertError(await api.dismiss(pairId, undefined, userId), status, code)
    await assertError(await api.escalate(pairId, undefined, userId), status, code)
  }
})

it('answers 404 to another teacher and for an unknown pair, without revealing them', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const pairId = api.state.pairs[0]!.id
  await assertError(await api.list('', otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.check(otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.dismiss(pairId, undefined, otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.escalate(pairId, undefined, otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.dismiss(randomUUID()), 404, 'NOT_FOUND')
  await assertError(await api.escalate(randomUUID()), 404, 'NOT_FOUND')
  assert.equal(api.state.pairs[0]!.status, 'open')
})

// ---- conflicts (409) ----

it('answers 409 to decisions outside Closed and In review, and in a suspended organization', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const pairId = api.state.pairs[0]!.id

  for (const status of ['published', 'open', 'results_published'] as ExamStatus[]) {
    api.exam.status = status
    await assertError(await api.dismiss(pairId), 409, 'CONFLICT')
    await assertError(await api.escalate(pairId), 409, 'CONFLICT')
    await assertError(await api.check(), 409, 'CONFLICT')
  }
  api.exam.status = 'in_review'
  assert.equal((await json<SimilarAnswersResponse>(await api.list())).canCheck, true)

  const suspended = await startApi(test, { suspended: true })
  await suspended.checkNow().catch(() => undefined)
  suspended.state.pairs.push({
    id: randomUUID(), examId, questionId: membraneId, answerAId: suspended.answers[0]!.id, answerBId: suspended.answers[1]!.id,
    score: 0.9, status: 'open', decidedAt: null,
  })
  await assertError(await suspended.dismiss(suspended.state.pairs.at(-1)!.id), 409, 'ORGANIZATION_SUSPENDED')
  await assertError(await suspended.check(), 409, 'ORGANIZATION_SUSPENDED')
})

// ---- for Member 4 (US-37) and the exam.closed hook ----

it('lists an attempt\'s pairs from its own side for the integrity report', async (test) => {
  const api = await startApi(test)
  await api.checkNow()
  const grading = api.app.get(GradingService)

  const items = await grading.listSimilarityForAttempt(attemptIds[1]!)
  assert.deepEqual(items.map((item) => [item.questionNumber, item.score]), [[1, 0.934], [3, 0.85]])
  assert.equal(items[0]!.ownAnswerId, api.answerOf(membraneId, 1).id)
  assert.equal(items[0]!.otherAnswerId, api.answerOf(membraneId, 0).id)
  assert.deepEqual([items[0]!.otherAttemptId, items[0]!.otherStudent.name], [attemptIds[0], 'Amina Benali'])
  assert.ok(!('text' in items[0]!), 'no answer texts in the report list')

  assert.deepEqual(await grading.listSimilarityForAttempt(attemptIds[2]!), [])
  assert.deepEqual(await grading.listSimilarityForAttempt(randomUUID()), [])
})

it('queues a check when the exam closes, and only then', async (test) => {
  const api = await startApi(test)
  const emitter = api.app.get(EventEmitter2)
  await emitter.emitAsync(EXAM_CLOSED, { examId })
  await waitFor(() => api.queue.enqueued.length === 1)
  assert.equal((await json<SimilarAnswersResponse>(await api.list())).check.status, 'running')

  const early = await startApi(test, { status: 'open' })
  await early.app.get(EventEmitter2).emitAsync(EXAM_CLOSED, { examId })
  await early.app.get(EventEmitter2).emitAsync(EXAM_CLOSED, { examId: randomUUID() })
  await delay(20)
  assert.deepEqual(early.queue.enqueued, [])
})
